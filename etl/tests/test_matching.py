"""Checks how we recognize that two records are about the same place. Most examples are
real, and many of them went wrong once.
"""

import pytest
from contracts.domain import Address, Contact, DataSource
from etl.matching import (
    MAX_MATCH_DISTANCE_M,
    NAME_SIMILARITY_THRESHOLD,
    STREET_SIMILARITY_THRESHOLD,
    MatchTier,
    evaluate_pair,
    haversine_m,
    names_are_similar,
    normalize_phones,
    normalize_street,
)


class TestHaversineM:
    """Measuring distances."""

    def test_same_point_returns_zero(self):
        """From here to here is nothing."""
        d = haversine_m(42.3588, -71.0707, 42.3588, -71.0707)
        assert d == 0.0

    def test_nearby_points_in_boston(self):
        """Two shops across the street from each other."""
        d = haversine_m(42.3588, -71.0707, 42.3590, -71.0709)
        assert 27 < d < 29

    def test_points_150m_apart(self):
        """About as far as two records of one place may be apart."""
        d = haversine_m(42.3588, -71.0707, 42.3601, -71.0707)
        assert 144 < d < 146

    def test_far_apart_points(self):
        """From Boston to Cambridge."""
        d = haversine_m(42.3588, -71.0707, 42.3736, -71.1097)
        assert 3600 < d < 3650


class TestNormalizePhones:
    """Reading phone numbers. People write them in every way you can think of."""

    def test_none_returns_empty_set(self):
        """No number."""
        assert normalize_phones(None) == set()

    def test_empty_string_returns_empty_set(self):
        """An empty box."""
        assert normalize_phones("") == set()

    def test_standard_us_phone(self):
        """The usual way to write one."""
        assert normalize_phones("617-628-3618") == {"+16176283618"}

    def test_malformed_osm_phone(self):
        """A real one from the map, with a space missing."""
        assert normalize_phones("+1617-522-1415") == {"+16175221415"}

    def test_phone_with_dashes(self):
        """With dashes, and the country in front."""
        assert normalize_phones("+1-617-628-3618") == {"+16176283618"}

    def test_phone_with_parens(self):
        """With the area code in parentheses."""
        assert normalize_phones("(617) 628-3618") == {"+16176283618"}

    def test_phone_with_dots(self):
        """With dots."""
        assert normalize_phones("617.628.3618") == {"+16176283618"}

    def test_phone_with_extension(self):
        """The extension comes off, and the main number stays."""
        result = normalize_phones("+1 617-628-3618 x12")
        assert "+16176283618" in result

    def test_semicolon_separated_multi_value(self):
        """Two numbers in one box."""
        result = normalize_phones("617-628-3618;617-628-3619")
        assert result == {"+16176283618", "+16176283619"}

    def test_vanity_number(self):
        """Letters stand for digits."""
        assert normalize_phones("1-800-FLOWERS") == {"+18003569377"}

    def test_invalid_short_number(self):
        """Three digits are not a phone number."""
        assert normalize_phones("555") == set()

    def test_unparseable_junk(self):
        """Neither is this."""
        assert normalize_phones("not-a-phone") == set()

    def test_mixed_valid_and_invalid(self):
        """The good ones stay and the bad one goes."""
        result = normalize_phones("617-628-3618;invalid;617-628-3619")
        assert result == {"+16176283618", "+16176283619"}


