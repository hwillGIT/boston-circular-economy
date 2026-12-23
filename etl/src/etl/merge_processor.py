"""Runs the whole process of turning many records into one clean list, in three steps: find
the pairs, pick the best ones, and merge them.
"""

from contracts.domain import (
    DataSource,
    Location,
    LocationProvenance,
    NormalizedLocation,
)

from etl.dtos import MatchGroup
from etl.field_merge import merge_group
from etl.matching import MAX_MATCH_DISTANCE_M, MatchTier, evaluate_pair, haversine_m


class MergeProcessor:
    """Think of a matchmaker with a pile of cards from each source. Each card may be paired
    once, and the surest pairs are made first.
    """

    def process(
        self,
        locations_by_source: dict[DataSource, list[NormalizedLocation]],
    ) -> tuple[list[Location], list[LocationProvenance]]:
        """Does all three steps, and gives the finished places with the records they came from."""
        matched_pairs = self.group(locations_by_source)
        match_groups = self.prioritize(matched_pairs, locations_by_source)
        return self.merge(match_groups)

    def group(
        self,
        locations_by_source: dict[DataSource, list[NormalizedLocation]],
    ) -> list[
        tuple[
            NormalizedLocation,
            NormalizedLocation,
            MatchTier,
            float,
            DataSource,
            DataSource,
        ]
    ]:
        """Step one: finds every pair of records from different sources that could be the
        same place.

        It first throws out all pairs that are too far apart, because comparing names and
        addresses takes much longer than measuring a distance. Within one source, every
        record is taken to be a place of its own.
        """
        # Find every pair that is close enough together.
        candidate_pairs: list[
            tuple[NormalizedLocation, NormalizedLocation, float, DataSource, DataSource]
        ] = []

        sources = list(locations_by_source.keys())
        for i, source1 in enumerate(sources):
            for source2 in sources[i + 1 :]:  # Only compare each pair of sources once
                for loc1 in locations_by_source[source1]:
                    for loc2 in locations_by_source[source2]:
                        distance = haversine_m(loc1.lat, loc1.lon, loc2.lat, loc2.lon)
                        if distance <= MAX_MATCH_DISTANCE_M:
                            candidate_pairs.append(
                                (loc1, loc2, distance, source1, source2)
                            )

        # Now look closely at each of those pairs.
        matched_pairs: list[
            tuple[
                NormalizedLocation,
                NormalizedLocation,
                MatchTier,
                float,
                DataSource,
                DataSource,
            ]
        ] = []

        for loc1, loc2, distance, source1, source2 in candidate_pairs:
            tier = evaluate_pair(loc1, loc2)
            if tier is not None:
                matched_pairs.append((loc1, loc2, tier, distance, source1, source2))

        return matched_pairs

    def prioritize(
        self,
        matched_pairs: list[
            tuple[
                NormalizedLocation,
                NormalizedLocation,
                MatchTier,
                float,
                DataSource,
                DataSource,
            ]
        ],
        locations_by_source: dict[DataSource, list[NormalizedLocation]],
    ) -> list[MatchGroup]:
        """Step two: keeps the best pairs.

        A record can fit several others. The surest sign wins, and then the shortest
        distance. Each record is used once, and the ones without a partner stay on their
        own.
        """
        # The surest sign first, then the shortest distance. The numbers at the end only
        # make sure that two runs give the same order.
        matched_pairs.sort(
            key=lambda x: (
                x[2].value,  # tier priority
                x[3],  # distance
                x[0].data_source_id,  # stable tiebreak
                x[1].data_source_id,
            )
        )

        # Everyone who already has a partner.
        claimed: set[tuple[DataSource, str]] = set()
        groups: list[MatchGroup] = []

        for loc1, loc2, tier, distance, source1, source2 in matched_pairs:
            key1 = (source1, loc1.data_source_id)
            key2 = (source2, loc2.data_source_id)

            # Both still have to be free.
            if key1 not in claimed and key2 not in claimed:
                groups.append({source1: loc1, source2: loc2})
                claimed.add(key1)
                claimed.add(key2)

        # Everyone without a partner stays alone.
        for source, locations in locations_by_source.items():
            for loc in locations:
                key = (source, loc.data_source_id)
                if key not in claimed:
                    groups.append({source: loc})

        return groups

    def merge(
        self,
        match_groups: list[MatchGroup],
    ) -> tuple[list[Location], list[LocationProvenance]]:
        """Step three: turns every group into one place, and keeps the list of records it
        came from. `field_merge.py` decides which source is believed.
        """
        merged_groups = [merge_group(group) for group in match_groups]
        return (
            [location for location, _ in merged_groups],
            [provenance for _, provenance in merged_groups],
        )