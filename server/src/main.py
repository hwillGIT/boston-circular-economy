"""This is where the server starts. Think of it as the front desk of a building: it knows
which department answers which question, and sends every request to the right door.
"""

import logging

from api.answers import ERROR_ANSWERS, answer_http_error, answer_invalid_input
from api.failures import catch_failures
from api.internal.router import router as clinic_router
from api.public.impact import router as impact_router
from api.public.personas import router as persona_router
from api.public.repair_requests import router as repair_router
from api.public.router import router as public_router
from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException

# Puts the time in front of every line in the log. `deliver_events.py` writes its lines the same way.
logging.basicConfig(format="%(asctime)s %(levelname)s %(message)s")

# The server itself, and the name it goes by in its own documentation at /docs.
app = FastAPI(
    title="Boston Circular Economy API",
    description="API for interacting with server-side functionalities",
    version="0.1.0",
    responses=ERROR_ANSWERS,
)
app.middleware("http")(catch_failures)
# Every "no" gets the same five parts, whoever says it.
app.exception_handler(HTTPException)(answer_http_error)
app.exception_handler(RequestValidationError)(answer_invalid_input)
app.include_router(
    public_router,
    prefix="/api/v1",
    tags=["public"],
)
app.include_router(repair_router, prefix="/api/v1", tags=["repair requests"])
app.include_router(impact_router, prefix="/api/v1", tags=["impact"])
app.include_router(persona_router, prefix="/api/v1", tags=["personas"])
app.include_router(clinic_router, prefix="/api/v1/clinic", tags=["clinic"])
