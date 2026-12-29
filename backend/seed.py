from __future__ import annotations

import random
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.models import ActivityLog, Allocation, Product, Sale, Store

SEED_STORES = [
    {"code": "BLR-01", "name": "Bengaluru Flagship", "city": "Bengaluru", "region": "South", "capacity_units": 680},
    {"code": "BOM-01", "name": "Mumbai Kala Ghoda", "city": "Mumbai", "region": "West", "capacity_units": 540},
    {"code": "DEL-01", "name": "Delhi Mehrauli", "city": "Delhi", "region": "North", "capacity_units": 460},
    {"code": "HYD-01", "name": "Hyderabad Jubilee Hills", "city": "Hyderabad", "region": "South", "capacity_units": 360},
    {"code": "MAA-01", "name": "Chennai Nungambakkam", "city": "Chennai", "region": "South", "capacity_units": 320},
]

SEED_PRODUCTS = [
    {
        "sku": "KOS-SAR-001",
        "name": "Kanjeevaram Silk Saree",
        "category": "Saree",
        "collection": "Heritage Edit",
        "unit_price": 18500.0,
        "unit_cost": 9800.0,
        "image_url": "/src/assets/images/product_silk_saree_1798566639905.jpg",
    },
    {
        "sku": "KOS-KUR-002",
        "name": "Chanderi Kurta Set",
        "category": "Kurta",
        "collection": "Monsoon Capsule",
        "unit_price": 6800.0,
        "unit_cost": 3100.0,
        "image_url": "/src/assets/images/product_kurta_tailoring_1798566640631.jpg",
    },
    {
        "sku": "KOS-LEH-003",
        "name": "Banarasi Bridal Lehenga",
        "category": "Lehenga",
        "collection": "Atelier Festive",
        "unit_price": 42000.0,
        "unit_cost": 21500.0,
        "image_url": "/src/assets/images/product_bridal_lehenga_1798566641932.jpg",
    },
    {
        "sku": "KOS-ANA-004",
        "name": "Ivory Mirrorwork Anarkali",
        "category": "Anarkali",
        "collection": "Royal Soiree",
        "unit_price": 15600.0,
        "unit_cost": 7400.0,
        "image_url": "/src/assets/images/product_anarkali_suit_1798567055690.jpg",
    },
    {
        "sku": "KOS-GWN-005",
        "name": "Midnight Sequined Gown",
        "category": "Gown",
        "collection": "Evening Couture",
        "unit_price": 19400.0,
        "unit_cost": 8900.0,
        "image_url": "/src/assets/images/product_evening_gown_1798567056915.jpg",
    },
    {
        "sku": "KOS-SAR-006",
        "name": "Organza Floral Saree",
        "category": "Saree",
        "collection": "Spring Loom",
        "unit_price": 11900.0,
        "unit_cost": 5600.0,
        "image_url": "/src/assets/images/product_silk_saree_1798566639905.jpg",
    },
    {
        "sku": "KOS-LEH-007",
        "name": "Velvet Zardozi Lehenga",
        "category": "Lehenga",
        "collection": "Atelier Festive",
        "unit_price": 48500.0,
        "unit_cost": 24800.0,
        "image_url": "/src/assets/images/product_bridal_lehenga_1798566641932.jpg",
    },
    {
        "sku": "KOS-GWN-008",
        "name": "Champagne Draped Gown",
        "category": "Gown",
        "collection": "Evening Couture",
        "unit_price": 22800.0,
        "unit_cost": 10400.0,
        "image_url": "/src/assets/images/product_evening_gown_1798567056915.jpg",
    },
]

SEED_ACTIVITIES = [
    {
        "event_type": "allocation",
        "title": "Replenishment approved for KOS-SAR-001",
        "detail": "18 units queued for Bengaluru Flagship ahead of weekend bridal appointments.",
        "actor": "Ananya R.",
        "minutes_ago": 14,
    },
    {
        "event_type": "sales",
        "title": "Peak gown sell-through in Mumbai Kala Ghoda",
        "detail": "Midnight Sequined Gown (KOS-GWN-005) hit 91% of weekly cocktail edit target.",
        "actor": "POS Sync",
        "minutes_ago": 52,
    },
    {
        "event_type": "alert",
        "title": "Critical stock on KOS-LEH-003 in Chennai",
        "detail": "Chennai Nungambakkam dropped to 3 units on hand against a reorder point of 11.",
        "actor": "Inventory Monitor",
        "minutes_ago": 135,
    },
    {
        "event_type": "transfer",
        "title": "Inter-store transfer dispatched",
        "detail": "8 units of Ivory Mirrorwork Anarkali moved from Delhi Mehrauli to Hyderabad.",
        "actor": "Vikram S.",
        "minutes_ago": 290,
    },
    {
        "event_type": "allocation",
        "title": "Festive lehenga allocation calibrated",
        "detail": "Rebalanced Velvet Zardozi Lehenga (KOS-LEH-007) toward top-selling metro stores.",
        "actor": "Priya M.",
        "minutes_ago": 540,
    },
    {
        "event_type": "store",
        "title": "Chennai boutique cycle count verified",
        "detail": "Nungambakkam flagship logged all 8 SKUs with zero discrepancy.",
        "actor": "Store Ops",
        "minutes_ago": 1380,
    },
]

