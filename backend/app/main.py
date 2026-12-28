from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse

from app.config import get_settings
from app.errors import register_error_handlers
from app.routers import applications, auth, companies, health, jobs, recruiter


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(title="JobBridge API", version="0.1.0")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
        # Lets the browser read the resume's file name when a recruiter downloads it.
        expose_headers=["Content-Disposition"],
    )
    register_error_handlers(app)

    @app.get("/", include_in_schema=False)
    def root() -> RedirectResponse:
        return RedirectResponse("/docs")

    app.include_router(health.router)
    app.include_router(auth.router)
    app.include_router(jobs.router)
    app.include_router(companies.router)
    app.include_router(applications.router)
    app.include_router(recruiter.router)
    return app


app = create_app()
