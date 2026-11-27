import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import get_settings
from app.core.errors import install_handlers
from app.routers import admin, auth, escalations, orders, refunds, tickets

logging.basicConfig(level=logging.INFO, format='{"ts":"%(asctime)s","level":"%(levelname)s","logger":"%(name)s","msg":"%(message)s"}')

logging.getLogger("httpx").setLevel(logging.WARNING)


@asynccontextmanager
async def lifespan(app: FastAPI):
    if get_settings().jwt_secret in ("change-me-in-env", "replace-with-a-long-random-string"):
        logging.getLogger("app").warning("JWT_SECRET is a placeholder; set a strong secret before any real deployment")
    if get_settings().seed_on_startup:
        from app.seed import seed
        seed()
    yield


def create_app() -> FastAPI:
    app = FastAPI(title="CartCare Support Platform API", version="1.0.0", lifespan=lifespan,
                  description="AI-assisted e-commerce customer support. Auth: Bearer JWT. Errors use {error:{code,message,details}}.")
    s = get_settings()
    app.add_middleware(CORSMiddleware, allow_origins=[o.strip() for o in s.cors_origins.split(",")], allow_credentials=False,
                       allow_methods=["*"], allow_headers=["*"])
    install_handlers(app)
    for r in (auth.router, orders.router, tickets.router, refunds.router, escalations.router, admin.router):
        app.include_router(r)
    return app


app = create_app()
