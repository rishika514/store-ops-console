from __future__ import annotations

import os
import secrets
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent

load_dotenv(PROJECT_ROOT / ".env")

DEFAULT_DB_PATH = BASE_DIR / "store_ops.db"


def _normalize_database_url(raw_url: str | None) -> str:
    url = (raw_url or "").strip()
    if not url:
        return f"sqlite+aiosqlite:///{DEFAULT_DB_PATH}"
    if url.startswith("sqlite+pysqlite://"):
        url = "sqlite+aiosqlite://" + url[len("sqlite+pysqlite://"):]
    elif url.startswith("sqlite://") and not url.startswith("sqlite+aiosqlite://"):
        url = "sqlite+aiosqlite://" + url[len("sqlite://"):]
    # Keep the SQLite file consistently at backend/store_ops.db if env supplies ./store_ops.db.
    if url in {"sqlite+aiosqlite:///./store_ops.db", "sqlite+aiosqlite:///store_ops.db"}:
        return f"sqlite+aiosqlite:///{DEFAULT_DB_PATH}"
    return url


DATABASE_URL: str = _normalize_database_url(os.getenv("DATABASE_URL"))

# Shared HS256 secret used by both RapidAuth and wse-server.
# Reads JWT_SECRET from environment with a cryptographically random
# per-process fallback so no literal secret is ever hardcoded.
JWT_SECRET: str = os.getenv("JWT_SECRET") or secrets.token_urlsafe(48)
JWT_ALGORITHM: str = "HS256"
ACCESS_COOKIE_NAME: str = "access_token"
ACCESS_TOKEN_EXPIRE_SECONDS: int = 3600
REFRESH_TOKEN_EXPIRE_SECONDS: int = 60 * 60 * 24 * 7

_control_plane_port = int(os.getenv("CONTROL_PLANE_PORT", "0") or "0")
_raw_backend_port = int(os.getenv("BACKEND_PORT", "8100"))
BACKEND_PORT: int = (
    8100 if (_control_plane_port and _raw_backend_port == _control_plane_port) else _raw_backend_port
)
WSE_HOST: str = os.getenv("WSE_HOST", "127.0.0.1")
_raw_wse_port = int(os.getenv("WSE_PORT", "8101"))
WSE_PORT: int = (
    8101
    if (_raw_wse_port == BACKEND_PORT or (_control_plane_port and _raw_wse_port == _control_plane_port))
    else _raw_wse_port
)

_raw_origins = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:3000,http://127.0.0.1:3000",
)
CORS_ORIGINS: list[str] = [
    origin.strip() for origin in _raw_origins.split(",") if origin.strip()
]
_app_url = os.getenv("APP_URL", "").strip().rstrip("/")
if _app_url and _app_url not in CORS_ORIGINS:
    CORS_ORIGINS.append(_app_url)
