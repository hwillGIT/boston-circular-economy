"""Kinds of values that several parts of the site accept. They are checked in one place, so
a ZIP code that is good on one page is never refused on another.
"""

from typing import Annotated

from pydantic import Field, StringConstraints

# A Massachusetts ZIP code: five digits, from 010xx to 027xx.
ZipCode = Annotated[str, StringConstraints(pattern=r"^0(1\d|2[0-7])\d{2}$")]

# A weight a visitor could really carry in: more than nothing, and no more than 500 pounds.
Pounds = Annotated[float, Field(gt=0, le=500, description="Weight of the item, in pounds.")]
