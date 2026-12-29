from __future__ import annotations

import json
import math
import re
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from rapidauth import RapidAuth
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from backend.config import (
    ACCESS_COOKIE_NAME,
    ACCESS_TOKEN_EXPIRE_SECONDS,
    CORS_ORIGINS,
    JWT_SECRET,
    REFRESH_TOKEN_EXPIRE_SECONDS,
)
from backend.database import AsyncSessionLocal, get_db, init_db
from backend.models import ActivityLog, Allocation, Product, Sale, Store, User
from backend.seed import seed_database
from backend.wse_router import (
    broadcast_allocation_event,
    get_wse_health,
    start_wse_server,
    stop_wse_server,
    wse_router,
)

auth = RapidAuth(
    user_model=User,
    jwt_secret=JWT_SECRET,
    jwt={
        "access_expire": ACCESS_TOKEN_EXPIRE_SECONDS,
        "refresh_expire": REFRESH_TOKEN_EXPIRE_SECONDS,
    },
    get_db=get_db,
    router_prefix="/auth",
    router_tags=["auth"],
    email_verification_required=False,
)


@asynccontextmanager
async def lifespan(_: FastAPI):
    await init_db()
    async with AsyncSessionLocal() as session:
        await seed_database(session)
    start_wse_server()
    try:
        yield
    finally:
        stop_wse_server()


app = FastAPI(
    title="Store Ops Console API",
    version="0.2.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Requested-With"],
)


def _is_https(request: Request) -> bool:
    forwarded = request.headers.get("x-forwarded-proto", "")
    if forwarded:
        return forwarded.split(",")[0].strip().lower() == "https"
    return request.url.scheme.lower() == "https"


@app.middleware("http")
async def sync_wse_auth_cookie(request: Request, call_next):
    """Mirror RapidAuth's issued access token into an HttpOnly cookie solely
    for WebSocket handshakes (browsers cannot attach Authorization headers to
    WebSocket upgrades). The React app keeps the JWT in memory only.
    """
    response = await call_next(request)
    path = request.url.path.rstrip("/")

    if path == "/auth/logout" and request.method == "POST":
        response.delete_cookie(
            key=ACCESS_COOKIE_NAME,
            path="/",
            httponly=True,
            secure=_is_https(request),
            samesite="none" if _is_https(request) else "lax",
        )
        return response

    if (
        path in {"/auth/login", "/auth/register", "/auth/refresh"}
        and request.method == "POST"
        and 200 <= response.status_code < 300
    ):
        body = b""
        async for chunk in response.body_iterator:
            body += chunk

        headers = {k: v for k, v in response.headers.items() if k.lower() != "content-length"}
        new_response = Response(
            content=body,
            status_code=response.status_code,
            headers=headers,
            media_type=response.media_type,
        )
        try:
            payload = json.loads(body.decode("utf-8"))
            token = payload.get("access_token")
            if isinstance(token, str) and token:
                secure_flag = _is_https(request)
                new_response.set_cookie(
                    key=ACCESS_COOKIE_NAME,
                    value=token,
                    max_age=ACCESS_TOKEN_EXPIRE_SECONDS,
                    path="/",
                    httponly=True,
                    secure=secure_flag,
                    samesite="none" if secure_flag else "lax",
                )
        except Exception:
            pass
        return new_response

    return response


# Mount RapidAuth router and WSE real-time router.
app.include_router(auth.router)
app.include_router(wse_router)


