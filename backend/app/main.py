from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse

from app.config import get_settings
from app.errors import register_error_handlers
from app.routers import applications, auth, companies, health, jobs, me, recruiter


def create_app() -> FastAPI:
    settings = get_settings()
    # debug stays off: with it on, Starlette answers crashes with a traceback page.
    app = FastAPI(title="JobBridge API", version="0.1.0", debug=False)

    @app.middleware("http")
    async def security_headers(request: Request, call_next) -> Response:
        response = await call_next(request)
        # Don't let browsers guess a different file type, frame the API, or leak URLs.
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "no-referrer")
        return response

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        max_age=600,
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
    app.include_router(me.router)
    return app


app = create_app()
