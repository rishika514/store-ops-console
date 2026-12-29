from __future__ import annotations

import random
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.models import ActivityLog, Allocation, Product, Sale, Store

SEED_STORES = [
    {"code": "BLR-01", "name": "Bengaluru Flagship", "city": "Bengaluru", "region": "South", "capacity_units": 520},
    {"code": "BOM-01", "name": "Mumbai Kala Ghoda", "city": "Mumbai", "region": "West", "capacity_units": 480},
    {"code": "DEL-01", "name": "Delhi Mehrauli", "city": "Delhi", "region": "North", "capacity_units": 460},
    {"code": "HYD-01", "name": "Hyderabad Jubilee Hills", "city": "Hyderabad", "region": "South", "capacity_units": 380},
]

SEED_PRODUCTS = [
    {"sku": "KOS-SAR-001", "name": "Kanjeevaram Silk Saree", "category": "Sarees", "collection": "Heritage Edit", "unit_price": 18500.0},
    {"sku": "KOS-KUR-002", "name": "Chanderi Kurta Set", "category": "Kurtas", "collection": "Monsoon Capsule", "unit_price": 6800.0},
    {"sku": "KOS-LEH-003", "name": "Banarasi Bridal Lehenga", "category": "Lehengas", "collection": "Atelier Festive", "unit_price": 42000.0},
    {"sku": "KOS-DUP-004", "name": "Organza Scallop Dupatta", "category": "Dupattas", "collection": "Monsoon Capsule", "unit_price": 4200.0},
    {"sku": "KOS-BLZ-005", "name": "Raw Silk Structured Blazer", "category": "Outerwear", "collection": "Modern Tailoring", "unit_price": 12400.0},
    {"sku": "KOS-DRP-006", "name": "Pleated Satin Drape Dress", "category": "Dresses", "collection": "Evening Line", "unit_price": 14900.0},
    {"sku": "KOS-SHW-007", "name": "Pashmina Handloom Shawl", "category": "Accessories", "collection": "Winter Loom", "unit_price": 16200.0},
    {"sku": "KOS-JKT-008", "name": "Embroidered Bandhgala Jacket", "category": "Outerwear", "collection": "Atelier Festive", "unit_price": 15800.0},
]

SEED_ACTIVITIES = [
    {
        "event_type": "allocation",
        "title": "Replenishment approved for KOS-SAR-001",
        "detail": "12 units queued for Bengaluru Flagship ahead of weekend bridal appointments.",
        "actor": "Ananya R.",
        "minutes_ago": 18,
    },
    {
        "event_type": "sales",
        "title": "Strong sell-through in Mumbai Kala Ghoda",
        "detail": "Chanderi Kurta Set (KOS-KUR-002) reached 82% of weekly target.",
        "actor": "POS Sync",
        "minutes_ago": 74,
    },
    {
        "event_type": "alert",
        "title": "Low stock threshold on KOS-LEH-003",
        "detail": "Hyderabad Jubilee Hills dropped below reorder point with 4 units on hand.",
        "actor": "Inventory Monitor",
        "minutes_ago": 165,
    },
    {
        "event_type": "transfer",
        "title": "Inter-store transfer dispatched",
        "detail": "6 units of Raw Silk Structured Blazer moved from Delhi Mehrauli to Mumbai.",
        "actor": "Vikram S.",
        "minutes_ago": 310,
    },
    {
        "event_type": "allocation",
        "title": "Winter Loom allocation calibrated",
        "detail": "Updated target buffer for Pashmina Handloom Shawl across North and South zones.",
        "actor": "Priya M.",
        "minutes_ago": 620,
    },
    {
        "event_type": "store",
        "title": "Weekly cycle count completed",
        "detail": "Delhi Mehrauli verified 100% of Atelier Festive SKUs with zero variance.",
        "actor": "Store Ops",
        "minutes_ago": 1440,
    },
]


async def seed_database(session: AsyncSession) -> dict[str, int]:
    """Seed stores, products, allocations, 40 sales records, and 6 activity entries.

    Idempotent: skips inserting entities that already exist.
    """
    rng = random.Random(20261229)

    store_count = await session.scalar(select(func.count(Store.id))) or 0
    if store_count == 0:
        for item in SEED_STORES:
            session.add(Store(**item))
        await session.commit()

    product_count = await session.scalar(select(func.count(Product.id))) or 0
    if product_count == 0:
        for item in SEED_PRODUCTS:
            session.add(Product(**item))
        await session.commit()

    stores = list((await session.scalars(select(Store).order_by(Store.id))).all())
    products = list((await session.scalars(select(Product).order_by(Product.id))).all())

    alloc_count = await session.scalar(select(func.count(Allocation.id))) or 0
    if alloc_count == 0:
        now = datetime.now(timezone.utc)
        for store in stores:
            base_multiplier = {
                "BLR-01": 1.15,
                "BOM-01": 1.10,
                "DEL-01": 1.00,
                "HYD-01": 0.85,
            }.get(store.code, 1.0)
            for product in products:
                allocated = int(round(rng.randint(18, 42) * base_multiplier))
                on_hand = max(2, allocated - rng.randint(2, 16))
                reorder_point = rng.randint(8, 14)
                session.add(
                    Allocation(
                        store_id=store.id,
                        product_id=product.id,
                        allocated_qty=allocated,
                        on_hand_qty=on_hand,
                        reorder_point=reorder_point,
                        updated_at=now - timedelta(hours=rng.randint(2, 48)),
                        updated_by="seed",
                    )
                )
        await session.commit()

    sales_count = await session.scalar(select(func.count(Sale.id))) or 0
    if sales_count == 0:
        now = datetime.now(timezone.utc)
        total_records = 40
        for idx in range(total_records):
            # Spread 40 sales evenly across the last 28 days (0..27 days ago).
            days_ago = int((idx * 28) / total_records)
            sold_at = now - timedelta(
                days=days_ago,
                hours=rng.randint(1, 12),
                minutes=rng.randint(0, 59),
            )
            store = stores[idx % len(stores)]
            product = products[(idx * 3 + rng.randint(0, 2)) % len(products)]
            quantity = rng.randint(1, 5)
            revenue = round(quantity * product.unit_price, 2)
            session.add(
                Sale(
                    store_id=store.id,
                    product_id=product.id,
                    quantity=quantity,
                    revenue=revenue,
                    sold_at=sold_at,
                )
            )
        await session.commit()

    activity_count = await session.scalar(select(func.count(ActivityLog.id))) or 0
    if activity_count == 0:
        now = datetime.now(timezone.utc)
        for entry in SEED_ACTIVITIES:
            session.add(
                ActivityLog(
                    event_type=entry["event_type"],
                    title=entry["title"],
                    detail=entry["detail"],
                    actor=entry["actor"],
                    created_at=now - timedelta(minutes=entry["minutes_ago"]),
                )
            )
        await session.commit()

    return {
        "stores": await session.scalar(select(func.count(Store.id))) or 0,
        "products": await session.scalar(select(func.count(Product.id))) or 0,
        "allocations": await session.scalar(select(func.count(Allocation.id))) or 0,
        "sales": await session.scalar(select(func.count(Sale.id))) or 0,
        "activities": await session.scalar(select(func.count(ActivityLog.id))) or 0,
    }
