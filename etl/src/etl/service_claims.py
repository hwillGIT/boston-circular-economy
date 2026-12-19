"""Records service claims: what each queried location offers."""

from contracts.domain import NormalizedLocation, Service, ServiceClaim


def build_service_claims(
    locations: list[NormalizedLocation],
    services: list[Service],
) -> list[ServiceClaim]:
    """Claim that every location returned by a query offers every service of that query.

    The query supplies the services. A search for tailors, for example, returns
    places that repair clothing.

    Args:
        locations: The NormalizedLocations that one query returned.
        services: The services of that query.

    Returns:
        One ServiceClaim for each location and service pair, in location order,
        with the services of each location in the given order.

    Example:
        >>> from contracts.domain import (
        ...     Activity, Address, Availability, Contact, DataSource, ItemCategory,
        ...     NormalizedLocation, Service)
        >>> place = NormalizedLocation(
        ...     data_source_id="node/1", data_source=DataSource.OPENSTREETMAP,
        ...     name="A", lat=42.3, lon=-71.1, address=Address(), contact=Contact(),
        ...     services=[], availability=Availability())
        >>> repair = Service(activity=Activity.REPAIR_PAID, item_category=ItemCategory.CLOTHING)
        >>> [(c.data_source_id, c.activity.value, c.item_category.value)
        ...  for c in build_service_claims([place], [repair])]
        [('node/1', 'repair_paid', 'clothing')]
    """
    return [
        ServiceClaim(
            data_source=location.data_source,
            data_source_id=location.data_source_id,
            activity=service.activity,
            item_category=service.item_category,
        )
        for location in locations
        for service in services
    ]