class TestNormalizeStreet:
    """Reading streets, and telling the unit from the house number."""

    def test_none_returns_none(self):
        """No street."""
        assert normalize_street(None) == None

    def test_empty_string_returns_none(self):
        """An empty box."""
        assert normalize_street("") == None

    def test_normalizes_street_suffix(self):
        """"Street" becomes "ST"."""
        street, unit = normalize_street("230 Elm Street")
        assert street == "230 ELM ST"
        assert unit is None

    def test_normalizes_avenue_suffix(self):
        """"Avenue" becomes "AVE"."""
        street, unit = normalize_street("1105 Massachusetts Avenue")
        assert street == "1105 MASSACHUSETTS AVE"
        assert unit is None

    def test_normalizes_road_suffix(self):
        """"Road" becomes "RD"."""
        street, unit = normalize_street("110 Academy Hill Road")
        assert street == "110 ACADEMY HILL RD"
        assert unit is None

    def test_preserves_abbreviated_suffix(self):
        """What is short already stays short."""
        street, unit = normalize_street("230 Elm St")
        assert street == "230 ELM ST"
        assert unit is None

    def test_normalizes_directional(self):
        """"North" becomes "N"."""
        street, unit = normalize_street("15 North Beacon Street")
        assert street == "15 N BEACON ST"
        assert unit is None

    def test_handles_unit_designators(self):
        """The suite comes off the street, and only its number is kept."""
        street, unit_id = normalize_street("119 Braintree St Ste 405")
        assert street == "119 BRAINTREE ST"
        assert unit_id == "405"

    def test_preserves_internal_abbreviations(self):
        """"Union Pk St" stays as it is. Comparing it with "Union Park St" is a job for later."""
        street, unit_id = normalize_street("120 Union Pk St")
        assert street == "120 UNION PK ST"
        assert unit_id is None

    def test_handles_letter_suffix_on_house_number(self):
        """"176A" is one house number."""
        street, unit_id = normalize_street("176A Middle Street")
        assert street == "176A MIDDLE ST"
        assert unit_id is None

    def test_different_unit_formats(self):
        """"#405", "Ste 405", "Apt 405", and "Unit 405" are the same door."""
        street1, unit_id1 = normalize_street("119 Braintree St #405")
        street2, unit_id2 = normalize_street("119 Braintree St Ste 405")
        street3, unit_id3 = normalize_street("119 Braintree St Apt 405")
        street4, unit_id4 = normalize_street("119 Braintree St Unit 405")
        assert street1 == street2 == street3 == street4 == "119 BRAINTREE ST"
        assert unit_id1 == unit_id2 == unit_id3 == unit_id4 == "405"

    def test_unit_with_letter_suffix_preserved(self):
        """"15A" keeps its letter, because 15B is another door."""
        street, unit_id = normalize_street("119 Braintree St #15A")
        assert street == "119 BRAINTREE ST"
        assert unit_id == "15A"

    def test_directional_prefix_normalized(self):
        """A direction in front of the name."""
        street, unit_id = normalize_street("100 North Main Street")
        assert street == "100 N MAIN ST"
        assert unit_id is None

    def test_directional_prefix_south(self):
        """The same for south."""
        street, unit_id = normalize_street("200 South Washington Avenue")
        assert street == "200 S WASHINGTON AVE"
        assert unit_id is None

    def test_different_suffixes_normalized_differently(self):
        """Commonwealth Avenue, Street, and Road stay three different streets."""
        # Verify that different suffixes are preserved after normalization
        street1, _ = normalize_street("1000 Commonwealth Avenue")
        street2, _ = normalize_street("1000 Commonwealth Street")
        street3, _ = normalize_street("1000 Commonwealth Road")

        assert street1 == "1000 COMMONWEALTH AVE"
        assert street2 == "1000 COMMONWEALTH ST"
        assert street3 == "1000 COMMONWEALTH RD"

        # Verify they all differ in the last token
        assert street1.split()[-1] == "AVE"
        assert street2.split()[-1] == "ST"
        assert street3.split()[-1] == "RD"


