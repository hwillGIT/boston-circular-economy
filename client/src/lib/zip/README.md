# ZIP code centers

`massachusettsZipCenters.json` holds the center of every Massachusetts ZIP code that is an area on a map,
539 in total, as `[latitude, longitude]`. ZIP codes that are only used for post office boxes are not in it.

The source is the 2024 Gazetteer file for ZIP Code Tabulation Areas from the United States Census Bureau,
which is in the public domain:
https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2024_Gazetteer/2024_Gaz_zcta_national.zip

To update it, take the columns `GEOID`, `INTPTLAT`, and `INTPTLONG` of a newer file for the ZIP codes
from 01001 to 02799, 05501, and 05544, and round to four decimals.
