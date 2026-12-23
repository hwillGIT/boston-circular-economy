"""Think of this file as the dictionary of the project. The data jobs, the database, and
the server all talk about places, and here is what each word means. When something
changes here, it changes for all of them.
"""

from enum import Enum

from pydantic import BaseModel


class Address(BaseModel):
    """Where a place is. Any part can be missing, because the sources are not complete."""

    # The street with the house number, such as "12 Main Street".
    street: str | None = None
    # The city or neighborhood.
    city: str | None = None
    # The state, such as "MA".
    state: str | None = None
    # The ZIP code.
    postcode: str | None = None


class Activity(str, Enum):
    """Everything you can do at a place, seen through the eyes of a visitor."""

    REPAIR_FREE = "repair_free"  # repair your items here for free (e.g. repair cafes)
    REPAIR_PAID = "repair_paid"  # repair your items here for a fee
    DONATION_DROP = "donation_drop"  # drop off items you no longer need
    DONATION_PICK = "donation_pick"  # have free items collected from your home (e.g. furniture bank pickup)
    RESALE_BUY = "resale_buy"  # buy secondhand items here
    RESALE_SELL = "resale_sell"  # sell or consign your items here
    REFILL = "refill"  # refill your own container here
    BORROWING = "borrowing"  # borrow items here for free (e.g. tool libraries)
    RENTING = "renting"  # rent items here for a fee
    LENDING = "lending"  # lend your items out through this location

class Contact(BaseModel):
    """How to reach a place."""

    # The phone number, as the source wrote it.
    phone: str | None = None
    # The email address.
    email: str | None = None
    # The website.
    website: str | None = None
    # A page on a social network.
    social: str | None = None


class DataSource(str, Enum):
    """Where our knowledge about places comes from."""

    GOOGLE_PLACES = "google_places"
    OPENSTREETMAP = "openstreetmap"


class ItemCategory(str, Enum):
    """The groups of items a visitor can bring."""

    SHOES = "shoes"
    ELECTRONICS = "electronics"
    CLOTHING = "clothing"
    BOOKS = "books"
    FURNITURE = "furniture"
    TOOLS = "tools"

class Service(BaseModel):
    """One thing a place does for one kind of item, such as "paid repair of shoes"."""

    # What it does.
    activity: Activity
    # What it does that for.
    item_category: ItemCategory


class Availability(BaseModel):
    """When a place is there."""

    # The opening hours in OpenStreetMap's own shorthand, such as "Mo-Fr 09:00-17:00".
    opening_hours: str | None = None
    # Whether the place is always there. A repair event on one Saturday is not.
    is_persistent: bool = True

class NormalizedLocation(BaseModel):
    """A place as one source knows it, rewritten in our own words.

    Two sources can know the same shop. At this point, those are still two records.
    """

    # The number this source gave it.
    data_source_id: str 
    # The source it came from.
    data_source: DataSource
    # What the place is called.
    name: str
    # How far north it is, in degrees.
    lat: float
    # How far east it is, in degrees. Boston's are negative.
    lon: float
    # Where it is.
    address: Address
    # How to reach it.
    contact: Contact
    # What it does.
    services: list[Service]
    # When it is open.
    availability: Availability
    # The day someone last checked it.
    last_verified: str | None = None


class Location(BaseModel):
    """A place as the whole site knows it. Records from several sources about the same shop
    have become one.
    """
    # Its number on our site. It stays the same after every run of the data jobs, so links
    # keep working.
    id: str
    # What the place is called.
    name: str
    # How far north it is, in degrees.
    lat: float
    # How far east it is, in degrees. Boston's are negative.
    lon: float
    # Where it is.
    address: Address
    # How to reach it.
    contact: Contact
    # What it does.
    services: list[Service]
    # When it is open.
    availability: Availability
    # The day someone last checked it.
    last_verified: str | None = None

class LocationProvenance(BaseModel):
    """Remembers which records a place was made from, a bit like the list of sources at the
    end of an article.
    """
    # The number of the place on our site.
    location_id: str
    # For each source, the number it uses.
    source_to_id: dict[DataSource, str] # key: data source, val: data_source_id

class ServiceClaim(BaseModel):
    """One place offers one service.

    This is kept apart from the place itself, because it comes from the question we asked.
    When we search for tailors, everything that comes back repairs clothes, even if the
    record does not say so.
    """

    # The source we asked.
    data_source: DataSource
    # The number that source gave the place.
    data_source_id: str  # the claimed location's id within its data source
    # What the place does.
    activity: Activity
    # What it does that for.
    item_category: ItemCategory
