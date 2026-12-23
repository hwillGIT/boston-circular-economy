"""Checks the database setup itself."""

def test_creating_the_tables_again_keeps_the_data(database, clinic):
    """Someone will run the setup twice one day. Nothing may get lost."""
    before = database.clinics.list_all()
    database.create_tables()
    assert before and database.clinics.list_all() == before