def _derive_store_status(on_hand: int, low_stock_skus: int, total_skus: int) -> str:
    if on_hand == 0 or (total_skus > 0 and low_stock_skus >= max(3, total_skus // 2)):
        return "critical"
    if low_stock_skus >= 1:
        return "warning"
    return "healthy"


def _serialize_allocation(row: Allocation) -> dict[str, Any]:
    return {
        "id": row.id,
        "store_id": row.store_id,
        "store_code": row.store.code,
        "store_city": row.store.city,
        "store_name": row.store.name,
        "product_id": row.product_id,
        "sku": row.product.sku,
        "product_name": row.product.name,
        "category": row.product.category,
        "unit_price": row.product.unit_price,
        "unit_cost": row.product.unit_cost,
        "image_url": row.product.image_url,
        "allocated_qty": row.allocated_qty,
        "on_hand_qty": row.on_hand_qty,
        "reorder_point": row.reorder_point,
        "updated_at": row.updated_at.isoformat() if row.updated_at else None,
        "updated_by": row.updated_by,
    }


def _serialize_activity(entry: ActivityLog) -> dict[str, Any]:
    return {
        "id": entry.id,
        "event_type": entry.event_type,
        "title": entry.title,
        "detail": entry.detail,
        "actor": entry.actor,
        "created_at": entry.created_at.isoformat(),
    }


async def _compute_allocation_plan(
    db: AsyncSession,
    product_id: int,
) -> dict[str, Any]:
    product = (await db.scalars(select(Product).where(Product.id == product_id))).one_or_none()
    if product is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found",
        )

    alloc_stmt = (
        select(Allocation)
        .options(selectinload(Allocation.store), selectinload(Allocation.product))
        .where(Allocation.product_id == product_id)
        .order_by(Allocation.store_id)
    )
    allocations = list((await db.scalars(alloc_stmt)).all())

    cutoff = datetime.now(timezone.utc) - timedelta(days=28)
    sales_rows = (
        await db.execute(
            select(Sale.store_id, func.coalesce(func.sum(Sale.quantity), 0))
            .where(Sale.product_id == product_id, Sale.sold_at >= cutoff)
            .group_by(Sale.store_id)
        )
    ).all()
    sales_by_store: dict[int, int] = {int(sid): int(qty) for sid, qty in sales_rows}
    total_sales = sum(sales_by_store.values())
    total_available_stock = sum(row.on_hand_qty for row in allocations)

    if total_sales == 0:
        return {
            "product": {
                "id": product.id,
                "sku": product.sku,
                "name": product.name,
                "category": product.category,
                "collection": product.collection,
                "unit_price": product.unit_price,
                "unit_cost": product.unit_cost,
                "image_url": product.image_url,
            },
            "items": [],
            "reason": "no sales history",
            "total_sales": 0,
            "total_available_stock": total_available_stock,
            "total_suggested": 0,
            "generated_at": datetime.now(timezone.utc).isoformat(),
        }

    items: list[dict[str, Any]] = []
    for row in allocations:
        sold_28d = sales_by_store.get(row.store_id, 0)
        share = sold_28d / total_sales
        suggested = math.floor(share * total_available_stock)
        share_pct = round(share * 100, 1)
        reason = (
            f"{share_pct:.1f}% of 28-day sales ({sold_28d}/{total_sales} units) "
            f"of {total_available_stock} available stock"
        )

        items.append(
            {
                "allocation_id": row.id,
                "store_id": row.store_id,
                "store_code": row.store.code,
                "store_city": row.store.city,
                "store_name": row.store.name,
                "product_id": product.id,
                "sku": product.sku,
                "current_stock": row.on_hand_qty,
                "allocated_qty": row.allocated_qty,
                "reorder_point": row.reorder_point,
                "sales_28d": sold_28d,
                "share_pct": share_pct,
                "suggested_qty": suggested,
                "reason": reason,
                "updated_at": row.updated_at.isoformat() if row.updated_at else None,
            }
        )

    return {
        "product": {
            "id": product.id,
            "sku": product.sku,
            "name": product.name,
            "category": product.category,
            "collection": product.collection,
            "unit_price": product.unit_price,
            "unit_cost": product.unit_cost,
            "image_url": product.image_url,
        },
        "items": items,
        "reason": None,
        "total_sales": total_sales,
        "total_available_stock": total_available_stock,
        "total_suggested": sum(item["suggested_qty"] for item in items),
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }


@app.get("/health")
async def health(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    stores = await db.scalar(select(func.count(Store.id))) or 0
    products = await db.scalar(select(func.count(Product.id))) or 0
    allocations = await db.scalar(select(func.count(Allocation.id))) or 0
    sales = await db.scalar(select(func.count(Sale.id))) or 0
    users = await db.scalar(select(func.count(User.id))) or 0
    activities = await db.scalar(select(func.count(ActivityLog.id))) or 0
    return {
        "status": "ok",
        "service": "store-ops-console",
        "database": "sqlite",
        "counts": {
            "users": users,
            "stores": stores,
            "products": products,
            "allocations": allocations,
            "sales": sales,
            "activities": activities,
        },
        "wse": get_wse_health(),
    }


@app.get("/api/dashboard")
async def get_dashboard(
    _: Any = Depends(auth.get_current_user()),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    total_skus = await db.scalar(select(func.count(Product.id))) or 0
    stores_active = await db.scalar(select(func.count(Store.id))) or 0

    stores = list(
        (
            await db.scalars(
                select(Store).options(selectinload(Store.allocations)).order_by(Store.id)
            )
        ).all()
    )

    units_in_stock = 0
    pending_allocations = 0
    stock_by_store: list[dict[str, Any]] = []

    for store in stores:
        on_hand = sum(a.on_hand_qty for a in store.allocations)
        allocated = sum(a.allocated_qty for a in store.allocations)
        low_skus = sum(1 for a in store.allocations if a.on_hand_qty <= a.reorder_point)
        units_in_stock += on_hand
        pending_allocations += sum(
            1 for a in store.allocations if a.allocated_qty > a.on_hand_qty
        )
        stock_by_store.append(
            {
                "store_id": store.id,
                "code": store.code,
                "name": store.name,
                "city": store.city,
                "on_hand": on_hand,
                "allocated": allocated,
                "capacity_units": store.capacity_units,
                "status": _derive_store_status(on_hand, low_skus, len(store.allocations)),
            }
        )

    activity_rows = list(
        (
            await db.scalars(
                select(ActivityLog).order_by(ActivityLog.created_at.desc(), ActivityLog.id.desc()).limit(6)
            )
        ).all()
    )

    cutoff = datetime.now(timezone.utc) - timedelta(days=27)
    recent_sales = list(
        (
            await db.scalars(
                select(Sale).where(Sale.sold_at >= cutoff).order_by(Sale.sold_at.asc())
            )
        ).all()
    )
    trend_buckets: dict[str, dict[str, Any]] = {}
    for offset in range(28):
        day = (cutoff + timedelta(days=offset)).date()
        key = day.isoformat()
        trend_buckets[key] = {
            "date": day.strftime("%b %d"),
            "units": 0,
            "revenue": 0.0,
        }
    for sale in recent_sales:
        key = sale.sold_at.date().isoformat()
        if key in trend_buckets:
            trend_buckets[key]["units"] += sale.quantity
            trend_buckets[key]["revenue"] = round(
                trend_buckets[key]["revenue"] + sale.revenue, 2
            )

    return {
        "stats": {
            "total_skus": total_skus,
            "stores_active": stores_active,
            "units_in_stock": units_in_stock,
            "pending_allocations": pending_allocations,
        },
        "stock_by_store": stock_by_store,
        "sales_trend": list(trend_buckets.values()),
        "recent_activity": [_serialize_activity(a) for a in activity_rows],
    }


@app.get("/api/stores")
async def list_stores(
    _: Any = Depends(auth.get_current_user()),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = (
        await db.scalars(
            select(Store).options(selectinload(Store.allocations)).order_by(Store.id)
        )
    ).all()
    result: list[dict[str, Any]] = []
    for s in rows:
        on_hand = sum(a.on_hand_qty for a in s.allocations)
        allocated = sum(a.allocated_qty for a in s.allocations)
        low_skus = sum(1 for a in s.allocations if a.on_hand_qty <= a.reorder_point)
        utilization = int(round((on_hand / s.capacity_units) * 100)) if s.capacity_units else 0
        result.append(
            {
                "id": s.id,
                "code": s.code,
                "name": s.name,
                "city": s.city,
                "region": s.region,
                "capacity_units": s.capacity_units,
                "stock_count": on_hand,
                "allocated_count": allocated,
                "sku_count": len(s.allocations),
                "low_stock_skus": low_skus,
                "utilization_pct": min(100, utilization),
                "status": _derive_store_status(on_hand, low_skus, len(s.allocations)),
            }
        )
    return result


class CreateStoreRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    city: str = Field(min_length=2, max_length=80)
    region: str = Field(default="Domestic", min_length=2, max_length=40)
    capacity_units: int = Field(default=360, ge=20, le=5000)


@app.post("/api/stores", status_code=status.HTTP_201_CREATED)
async def create_store(
    body: CreateStoreRequest,
    user: Any = Depends(auth.get_current_user()),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    name = body.name.strip()
    city = body.city.strip()
    region = body.region.strip() or "Domestic"

    existing_city = await db.scalar(
        select(Store).where(func.lower(Store.city) == city.lower())
    )
    if existing_city is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"A store in {city} already exists.",
        )

    prefix = re.sub(r"[^A-Za-z]", "", city).upper()[:3].ljust(3, "X")
    existing_codes = set((await db.scalars(select(Store.code))).all())
    seq = 1
    code = f"{prefix}-{seq:02d}"
    while code in existing_codes:
        seq += 1
        code = f"{prefix}-{seq:02d}"

    store = Store(
        code=code,
        name=name,
        city=city,
        region=region,
        capacity_units=body.capacity_units,
    )
    db.add(store)
    await db.flush()

    products = list((await db.scalars(select(Product).order_by(Product.id))).all())
    now = datetime.now(timezone.utc)
    actor = getattr(user, "username", None) or getattr(user, "email", "operator")
    for product in products:
        db.add(
            Allocation(
                store_id=store.id,
                product_id=product.id,
                allocated_qty=0,
                on_hand_qty=0,
                reorder_point=10,
                updated_at=now,
                updated_by=actor,
            )
        )

    db.add(
        ActivityLog(
            event_type="store",
            title=f"Store added: {name}",
            detail=f"Opened location {code} in {city} with {len(products)} SKUs initialized.",
            actor=actor,
            created_at=now,
        )
    )

    await db.commit()
    await db.refresh(store)

    return {
        "id": store.id,
        "code": store.code,
        "name": store.name,
        "city": store.city,
        "region": store.region,
        "capacity_units": store.capacity_units,
        "stock_count": 0,
        "allocated_count": 0,
        "sku_count": len(products),
        "low_stock_skus": len(products),
        "utilization_pct": 0,
        "status": "critical",
    }


@app.get("/api/products")
async def list_products(
    _: Any = Depends(auth.get_current_user()),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    stmt = (
        select(Product)
        .options(selectinload(Product.allocations).selectinload(Allocation.store))
        .order_by(Product.id)
    )
    rows = (await db.scalars(stmt)).all()
    result: list[dict[str, Any]] = []
    for p in rows:
        store_stock = sorted(
            [
                {
                    "allocation_id": a.id,
                    "store_id": a.store_id,
                    "store_code": a.store.code,
                    "store_name": a.store.name,
                    "store_city": a.store.city,
                    "on_hand_qty": a.on_hand_qty,
                    "allocated_qty": a.allocated_qty,
                    "reorder_point": a.reorder_point,
                }
                for a in p.allocations
            ],
            key=lambda item: item["store_id"],
        )
        result.append(
            {
                "id": p.id,
                "sku": p.sku,
                "name": p.name,
                "category": p.category,
                "collection": p.collection,
                "unit_price": p.unit_price,
                "unit_cost": p.unit_cost,
                "image_url": p.image_url,
                "total_on_hand": sum(item["on_hand_qty"] for item in store_stock),
                "total_allocated": sum(item["allocated_qty"] for item in store_stock),
                "store_stock": store_stock,
            }
        )
    return result


@app.get("/api/allocations")
async def list_allocations(
    _: Any = Depends(auth.get_current_user()),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    stmt = (
        select(Allocation)
        .options(selectinload(Allocation.store), selectinload(Allocation.product))
        .order_by(Allocation.store_id, Allocation.product_id)
    )
    rows = (await db.scalars(stmt)).all()
    return [_serialize_allocation(row) for row in rows]


@app.get("/api/allocation/plan")
async def get_allocation_plan(
    product_id: int = Query(gt=0),
    _: Any = Depends(auth.get_current_user()),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    return await _compute_allocation_plan(db, product_id)


class RunAllocationRequest(BaseModel):
    product_id: int = Field(gt=0)


@app.get("/api/allocation/{product_id}")
async def get_allocation_by_product(
    product_id: int,
    response: Response,
    _: Any = Depends(auth.get_current_user()),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    if product_id <= 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="product_id must be a positive integer",
        )

    plan = await _compute_allocation_plan(db, product_id)
    public_items = [
        {
            "store_id": item["store_id"],
            "store_name": item["store_name"],
            "current_stock": item["current_stock"],
            "suggested_qty": item["suggested_qty"],
            "reason": item["reason"],
        }
        for item in plan["items"]
    ]

    if plan["total_sales"] == 0:
        response.headers["X-Allocation-Reason"] = "no sales history"

    broadcast_allocation_event("allocation_plan_updated", plan)
    return public_items


@app.post("/api/allocation/run")
async def run_allocation(
    body: RunAllocationRequest,
    user: Any = Depends(auth.get_current_user()),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    plan = await _compute_allocation_plan(db, body.product_id)
    actor = getattr(user, "username", None) or getattr(user, "email", "operator")
    now = datetime.now(timezone.utc)

    alloc_map = {item["allocation_id"]: item for item in plan["items"]}
    stmt = (
        select(Allocation)
        .options(selectinload(Allocation.store), selectinload(Allocation.product))
        .where(Allocation.product_id == body.product_id)
    )
    rows = list((await db.scalars(stmt)).all())

    updated_records: list[dict[str, Any]] = []
    if plan["total_sales"] > 0:
        for row in rows:
            suggestion = alloc_map.get(row.id)
            if suggestion is None:
                continue
            row.allocated_qty = int(suggestion["suggested_qty"])
            row.updated_at = now
            row.updated_by = actor

        db.add(
            ActivityLog(
                event_type="allocation",
                title=f"Allocation run for {plan['product']['sku']}",
                detail=(
                    f"Allocated {plan['total_suggested']} units across "
                    f"{len(plan['items'])} stores based on 28-day sales share."
                ),
                actor=actor,
                created_at=now,
            )
        )
        await db.commit()

        refreshed_rows = list((await db.scalars(stmt)).all())
        for row in refreshed_rows:
            updated_records.append(_serialize_allocation(row))
            if row.id in alloc_map:
                alloc_map[row.id]["allocated_qty"] = row.allocated_qty
                alloc_map[row.id]["updated_at"] = row.updated_at.isoformat()

    event_payload = {
        **plan,
        "items": list(alloc_map.values()),
        "updated_records": updated_records,
        "actor": actor,
        "ran_at": now.isoformat(),
    }
    broadcast_allocation_event("allocation_plan_updated", event_payload)

    return event_payload


@app.get("/api/sales")
async def list_sales(
    days: int = 28,
    _: Any = Depends(auth.get_current_user()),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    clamped_days = max(1, min(days, 90))
    cutoff = datetime.now(timezone.utc) - timedelta(days=clamped_days)
    stmt = (
        select(Sale)
        .options(selectinload(Sale.store), selectinload(Sale.product))
        .where(Sale.sold_at >= cutoff)
        .order_by(Sale.sold_at.desc())
    )
    rows = (await db.scalars(stmt)).all()
    return [
        {
            "id": row.id,
            "store_id": row.store_id,
            "store_city": row.store.city,
            "product_id": row.product_id,
            "sku": row.product.sku,
            "quantity": row.quantity,
            "revenue": row.revenue,
            "sold_at": row.sold_at.isoformat(),
        }
        for row in rows
    ]


class CreateSaleRequest(BaseModel):
    store_id: int = Field(gt=0)
    product_id: int = Field(gt=0)
    quantity: int = Field(gt=0)
    sold_at: Optional[datetime] = None


@app.post("/api/sales", status_code=status.HTTP_201_CREATED)
async def create_sale(
    body: CreateSaleRequest,
    user: Any = Depends(auth.get_current_user()),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    store = (await db.scalars(select(Store).where(Store.id == body.store_id))).one_or_none()
    if store is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Store not found",
        )
    product = (await db.scalars(select(Product).where(Product.id == body.product_id))).one_or_none()
    if product is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found",
        )

    sold_at = body.sold_at or datetime.now(timezone.utc)
    if sold_at.tzinfo is None:
        sold_at = sold_at.replace(tzinfo=timezone.utc)
    revenue = round(body.quantity * product.unit_price, 2)

    sale = Sale(
        store_id=store.id,
        product_id=product.id,
        quantity=body.quantity,
        revenue=revenue,
        sold_at=sold_at,
    )
    db.add(sale)

    actor = getattr(user, "username", None) or getattr(user, "email", "operator")
    db.add(
        ActivityLog(
            event_type="sales",
            title=f"Sale recorded for {product.sku}",
            detail=f"{body.quantity} unit(s) sold at {store.name} ({store.city}).",
            actor=actor,
            created_at=datetime.now(timezone.utc),
        )
    )

    await db.commit()
    await db.refresh(sale)

    return {
        "id": sale.id,
        "store_id": sale.store_id,
        "store_name": store.name,
        "store_city": store.city,
        "product_id": sale.product_id,
        "sku": product.sku,
        "quantity": sale.quantity,
        "revenue": sale.revenue,
        "sold_at": sale.sold_at.isoformat(),
    }


def _parse_optional_positive_int(raw: Optional[str], field_name: str) -> Optional[int]:
    if raw is None or raw.strip() == "":
        return None
    try:
        value = int(raw.strip())
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"{field_name} must be an integer",
        ) from exc
    if value <= 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"{field_name} must be a positive integer",
        )
    return value


@app.get("/api/inventory")
async def get_inventory(
    store_id: Optional[str] = Query(default=None),
    product_id: Optional[str] = Query(default=None),
    _: Any = Depends(auth.get_current_user()),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    parsed_store_id = _parse_optional_positive_int(store_id, "store_id")
    parsed_product_id = _parse_optional_positive_int(product_id, "product_id")

    stmt = (
        select(Allocation)
        .options(selectinload(Allocation.store), selectinload(Allocation.product))
        .order_by(Allocation.store_id, Allocation.product_id)
    )
    if parsed_store_id is not None:
        stmt = stmt.where(Allocation.store_id == parsed_store_id)
    if parsed_product_id is not None:
        stmt = stmt.where(Allocation.product_id == parsed_product_id)

    rows = (await db.scalars(stmt)).all()
    return [
        {
            **_serialize_allocation(row),
            "quantity": row.on_hand_qty,
        }
        for row in rows
    ]


class InventoryUpsertRequest(BaseModel):
    store_id: int = Field(gt=0)
    product_id: int = Field(gt=0)
    quantity: int = Field(ge=0)
    reorder_point: Optional[int] = Field(default=None, ge=0, le=1000)


@app.post("/api/inventory")
async def upsert_inventory(
    body: InventoryUpsertRequest,
    user: Any = Depends(auth.get_current_user()),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    store = (await db.scalars(select(Store).where(Store.id == body.store_id))).one_or_none()
    if store is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Store not found",
        )
    product = (await db.scalars(select(Product).where(Product.id == body.product_id))).one_or_none()
    if product is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found",
        )

    stmt = (
        select(Allocation)
        .options(selectinload(Allocation.store), selectinload(Allocation.product))
        .where(
            Allocation.store_id == body.store_id,
            Allocation.product_id == body.product_id,
        )
    )
    allocation = (await db.scalars(stmt)).one_or_none()
    now = datetime.now(timezone.utc)
    actor = getattr(user, "username", None) or getattr(user, "email", "operator")

    if allocation is None:
        allocation = Allocation(
            store_id=store.id,
            product_id=product.id,
            allocated_qty=0,
            on_hand_qty=body.quantity,
            reorder_point=body.reorder_point if body.reorder_point is not None else 10,
            updated_at=now,
            updated_by=actor,
        )
        db.add(allocation)
        action = "created"
    else:
        allocation.on_hand_qty = body.quantity
        if body.reorder_point is not None:
            allocation.reorder_point = body.reorder_point
        allocation.updated_at = now
        allocation.updated_by = actor
        action = "updated"

    await db.commit()
    allocation = (await db.scalars(stmt)).one()

    serialized = {
        **_serialize_allocation(allocation),
        "quantity": allocation.on_hand_qty,
        "action": action,
    }
    broadcast_allocation_event("allocation_updated", serialized)
    return serialized


class AllocationAdjustRequest(BaseModel):
    allocation_id: int = Field(gt=0)
    delta: int = Field(ge=-500, le=500)


@app.post("/api/allocations/adjust")
async def adjust_allocation(
    body: AllocationAdjustRequest,
    user: Any = Depends(auth.get_current_user()),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    stmt = (
        select(Allocation)
        .options(selectinload(Allocation.store), selectinload(Allocation.product))
        .where(Allocation.id == body.allocation_id)
    )
    allocation = (await db.scalars(stmt)).one_or_none()
    if allocation is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Allocation record not found",
        )

    new_allocated = max(0, allocation.allocated_qty + body.delta)
    new_on_hand = max(0, allocation.on_hand_qty + body.delta)
    allocation.allocated_qty = new_allocated
    allocation.on_hand_qty = new_on_hand
    allocation.updated_at = datetime.now(timezone.utc)
    allocation.updated_by = getattr(user, "username", None) or getattr(user, "email", "operator")

    await db.commit()
    await db.refresh(allocation)

    serialized = _serialize_allocation(allocation)
    broadcast_allocation_event("allocation_updated", serialized)
    return serialized
