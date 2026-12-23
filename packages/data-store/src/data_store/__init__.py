"""The storage room of the data jobs. Everything they find is put away here and picked up
again by the next step.
"""

from data_store.local_data_store import LocalDataStore

# What other parts of the project may take from here.
__all__ = ["LocalDataStore"]