"""Defines the domain models of the location pipeline.

A source record becomes a NormalizedLocation. Merging the source records of one
business produces a Location and the LocationProvenance that links it back to
those records. A ServiceClaim records that one source record offers one service.

Example:
    >>> claim = ServiceClaim(
    ...     data_source=DataSource.OPENSTREETMAP, data_source_id="node/1",
    ...     activity=Activity.REPAIR_PAID, item_category=ItemCategory.CLOTHING)
    >>> claim.model_dump(mode="json")
    {'data_source': 'openstreetmap', 'data_source_id': 'node/1', 'activity': 'repair_paid', 'item_category': 'clothing'}
"""

from enum import Enum

from pydantic import BaseModel


class Address(BaseModel):
    """Holds the postal address of a location. Each part is optional and defaults to None."""

    street: str | None = None
    city: str | None = None
    state: str | None = None
    postcode: str | None = None


class Activity(str, Enum):
    """Names what a visitor can do at a location, from the visitor's perspective."""

    REPAIR_FREE = "repair_free"  # repair your items here for free (e.g. repair cafes)
    REPAIR_PAID = "repair_paid"  # repair your items here for a fee
    DONATION_DROP = "donation_drop"  # drop off items you no longer need
    DONATION_PICK = "donation_pick"  # pick up free items (e.g. free stores, give-away shops)
    RESALE_BUY = "resale_buy"  # buy secondhand items here
    RESALE_SELL = "resale_sell"  # sell or consign your items here
    REFILL = "refill"  # refill your own container here
    BORROWING = "borrowing"  # borrow items here for free (e.g. tool libraries)
    RENTING = "renting"  # rent items here for a fee
    LENDING = "lending"  # lend your items out through this location

class Contact(BaseModel):
    """Holds the contact details of a location. Each field is optional text and defaults to None."""

    phone: str | None = None
    email: str | None = None
    website: str | None = None
    social: str | None = None


class DataSource(str, Enum):
    """Names the data sources that supply local service providers."""

    GOOGLE_PLACES = "google_places"
    OPENSTREETMAP = "openstreetmap"


class ItemCategory(str, Enum):
    """Names the kind of item that an Activity applies to."""

    SHOES = "shoes"
    ELECTRONICS = "electronics"
    CLOTHING = "clothing"
    BOOKS = "books"
    FURNITURE = "furniture"
    TOOLS = "tools"

class Service(BaseModel):
    """Describes one service that a location offers: an Activity applied to an ItemCategory."""

    activity: Activity
    item_category: ItemCategory


class Availability(BaseModel):
    """States when a location is available.

    Attributes:
        opening_hours: Hours as text, in the form that the source reports them.
        is_persistent: A boolean that defaults to True.
    """

    opening_hours: str | None = None
    is_persistent: bool = True

class NormalizedLocation(BaseModel):
    """Records one location in one data source, as a normalizer produces it.

    Attributes:
        data_source_id: The identifier of the location within its data source.
        data_source: The source that supplied the record.
        last_verified: An ISO date string, because the merge compares the strings.
    """

    data_source_id: str
    data_source: DataSource
    name: str
    lat: float
    lon: float
    address: Address
    contact: Contact
    services: list[Service]
    availability: Availability
    last_verified: str | None = None


class Location(BaseModel):
    """Holds the merged location that the data store persists and the whole application shares.

    Attributes:
        id: The application-wide unique identifier of the location.
        last_verified: An ISO date string, because the merge compares the strings.
    """

    id: str
    name: str
    lat: float
    lon: float
    address: Address
    contact: Contact
    services: list[Service]
    availability: Availability
    last_verified: str | None = None

class LocationProvenance(BaseModel):
    """Links an output Location to the source records it merges.

    Attributes:
        location_id: Points to the output Location by its `id`.
        source_to_id: Maps each data source to the `data_source_id` of its source record.
    """

    location_id: str
    source_to_id: dict[DataSource, str]

class ServiceClaim(BaseModel):
    """Claims that one source record offers one service.

    Locations and claims are stored separately because the query that found a
    location supplies its services. All four fields together identify a claim.

    Attributes:
        data_source_id: The identifier of the claimed location within its data source.
    """

    data_source: DataSource
    data_source_id: str
    activity: Activity
    item_category: ItemCategory
