"""The questions about clothes: who sells them used, who repairs them, and who takes them."""
from contracts.domain import Activity, ItemCategory, Service

from etl.dtos import QueryArgs


# Each entry is one question. `tag_filters` says which labels a place must have in
# OpenStreetMap, and one of them is enough. `services` says what we then know about it.
CLOTHING_QUERY_ARGS: list[QueryArgs] = [
    # Shops that sell used clothes.
    {
        "querier": {
            "tag_filters": [
                '["shop"="second_hand"]',
                '["shop"="clothes"]["second_hand"="yes"]',
            ],
        },
        "services": [
            Service(activity=Activity.RESALE_BUY, item_category=ItemCategory.CLOTHING),
        ],
    },
    # Tailors, and others who repair clothes.
    {
        "querier": {
            "tag_filters": [
                '["shop"="tailor"]',
                '["craft"="tailor"]',
                '["repair"="clothes"]',
            ],
        },
        "services": [
            Service(activity=Activity.REPAIR_PAID, item_category=ItemCategory.CLOTHING),
        ],
    },
    # Charity shops take clothes and sell them again.
    {
        "querier": {
            "tag_filters": [
                '["shop"="charity"]',
                '["charity"="yes"]',
            ],
        },
        "services": [
            Service(activity=Activity.RESALE_BUY, item_category=ItemCategory.CLOTHING),
            Service(activity=Activity.DONATION_DROP, item_category=ItemCategory.CLOTHING),
        ],
    },
    # Bins and recycling points that take clothes.
    {
        "querier": {
            "tag_filters": [
                '["amenity"="recycling"]["recycling:clothes"="yes"]',
            ],
        },
        "services": [
            Service(activity=Activity.DONATION_DROP, item_category=ItemCategory.CLOTHING),
        ],
    },
]
