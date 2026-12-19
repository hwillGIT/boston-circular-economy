"""
    OpenStreetMap queries that find places by who runs them (name, brand,
    operator or Wikidata ID).
"""
from dataclasses import dataclass

from contracts.domain import Activity, ItemCategory, Service

from etl.dtos import QueryArgs


@dataclass(frozen=True)
class Organization:
    """Describes how to find one organization in OpenStreetMap.

    A place matches through an identity tag of the organization and through
    `scope`, which keeps unrelated places with similar names out of the result.

    Attributes:
        key: The short identifier of the organization, such as `goodwill`.
        pattern: An Overpass regex, matched case-insensitively against each of `fields`.
        scope: An Overpass tag filter that every match satisfies.
        wikidata: The Wikidata ID that adds a match on the `brand:wikidata` tag.
        fields: The tags that `pattern` is matched against.
    """

    key: str
    pattern: str
    scope: str
    wikidata: str | None = None
    fields: tuple[str, ...] = ("name", "brand", "operator")

    def filters(self) -> list[str]:
        """Build the Overpass tag filters of the organization.

        Returns:
            One filter for each of `fields`, in order, then one `brand:wikidata`
            filter when `wikidata` is set.

        Example:
            >>> Organization("goodwill", "Goodwill", '["shop"]', wikidata="Q5583655").filters()
            ['["name"~"Goodwill",i]["shop"]', '["brand"~"Goodwill",i]["shop"]', '["operator"~"Goodwill",i]["shop"]', '["brand:wikidata"="Q5583655"]["shop"]']
        """
        selectors = [f'["{field}"~"{self.pattern}",i]{self.scope}' for field in self.fields]
        if self.wikidata:
            selectors.append(f'["brand:wikidata"="{self.wikidata}"]{self.scope}')
        return selectors


def organization_filters(organizations: list[Organization]) -> list[str]:
    """Join the tag filters of several organizations into one list.

    The querier wraps each filter as `nwr<filter>(bbox);` and unions all the
    filters of one query into a single Overpass request.

    Args:
        organizations: The organizations of one query.

    Returns:
        The `filters()` of each organization, in the order of `organizations`.

    Example:
        >>> organization_filters([Organization("c", "City of Cambridge", '["amenity"="recycling"]', fields=("operator",))])
        ['["operator"~"City of Cambridge",i]["amenity"="recycling"]']
    """
    return [f for org in organizations for f in org.filters()]


# Wikidata IDs and scopes checked against live Overpass results for DEFAULT_BBOX.

# Thrift chains that sell secondhand clothing and accept donations.
THRIFT_CHAINS = [
    # "Goodwill" also matches operator="Morgan Memorial Goodwill Industries",
    # the regional operator of Boston-area Goodwill stores.
    Organization("goodwill", "Goodwill", '["shop"]', wikidata="Q5583655"),
    Organization("salvation_army", "Salvation Army", '["shop"]', wikidata="Q188307"),
    # Exact name: at least one Savers is tagged shop=department_store.
    Organization("savers", "^Savers$", '["shop"]', wikidata="Q7428188"),
]

# Sells donated furniture, tools and building materials.
HABITAT_RESTORE = [
    # The pattern "Habitat for Humanity" avoids "ReStore", which also matches
    # "Restore Hyper Wellness" and "Restorers without Borders".
    Organization("habitat_restore", "Habitat for Humanity", '["shop"]', wikidata="Q108414596"),
]

# Operators of clothing donation bins.
DONATION_BIN_OPERATORS = [
    Organization("planet_aid", "Planet Aid", '["amenity"="recycling"]', wikidata="Q7201055"),
    # The recycling scope limits matches to donation bins.
    Organization("red_cross", "Red Cross", '["amenity"="recycling"]', wikidata="Q470110"),
    # Matched through the operator tag alone, within recycling sites.
    Organization("city_of_cambridge", "City of Cambridge", '["amenity"="recycling"]', fields=("operator",)),
]


# One query for each group of organizations. The services of an entry apply to
# every place that its organizations match.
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
