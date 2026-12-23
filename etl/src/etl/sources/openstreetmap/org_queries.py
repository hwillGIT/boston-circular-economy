"""The questions that find places by who runs them, such as "every Goodwill store". Mappers
label the same chain in different ways, and its name is often the best thing to go by.
"""
from dataclasses import dataclass

from contracts.domain import Activity, ItemCategory, Service

from etl.dtos import QueryArgs


@dataclass(frozen=True)
class Organization:
    """How to recognize one organization on the map.

    The name alone is not enough. "Red Cross" also finds offices and blood drives, so
    `scope` says what kind of place it has to be.
    """

    # A short name for us. OpenStreetMap never sees it.
    key: str
    # What the name looks like. Capital letters do not matter.
    pattern: str
    # What kind of place it has to be, such as a shop.
    scope: str
    # The number of the organization in Wikidata. It is the surest sign, if the mapper
    # filled it in.
    wikidata: str | None = None
    # The labels in which the name can be.
    fields: tuple[str, ...] = ("name", "brand", "operator")

    def filters(self) -> list[str]:
        """Writes one search for each label, and one for the Wikidata number. A place only
        has to fit one of them.
        """
        selectors = [f'["{field}"~"{self.pattern}",i]{self.scope}' for field in self.fields]
        if self.wikidata:
            selectors.append(f'["brand:wikidata"="{self.wikidata}"]{self.scope}')
        return selectors


def organization_filters(organizations: list[Organization]) -> list[str]:
    """Puts the searches of several organizations together, so OpenStreetMap gets one
    question instead of many.

    For Goodwill, that looks like this:

        ["name"~"Goodwill",i]["shop"]
        ["brand"~"Goodwill",i]["shop"]
        ["operator"~"Goodwill",i]["shop"]
        ["brand:wikidata"="Q5583655"]["shop"]
    """
    return [f for org in organizations for f in org.filters()]


# Wikidata IDs and scopes checked against live Overpass results for DEFAULT_BBOX.

# Chains that sell used clothes and take donations. The numbers and kinds were checked
# against real answers for the Boston area.
THRIFT_CHAINS = [
    # "Goodwill" also matches operator="Morgan Memorial Goodwill Industries",
    # the regional operator of Boston-area Goodwill stores.
    Organization("goodwill", "Goodwill", '["shop"]', wikidata="Q5583655"),
    Organization("salvation_army", "Salvation Army", '["shop"]', wikidata="Q188307"),
    # Exact name: at least one Savers is tagged shop=department_store.
    Organization("savers", "^Savers$", '["shop"]', wikidata="Q7428188"),
]

# Sells donated furniture, tools, and building materials. It takes no clothes.
HABITAT_RESTORE = [
    # Not "ReStore": that also matches "Restore Hyper Wellness" and "Restorers without Borders".
    Organization("habitat_restore", "Habitat for Humanity", '["shop"]', wikidata="Q108414596"),
]

# Who puts out the bins for used clothes.
DONATION_BIN_OPERATORS = [
    Organization("planet_aid", "Planet Aid", '["amenity"="recycling"]', wikidata="Q7201055"),
    # Donation bins only; the office and blood donation sites are out of scope.
    Organization("red_cross", "Red Cross", '["amenity"="recycling"]', wikidata="Q470110"),
    # Identified only as an operator; limited to recycling sites for now.
    Organization("city_of_cambridge", "City of Cambridge", '["amenity"="recycling"]', fields=("operator",)),
]


# Each entry is one question, with what we know about every place in the answer.
ORG_QUERY_ARGS: list[QueryArgs] = [
    {
        "querier": {"tag_filters": organization_filters(THRIFT_CHAINS)},
        "services": [
            Service(activity=Activity.RESALE_BUY, item_category=ItemCategory.CLOTHING),
            Service(activity=Activity.DONATION_DROP, item_category=ItemCategory.CLOTHING),
        ],
    },
    {
        "querier": {"tag_filters": organization_filters(HABITAT_RESTORE)},
        "services": [
            Service(activity=Activity.RESALE_BUY, item_category=ItemCategory.FURNITURE),
            Service(activity=Activity.RESALE_BUY, item_category=ItemCategory.TOOLS),
            Service(activity=Activity.DONATION_DROP, item_category=ItemCategory.FURNITURE),
            Service(activity=Activity.DONATION_DROP, item_category=ItemCategory.TOOLS),
        ],
    },
    {
        "querier": {"tag_filters": organization_filters(DONATION_BIN_OPERATORS)},
        "services": [
            Service(activity=Activity.DONATION_DROP, item_category=ItemCategory.CLOTHING),
        ],
    },
]
