"""Builds the FastAPI application of the Boston Circular Economy server.

The module attribute `app` is the ASGI application that uvicorn serves as
`main:app`. The public router answers under `/api/v1`.
"""

from api.public.router import router as public_router
from fastapi import FastAPI

# Step 1: construct the application. The title, description, and version
# become the `info` block of the OpenAPI schema.
app = FastAPI(
    title="Boston Circular Economy API",
    description="API for interacting with server-side functionalities",
    version="0.1.0",
)
# Step 2: mount the public router on the application from step 1 under the
# `/api/v1` prefix. The `public` tag groups its operations in the OpenAPI schema.
app.include_router(
    public_router,
    prefix="/api/v1",
    tags=["public"],
)
