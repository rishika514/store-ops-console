from __future__ import annotations

import asyncio
import json
import uuid
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlparse

import jwt
import websockets
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from wse_server import RustWSEServer

from backend.config import (
    ACCESS_COOKIE_NAME,
    CORS_ORIGINS,
    JWT_ALGORITHM,
    JWT_SECRET,
    WSE_HOST,
    WSE_PORT,
)

ALLOCATION_TOPIC = "allocation"

wse_engine = RustWSEServer(
    host=WSE_HOST,
    port=WSE_PORT,
    jwt_secret=JWT_SECRET.encode("utf-8"),
    jwt_cookie_name=ACCESS_COOKIE_NAME,
    client_subscriptions=True,
    recovery_enabled=True,
    recovery_buffer_size=256,
    recovery_ttl=300,
)

wse_router = APIRouter(prefix="/wse", tags=["wse"])


def start_wse_server() -> None:
    if not wse_engine.is_running():
        wse_engine.start()


def stop_wse_server() -> None:
    if wse_engine.is_running():
        wse_engine.stop()


def get_wse_health() -> dict[str, Any]:
    snap = wse_engine.health_snapshot()
    return {
        "running": wse_engine.is_running(),
        "topic": ALLOCATION_TOPIC,
        "allocation_subscribers": wse_engine.get_topic_subscriber_count(ALLOCATION_TOPIC),
        "connections": snap.get("connections", 0),
        "recovery_enabled": snap.get("recovery_enabled", True),
        "uptime_secs": snap.get("uptime_secs", 0),
    }


def broadcast_allocation_event(event_type: str, payload: dict[str, Any]) -> dict[str, Any]:
    """Publish a structured WSE envelope to all subscribers on topic 'allocation'."""
    envelope = {
        "c": ALLOCATION_TOPIC,
        "t": event_type,
        "id": str(uuid.uuid4()),
        "p": payload,
        "v": 1,
        "ts": datetime.now(timezone.utc).isoformat(),
    }
    if wse_engine.is_running():
        wse_engine.broadcast(ALLOCATION_TOPIC, json.dumps(envelope))
    return envelope


def _is_origin_allowed(websocket: WebSocket) -> bool:
    origin = websocket.headers.get("origin")
    if not origin:
        return True
    parsed = urlparse(origin)
    origin_host = parsed.netloc.lower()
    expected_host = (
        websocket.headers.get("x-forwarded-host")
        or websocket.headers.get("host")
        or ""
    ).split(",")[0].strip().lower()
    if origin_host and expected_host and origin_host == expected_host:
        return True
    allowed_hosts = {urlparse(item).netloc.lower() for item in CORS_ORIGINS if item}
    return origin_host in allowed_hosts


def _verify_ws_cookie_token(websocket: WebSocket) -> str | None:
    token = websocket.cookies.get(ACCESS_COOKIE_NAME)
    if not token:
        return None
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.PyJWTError:
        return None
    if payload.get("type") != "access" or not payload.get("sub"):
        return None
    return token


async def _proxy_to_rust_wse(websocket: WebSocket) -> None:
    if not _is_origin_allowed(websocket):
        await websocket.close(code=1008, reason="Origin not allowed")
        return

    token = _verify_ws_cookie_token(websocket)
    if not token:
        await websocket.close(code=4401, reason="Authentication required")
        return

    await websocket.accept()
    upstream_url = f"ws://{WSE_HOST}:{WSE_PORT}/wse"
    upstream_headers = {"Cookie": f"{ACCESS_COOKIE_NAME}={token}"}

    try:
        async with websockets.connect(
            upstream_url,
            additional_headers=upstream_headers,
            max_size=2**20,
        ) as upstream:

            async def client_to_upstream() -> None:
                while True:
                    msg = await websocket.receive()
                    msg_type = msg.get("type")
                    if msg_type == "websocket.disconnect":
                        break
                    if msg.get("text") is not None:
                        await upstream.send(msg["text"])
                    elif msg.get("bytes") is not None:
                        await upstream.send(msg["bytes"])

            async def upstream_to_client() -> None:
                async for raw in upstream:
                    if isinstance(raw, bytes):
                        await websocket.send_bytes(raw)
                    else:
                        await websocket.send_text(raw)

            tasks = [
                asyncio.create_task(client_to_upstream()),
                asyncio.create_task(upstream_to_client()),
            ]
            done, pending = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
            for task in pending:
                task.cancel()
            for task in done:
                exc = task.exception()
                if exc and not isinstance(exc, (WebSocketDisconnect, websockets.ConnectionClosed)):
                    raise exc
    except (WebSocketDisconnect, websockets.ConnectionClosed):
        pass
    except Exception:
        try:
            await websocket.close(code=1011, reason="WebSocket bridge error")
        except Exception:
            pass


@wse_router.websocket("")
async def wse_endpoint_root(websocket: WebSocket) -> None:
    await _proxy_to_rust_wse(websocket)


@wse_router.websocket("/")
async def wse_endpoint_slash(websocket: WebSocket) -> None:
    await _proxy_to_rust_wse(websocket)


@wse_router.get("/health")
async def wse_health() -> dict[str, Any]:
    return get_wse_health()