class TestNamesAreSimilar:
    """Telling names apart, and seeing through small differences."""

    def test_exact_match(self):
        """The same name."""
        assert names_are_similar("Goodwill", "Goodwill")

    def test_goodwill_variants(self):
        """Google and OpenStreetMap really write it these two ways."""
        assert names_are_similar("Goodwill", "Goodwill Store & Donation Center")

    def test_savers_variants(self):
        """Extra words do not matter."""
        assert names_are_similar("Savers", "Savers Thrift Store")

    def test_apostrophe_and_punctuation(self):
        """Neither does an apostrophe."""
        assert names_are_similar("Mike's Auto Repair", "Mikes Auto Repair")

    def test_token_reordering(self):
        """Neither does the order."""
        assert names_are_similar("Cambridge Bicycle", "Bicycle Cambridge")

    def test_legal_suffix_stripped(self):
        """"Inc" says nothing about the shop."""
        assert names_are_similar("Extra Space Storage Inc", "Extra Space Storage")

    def test_different_owner_same_category(self):
        """Joe and Tony both repair shoes, in two different shops."""
        assert not names_are_similar("Joe's Shoe Repair", "Tony's Shoe Repair")

    def test_different_business_same_location_word(self):
        """Half of all shops here have "Boston" in their name."""
        assert not names_are_similar("Boston Sneaker Lab", "Boston Barber Co")

    def test_different_category_same_format(self):
        """Sports and bicycles are not the same."""
        assert not names_are_similar("City Sports", "City Cycles")

    def test_generic_subset(self):
        """A weak spot we know about: a name that says nothing fits every shop of its kind.
        Close to each other, that is usually fine.
        """
        assert names_are_similar("Shoe Repair", "Joe's Shoe Repair")

    def test_blank_names_do_not_match(self):
        """Two shops without a name are not the same shop."""
        assert not names_are_similar("", "")

    def test_blank_name_vs_valid_name(self):
        """Neither is a shop without a name and one with."""
        assert not names_are_similar("", "Goodwill")
        assert not names_are_similar("Goodwill", "")

    def test_whitespace_only_names_do_not_match(self):
        """A name made of spaces is no name."""
        assert not names_are_similar("   ", "   ")
        assert not names_are_similar("  ", "Goodwill")
        assert not names_are_similar("Goodwill", "  ")


