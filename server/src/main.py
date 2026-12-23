from api.internal.router import router as clinic_router
from api.public.impact import router as impact_router
from api.public.personas import router as persona_router
from api.public.repair_requests import router as repair_router
from api.public.router import router as public_router
from fastapi import FastAPI

app = FastAPI(
    title="Boston Circular Economy API",
    description="API for interacting with server-side functionalities",
    version="0.1.0",
)
app.include_router(
    public_router,
    prefix="/api/v1",
    tags=["public"],
)
app.include_router(repair_router, prefix="/api/v1", tags=["repair requests"])
app.include_router(impact_router, prefix="/api/v1", tags=["impact"])
app.include_router(persona_router, prefix="/api/v1", tags=["personas"])
app.include_router(clinic_router, prefix="/api/v1/clinic", tags=["clinic"])
