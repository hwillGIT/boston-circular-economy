"""What the persona actions need saved. persistence/ provides it."""

from typing import Protocol

from personas.models import PersonaVisitInput, UsageCounts


class PersonaStore(Protocol):
    def save_visit(self, visit: PersonaVisitInput) -> None:
        """Saves a visit as it stands so far. Saving the same visit again changes nothing."""

    def count_usage(self) -> UsageCounts: ...


class PersonaStorage(Protocol):
    @property
    def personas(self) -> PersonaStore: ...