# Store inventory scale factors — deliberately uneven so charts show clear hierarchy.
_STORE_STOCK_PROFILE: dict[str, tuple[int, int, int, int]] = {
    # code: (min_on_hand, max_on_hand, min_target_gap, max_target_gap)
    "BLR-01": (36, 62, 6, 18),
    "BOM-01": (26, 48, 4, 15),
    "DEL-01": (18, 36, 3, 14),
    "HYD-01": (10, 24, 2, 12),
    "MAA-01": (4, 16, 4, 11),
}

# Uneven store sales weights for generating 96 realistic transactions across 28 days.
_STORE_SALE_WEIGHTS: dict[str, float] = {
    "BLR-01": 0.34,
    "BOM-01": 0.25,
    "DEL-01": 0.19,
    "HYD-01": 0.13,
    "MAA-01": 0.09,
}

# Category demand affinities per city so allocation suggestions vary meaningfully per SKU.
_STORE_CATEGORY_BOOST: dict[str, dict[str, float]] = {
    "BLR-01": {"Saree": 2.4, "Kurta": 1.6, "Lehenga": 1.2, "Anarkali": 1.3, "Gown": 1.1},
    "BOM-01": {"Saree": 1.0, "Kurta": 1.3, "Lehenga": 1.8, "Anarkali": 1.4, "Gown": 2.5},
    "DEL-01": {"Saree": 0.8, "Kurta": 1.1, "Lehenga": 2.6, "Anarkali": 1.9, "Gown": 1.2},
    "HYD-01": {"Saree": 1.5, "Kurta": 1.8, "Lehenga": 1.0, "Anarkali": 2.2, "Gown": 0.9},
    "MAA-01": {"Saree": 2.3, "Kurta": 1.4, "Lehenga": 0.5, "Anarkali": 0.8, "Gown": 0.6},
}

_STORE_QTY_RANGE: dict[str, tuple[int, int]] = {
    "BLR-01": (2, 6),
    "BOM-01": (2, 5),
    "DEL-01": (1, 4),
    "HYD-01": (1, 3),
    "MAA-01": (1, 2),
}


async def seed_database(session: AsyncSession) -> dict[str, int]:
    """Seed 5 stores, 8 categorized products with unit costs and imagery,
    varied store inventory totals, 96 uneven sales over 28 days, and 6 activities.

    Idempotent: skips inserting entities that already exist.
    """
    rng = random.Random(20261230)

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
            lo, hi, gap_lo, gap_hi = _STORE_STOCK_PROFILE.get(store.code, (12, 26, 2, 10))
            for product in products:
                # Bridal lehengas carry slightly tighter unit counts than everyday kurtas/sarees.
                cat_factor = {
                    "Saree": 1.15,
                    "Kurta": 1.25,
                    "Anarkali": 0.95,
                    "Gown": 0.85,
                    "Lehenga": 0.72,
                }.get(product.category, 1.0)
                on_hand = max(2, int(round(rng.randint(lo, hi) * cat_factor)))
                allocated = max(on_hand, on_hand + rng.randint(gap_lo, gap_hi))
                reorder_point = rng.randint(9, 13) if store.code in {"HYD-01", "MAA-01"} else rng.randint(8, 15)
                if store.code == "BLR-01":
                    on_hand = max(on_hand, reorder_point + 8)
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
    if sales_count == 0 and stores and products:
        now = datetime.now(timezone.utc)
        total_records = 96
        store_weights = [_STORE_SALE_WEIGHTS.get(s.code, 0.12) for s in stores]

        for _ in range(total_records):
            # Cluster more volume on recent days and weekends for a dynamic sparkline.
            days_ago = rng.choices(
                population=list(range(28)),
                weights=[
                    4 if d < 5 or d % 7 in (1, 2) else 2 if d < 18 else 1
                    for d in range(28)
                ],
                k=1,
            )[0]
            sold_at = now - timedelta(
                days=days_ago,
                hours=rng.randint(1, 12),
                minutes=rng.randint(0, 59),
            )
            store = rng.choices(stores, weights=store_weights, k=1)[0]
            boosts = _STORE_CATEGORY_BOOST.get(store.code, {})
            prod_weights = [boosts.get(p.category, 1.0) for p in products]
            product = rng.choices(products, weights=prod_weights, k=1)[0]
            qty_lo, qty_hi = _STORE_QTY_RANGE.get(store.code, (1, 3))
            quantity = rng.randint(qty_lo, qty_hi)
            # High-ticket bridal lehengas sell fewer units per ticket.
            if product.category == "Lehenga":
                quantity = max(1, min(quantity, 3))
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
