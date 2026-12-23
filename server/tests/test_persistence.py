def test_creating_the_tables_again_keeps_the_data(database, clinic):
    before = database.clinics.list_all()
    database.create_tables()
    assert before and database.clinics.list_all() == before