class TestEvaluatePair:
    """The whole decision: phone number, address, name."""

    @pytest.fixture
    def goodwill_somerville(self, make_location):
        """A real Goodwill store in Somerville."""
        return make_location(
            data_source=DataSource.OPENSTREETMAP,
            data_source_id="osm-node-1546690479",
            name="Goodwill",
            lat=42.3947393,
            lon=-71.1216433,
            address=Address(
                street="230 Elm Street",
                city="Somerville",
                state="MA",
                postcode="02144",
            ),
            contact=Contact(phone="+1-617-628-3618"),
        )

    @pytest.fixture
    def goodwill_jamaica_plain(self, make_location):
        """A real Goodwill store in Jamaica Plain."""
        return make_location(
            data_source=DataSource.OPENSTREETMAP,
            data_source_id="osm-node-2298266051",
            name="Goodwill",
            lat=42.312046,
            lon=-71.1140475,
            address=Address(street="678 Centre Street"),
            contact=Contact(phone="+1617-522-1415"),
        )

    def test_phone_tier_same_phone(self, make_location):
        """The phone number settles it."""
        loc1 = make_location(
            contact=Contact(phone="617-628-3618"),
            address=Address(street="230 Elm St"),
        )
        loc2 = make_location(
            contact=Contact(phone="(617) 628-3618"),
            address=Address(street="Different St"),
        )
        assert evaluate_pair(loc1, loc2) == MatchTier.PHONE

    def test_phone_tier_multi_value_intersection(self, make_location):
        """One number in common is enough."""
        loc1 = make_location(contact=Contact(phone="617-628-3618;617-555-0100"))
        loc2 = make_location(contact=Contact(phone="617-628-3618"))
        assert evaluate_pair(loc1, loc2) == MatchTier.PHONE

    def test_phone_tier_no_match_different_phones(self, make_location):
        """Other numbers and other streets make two shops."""
        loc1 = make_location(
            contact=Contact(phone="617-628-3618"),
            address=Address(street="230 Elm St"),
            name="Same Name",
        )
        loc2 = make_location(
            contact=Contact(phone="617-555-0100"),
            address=Address(street="231 Elm St"),
            name="Same Name",
        )
        # Should fall through to ADDRESS or NAME
        result = evaluate_pair(loc1, loc2)
        assert result != MatchTier.PHONE

    def test_address_tier_same_house_and_street(self, make_location):
        """Without a phone number, the address decides."""
        loc1 = make_location(
            contact=Contact(phone=None),
            address=Address(street="230 Elm Street"),
        )
        loc2 = make_location(
            contact=Contact(phone=None),
            address=Address(street="230 Elm St"),
        )
        assert evaluate_pair(loc1, loc2) == MatchTier.ADDRESS

    def test_address_tier_similar_street_name(self, make_location):
        """"Union Pk St" and "Union Park St" are one street."""
        loc1 = make_location(
            contact=Contact(phone=None), address=Address(street="120 Union Pk St")
        )
        loc2 = make_location(
            contact=Contact(phone=None), address=Address(street="120 Union Park Street")
        )
        assert evaluate_pair(loc1, loc2) == MatchTier.ADDRESS

    def test_address_tier_same_unit_matches(self, make_location):
        """The same building and the same suite."""
        loc1 = make_location(
            contact=Contact(phone=None),
            address=Address(street="119 Braintree St Ste 405"),
        )
        loc2 = make_location(
            contact=Contact(phone=None),
            address=Address(street="119 Braintree Street Suite 405"),
        )
        assert evaluate_pair(loc1, loc2) == MatchTier.ADDRESS

    def test_address_tier_different_unit_types_same_number(self, make_location):
        """"Apt 15" and "#15" are the same door."""
        test_pairs = [
            ("119 Braintree St Apt 15", "119 Braintree St Unit 15"),
            ("119 Braintree St Apt 15", "119 Braintree St #15"),
            ("119 Braintree St Unit 15", "119 Braintree St #15"),
            ("119 Braintree St Ste 405", "119 Braintree St Suite 405"),
            ("119 Braintree St Rm 15", "119 Braintree St Room 15"),
            ("119 Braintree St Fl 3", "119 Braintree St Floor 3"),
        ]

        for addr1, addr2 in test_pairs:
            loc1 = make_location(
                contact=Contact(phone=None), address=Address(street=addr1)
            )
            loc2 = make_location(
                contact=Contact(phone=None), address=Address(street=addr2)
            )
            result = evaluate_pair(loc1, loc2)
            assert result == MatchTier.ADDRESS, f"Failed to match {addr1} with {addr2}"

    def test_address_tier_different_units_rejected(self, make_location):
        """The same building and another door make two businesses."""
        test_pairs = [
            (
                "119 Braintree St Ste 405",
                "119 Braintree St Ste 200",
                "Smith Law Firm",
                "Jones Accounting",
            ),
            (
                "119 Braintree St Apt 15",
                "119 Braintree St Apt 16",
                "Anderson Family",
                "Peterson Family",
            ),
            (
                "119 Braintree St #15",
                "119 Braintree St #15A",
                "Tech Startup Inc",
                "Design Studio LLC",
            ),
            (
                "119 Braintree St Bldg A",
                "119 Braintree St Bldg B",
                "Distribution Center",
                "Marketing Agency",
            ),
        ]

        for addr1, addr2, name1, name2 in test_pairs:
            loc1 = make_location(
                contact=Contact(phone=None),
                address=Address(street=addr1),
                name=name1,
            )
            loc2 = make_location(
                contact=Contact(phone=None),
                address=Address(street=addr2),
                name=name2,
            )
            # Should not match on ADDRESS tier, and names differ so no match at all
            result = evaluate_pair(loc1, loc2)
            assert result is None, (
                f"Incorrectly matched {addr1} ({name1}) with {addr2} ({name2})"
            )

    def test_address_tier_unit_number_with_letter_suffix(self, make_location):
        """"15A" only fits "15A"."""
        loc1 = make_location(
            contact=Contact(phone=None),
            address=Address(street="119 Braintree St #15A"),
            name="Business A",
        )
        loc2 = make_location(
            contact=Contact(phone=None),
            address=Address(street="119 Braintree St Apt 15A"),
            name="Business A",
        )
        # 15A == 15A, should match on ADDRESS
        result = evaluate_pair(loc1, loc2)
        assert result == MatchTier.ADDRESS

    def test_address_tier_one_missing_unit_accepts(self, make_location):
        """One record leaves out the suite. We give it the benefit of the doubt."""
        loc1 = make_location(
            contact=Contact(phone=None),
            address=Address(street="119 Braintree St Ste 405"),
        )
        loc2 = make_location(
            contact=Contact(phone=None), address=Address(street="119 Braintree St")
        )
        assert evaluate_pair(loc1, loc2) == MatchTier.ADDRESS

    def test_address_tier_house_number_with_letter_suffix(self, make_location):
        """A house number with a letter fits the same one."""
        loc1 = make_location(
            contact=Contact(phone=None),
            address=Address(street="176A Middle Street"),
            name="Boston Bike Shop",
        )
        loc2 = make_location(
            contact=Contact(phone=None),
            address=Address(street="176A Middle St"),
            name="Boston Bike Shop",
        )
        # Should match on ADDRESS tier (house number "176A" extracted correctly)
        assert evaluate_pair(loc1, loc2) == MatchTier.ADDRESS

    def test_address_tier_different_letter_suffixes_no_match(self, make_location):
        """176A and 176B are neighbors."""
        loc1 = make_location(
            contact=Contact(phone=None),
            address=Address(street="176A Middle St"),
            name="Bike Shop",
        )
        loc2 = make_location(
            contact=Contact(phone=None),
            address=Address(street="176B Middle St"),
            name="Coffee Shop",
        )
        # Should NOT match (176A != 176B, different businesses)
        assert evaluate_pair(loc1, loc2) is None

    def test_address_tier_no_match_different_house_number(self, make_location):
        """Another house number is another place."""
        loc1 = make_location(
            contact=Contact(phone=None),
            address=Address(street="230 Elm St"),
            name="Same Business",
        )
        loc2 = make_location(
            contact=Contact(phone=None),
            address=Address(street="232 Elm St"),
            name="Same Business",
        )
        # Different addresses = different locations, even if names match
        result = evaluate_pair(loc1, loc2)
        assert result is None

    def test_name_tier_similar_names(self, make_location):
        """With nothing else to go on, the name decides."""
        loc1 = make_location(
            contact=Contact(phone=None),
            address=Address(street=None),
            name="Goodwill",
        )
        loc2 = make_location(
            contact=Contact(phone=None),
            address=Address(street=None),
            name="Goodwill Store & Donation Center",
        )
        assert evaluate_pair(loc1, loc2) == MatchTier.NAME

    def test_no_match_different_everything(self, make_location):
        """Nothing fits."""
        loc1 = make_location(
            contact=Contact(phone="617-628-3618"),
            address=Address(street="230 Elm St"),
            name="Joe's Shoe Repair",
        )
        loc2 = make_location(
            contact=Contact(phone="617-555-0100"),
            address=Address(street="100 Main St"),
            name="Tony's Shoe Repair",
        )
        assert evaluate_pair(loc1, loc2) is None

    def test_real_goodwill_locations_different_stores(
        self, goodwill_somerville, goodwill_jamaica_plain
    ):
        """Two real stores of one chain. The name is the same, and everything else is not."""
        # These are 9+ km apart, so they'd be filtered by distance gate,
        # but if we did compare them, phone and address differ
        result = evaluate_pair(goodwill_somerville, goodwill_jamaica_plain)
        # Different addresses = different locations, should not match
        assert result is None

    def test_blank_names_dont_match_on_name_tier(self, make_location):
        """Two places without a name, close together, stay two places."""
        loc1 = make_location(
            name="",
            lat=42.3588,
            lon=-71.0707,
            address=Address(street="100 Main St"),
            contact=Contact(),
        )
        loc2 = make_location(
            name="",
            lat=42.3589,
            lon=-71.0707,
            address=Address(street="200 Main St"),
            contact=Contact(),
        )
        # Should not match on any tier
        assert evaluate_pair(loc1, loc2) is None

    def test_name_tier_one_address_missing(self, make_location):
        """One record has no address, so the name decides."""
        loc1 = make_location(
            contact=Contact(phone=None),
            address=Address(street="230 Elm St"),
            name="Goodwill",
        )
        loc2 = make_location(
            contact=Contact(phone=None),
            address=Address(street=None),  # Missing address
            name="Goodwill Store & Donation Center",
        )
        assert evaluate_pair(loc1, loc2) == MatchTier.NAME

    def test_address_tier_same_number_different_streets(self, make_location):
        """Number 100 exists in every street."""
        loc1 = make_location(
            contact=Contact(phone=None),
            address=Address(street="230 Elm St"),
            name="Same Business Name",
        )
        loc2 = make_location(
            contact=Contact(phone=None),
            address=Address(street="230 Oak St"),  # Different street
            name="Same Business Name",
        )
        # Different streets = different locations, even with same name
        assert evaluate_pair(loc1, loc2) is None

    def test_address_tier_same_name_different_suffix_no_match(self, make_location):
        """Boston often has a street and an avenue with the same name. They are different places."""
        loc1 = make_location(
            contact=Contact(phone=None),
            address=Address(street="1000 Commonwealth Avenue"),
            name="Business on Ave",
        )
        loc2 = make_location(
            contact=Contact(phone=None),
            address=Address(street="1000 Commonwealth Court"),
            name="Business on Court",
        )
        # Different suffixes = different streets, should NOT match
        assert evaluate_pair(loc1, loc2) is None

    def test_address_tier_different_directional_suffix_no_match(self, make_location):
        """"Main Street North" and "Main Street South" are different streets."""
        loc1 = make_location(
            contact=Contact(phone=None),
            address=Address(street="100 Main Street North"),
            name="Business on North",
        )
        loc2 = make_location(
            contact=Contact(phone=None),
            address=Address(street="100 Main Street South"),
            name="Business on South",
        )
        # Different directional suffixes = different streets
        assert evaluate_pair(loc1, loc2) is None

    def test_address_tier_directional_different_position_matches(self, make_location):
        """"North Main Street" and "Main Street North" are the same street, written by two
        people.
        """
        loc1 = make_location(
            contact=Contact(phone=None),
            address=Address(street="100 North Main Street"),
            name="Business A",
        )
        loc2 = make_location(
            contact=Contact(phone=None),
            address=Address(street="100 Main Street North"),
            name="Business A",
        )
        # Same directional, different position = same street
        assert evaluate_pair(loc1, loc2) == MatchTier.ADDRESS

    def test_name_tier_one_address_unparseable(self, make_location):
        """One address makes no sense, so the name decides."""
        loc1 = make_location(
            contact=Contact(phone=None),
            address=Address(street="230 Elm St"),
            name="Goodwill",
        )
        loc2 = make_location(
            contact=Contact(phone=None),
            address=Address(street="!!!"),  # Unparseable
            name="Goodwill Store",
        )
        # Can't compare addresses, falls back to NAME
        assert evaluate_pair(loc1, loc2) == MatchTier.NAME


class TestMatchingConstants:
    """Guards the numbers we settled on after trying them out on real data."""

    def test_max_distance_is_reasonable(self):
        """Whoever changes the distance should think twice, and change it here too."""
        assert MAX_MATCH_DISTANCE_M == 150

    def test_name_threshold_is_reasonable(self):
        """Lower mixes up shops, and higher misses matches."""
        assert 85 <= NAME_SIMILARITY_THRESHOLD <= 95

    def test_street_threshold_is_reasonable(self):
        """The same goes for streets."""
        assert 85 <= STREET_SIMILARITY_THRESHOLD <= 95
