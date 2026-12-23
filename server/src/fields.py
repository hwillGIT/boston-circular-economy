"""Field types that more than one part of the API accepts."""

from typing import Annotated

from pydantic import Field, StringConstraints

# Five digits, Massachusetts only (010xx to 027xx).
ZipCode = Annotated[str, StringConstraints(pattern=r"^0(1\d|2[0-7])\d{2}$")]

Pounds = Annotated[float, Field(gt=0, le=500, description="Weight of the item, in pounds.")]
