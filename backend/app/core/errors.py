"""Consistent error envelope: {"error": {"code", "message", "details"}}"""
import logging
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

log = logging.getLogger("app")


class AppError(Exception):
    def __init__(self, status: int, code: str, message: str, details=None):
        self.status, self.code, self.message, self.details = status, code, message, details


def NotFound(msg="Resource not found"):
    return AppError(404, "not_found", msg)


def Forbidden(msg="You do not have permission to perform this action"):
    return AppError(403, "forbidden", msg)


def BadRequest(msg, code="bad_request", details=None):
    return AppError(400, code, msg, details)


def Conflict(msg, code="conflict"):
    return AppError(409, code, msg)


def _body(code, message, details=None):
    return {"error": {"code": code, "message": message, "details": details}}


def install_handlers(app: FastAPI):
    @app.exception_handler(AppError)
    async def _app(_: Request, e: AppError):
        return JSONResponse(_body(e.code, e.message, e.details), status_code=e.status)

    @app.exception_handler(RequestValidationError)
    async def _val(_: Request, e: RequestValidationError):
        details = [{"field": ".".join(str(x) for x in er["loc"][1:]), "message": er["msg"]} for er in e.errors()]
        return JSONResponse(_body("validation_error", "Invalid request payload", details), status_code=422)

    @app.exception_handler(SQLAlchemyError)
    async def _db(_: Request, e: SQLAlchemyError):
        log.error("database_error type=%s", type(e).__name__)
        return JSONResponse(_body("service_unavailable", "The service is temporarily unavailable. Nothing was changed; please retry."), status_code=503)
