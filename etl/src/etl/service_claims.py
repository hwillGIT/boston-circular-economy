"""Writes down what places offer, based on the question we asked."""

from contracts.domain import NormalizedLocation, Service, ServiceClaim


def build_service_claims(
    locations: list[NormalizedLocation],
    services: list[Service],
) -> list[ServiceClaim]:
    """Says that every place in an answer offers every service that goes with the question.

    A record often does not say what a place does. The question does: whoever turns up in a
    search for tailors repairs clothes.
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
