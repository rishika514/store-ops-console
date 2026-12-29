import type {
  ActivityEntry,
  AllocationPlan,
  AllocationPlanItem,
  AllocationRecord,
  DashboardResponse,
  ProductRecord,
  StoreStatus,
  StoreSummary,
} from '../types';

export interface MockStoreEntity {
  id: number;
  code: string;
  name: string;
  city: string;
  region: string;
  capacity_units: number;
}

export interface MockProductEntity {
  id: number;
  sku: string;
  name: string;
  category: string;
  collection: string;
  unit_price: number;
  unit_cost: number;
  image_url: string;
}

export interface MockAllocationEntity {
  id: number;
  store_id: number;
  product_id: number;
  allocated_qty: number;
  on_hand_qty: number;
  reorder_point: number;
  updated_at: string;
  updated_by: string;
}

export interface MockSaleEntity {
  id: number;
  store_id: number;
  product_id: number;
  quantity: number;
  revenue: number;
  sold_at: string;
}

interface MockDatabase {
  stores: MockStoreEntity[];
  products: MockProductEntity[];
  allocations: MockAllocationEntity[];
  sales: MockSaleEntity[];
  activities: ActivityEntry[];
}

type PlanListener = (plan: AllocationPlan) => void;
const planListeners = new Set<PlanListener>();

export function subscribeAllocationPlan(listener: PlanListener): () => void {
  planListeners.add(listener);
  return () => {
    planListeners.delete(listener);
  };
}

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function randInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

function pickWeighted<T>(rng: () => number, items: T[], weights: number[]): T {
  const total = weights.reduce((sum, w) => sum + w, 0);
  let threshold = rng() * total;
  for (let i = 0; i < items.length; i += 1) {
    threshold -= weights[i];
    if (threshold <= 0) {
      return items[i];
    }
  }
  return items[items.length - 1];
}

function deriveStoreStatus(onHand: number, lowStockSkus: number, totalSkus: number): StoreStatus {
  if (onHand === 0 || (totalSkus > 0 && lowStockSkus >= Math.max(3, Math.floor(totalSkus / 2)))) {
    return 'critical';
  }
  if (lowStockSkus >= 1) {
    return 'warning';
  }
  return 'healthy';
}

const STORAGE_KEY = 'koskii_store_ops_demo_db_v1';

const SEED_STORES: MockStoreEntity[] = [
  { id: 1, code: 'BLR-01', name: 'Bengaluru Flagship', city: 'Bengaluru', region: 'South', capacity_units: 620 },
  { id: 2, code: 'BOM-01', name: 'Mumbai Kala Ghoda', city: 'Mumbai', region: 'West', capacity_units: 520 },
  { id: 3, code: 'DEL-01', name: 'Delhi Mehrauli', city: 'Delhi', region: 'North', capacity_units: 440 },
  { id: 4, code: 'HYD-01', name: 'Hyderabad Jubilee Hills', city: 'Hyderabad', region: 'South', capacity_units: 340 },
];

const SEED_PRODUCTS: MockProductEntity[] = [
  {
    id: 1,
    sku: 'KOS-SAR-001',
    name: 'Kanjeevaram Silk Saree',
    category: 'Saree',
    collection: 'Heritage Edit',
    unit_price: 18500,
    unit_cost: 9800,
    image_url: '/src/assets/images/product_silk_saree_1798566639905.jpg',
  },
  {
    id: 2,
    sku: 'KOS-KUR-002',
    name: 'Chanderi Kurta Set',
    category: 'Kurta',
    collection: 'Monsoon Capsule',
    unit_price: 6800,
    unit_cost: 3100,
    image_url: '/src/assets/images/product_kurta_tailoring_1798566640631.jpg',
  },
  {
    id: 3,
    sku: 'KOS-LEH-003',
    name: 'Banarasi Bridal Lehenga',
    category: 'Lehenga',
    collection: 'Atelier Festive',
    unit_price: 42000,
    unit_cost: 21500,
    image_url: '/src/assets/images/product_bridal_lehenga_1798566641932.jpg',
  },
  {
    id: 4,
    sku: 'KOS-ANA-004',
    name: 'Ivory Mirrorwork Anarkali',
    category: 'Anarkali',
    collection: 'Royal Soiree',
    unit_price: 15600,
    unit_cost: 7400,
    image_url: '/src/assets/images/product_anarkali_suit_1798567055690.jpg',
  },
  {
    id: 5,
    sku: 'KOS-GWN-005',
    name: 'Midnight Sequined Gown',
    category: 'Gown',
    collection: 'Evening Couture',
    unit_price: 19400,
    unit_cost: 8900,
    image_url: '/src/assets/images/product_evening_gown_1798567056915.jpg',
  },
  {
    id: 6,
    sku: 'KOS-SAR-006',
    name: 'Organza Floral Saree',
    category: 'Saree',
    collection: 'Spring Loom',
    unit_price: 11900,
    unit_cost: 5600,
    image_url: '/src/assets/images/product_silk_saree_1798566639905.jpg',
  },
  {
    id: 7,
    sku: 'KOS-LEH-007',
    name: 'Velvet Zardozi Lehenga',
    category: 'Lehenga',
    collection: 'Atelier Festive',
    unit_price: 48500,
    unit_cost: 24800,
    image_url: '/src/assets/images/product_bridal_lehenga_1798566641932.jpg',
  },
  {
    id: 8,
    sku: 'KOS-GWN-008',
    name: 'Champagne Draped Gown',
    category: 'Gown',
    collection: 'Evening Couture',
    unit_price: 22800,
    unit_cost: 10400,
    image_url: '/src/assets/images/product_evening_gown_1798567056915.jpg',
  },
];

function buildInitialDb(): MockDatabase {
  const rng = createRng(20261231);
  const nowMs = Date.now();

  const stockProfiles: Record<string, [number, number, number, number]> = {
    'BLR-01': [38, 62, 6, 18],
    'BOM-01': [25, 46, 5, 16],
    'DEL-01': [14, 28, 4, 14],
    'HYD-01': [5, 14, 5, 12],
  };

  const categoryFactor: Record<string, number> = {
    Saree: 1.15,
    Kurta: 1.25,
    Anarkali: 0.95,
    Gown: 0.85,
    Lehenga: 0.72,
  };

  const allocations: MockAllocationEntity[] = [];
  let allocId = 1;
  for (const store of SEED_STORES) {
    const [lo, hi, gapLo, gapHi] = stockProfiles[store.code] ?? [10, 22, 3, 10];
    for (const product of SEED_PRODUCTS) {
      const factor = categoryFactor[product.category] ?? 1;
      let onHand = Math.max(2, Math.round(randInt(rng, lo, hi) * factor));
      const reorderPoint =
        store.code === 'HYD-01' ? randInt(rng, 10, 14) : randInt(rng, 8, 15);
      if (store.code === 'BLR-01') {
        onHand = Math.max(onHand, reorderPoint + 8);
      }
      const allocated = Math.max(onHand, onHand + randInt(rng, gapLo, gapHi));
      allocations.push({
        id: allocId++,
        store_id: store.id,
        product_id: product.id,
        allocated_qty: allocated,
        on_hand_qty: onHand,
        reorder_point: reorderPoint,
        updated_at: new Date(nowMs - randInt(rng, 2, 48) * 3_600_000).toISOString(),
        updated_by: 'seed',
      });
    }
  }

  // Generate 80 sales unevenly weighted across the 4 stores over the last 28 days.
  const storeSaleWeights: Record<string, number> = {
    'BLR-01': 0.39,
    'BOM-01': 0.28,
    'DEL-01': 0.21,
    'HYD-01': 0.12,
  };

  const categoryBoost: Record<string, Record<string, number>> = {
    'BLR-01': { Saree: 2.5, Kurta: 1.6, Lehenga: 1.2, Anarkali: 1.3, Gown: 1.0 },
    'BOM-01': { Saree: 1.0, Kurta: 1.3, Lehenga: 1.8, Anarkali: 1.4, Gown: 2.6 },
    'DEL-01': { Saree: 0.7, Kurta: 1.1, Lehenga: 2.7, Anarkali: 2.0, Gown: 1.1 },
    'HYD-01': { Saree: 1.5, Kurta: 1.8, Lehenga: 0.8, Anarkali: 2.1, Gown: 0.7 },
  };

  const qtyRange: Record<string, [number, number]> = {
    'BLR-01': [2, 6],
    'BOM-01': [2, 5],
    'DEL-01': [1, 4],
    'HYD-01': [1, 2],
  };

  const dayPopulation = Array.from({ length: 28 }, (_, i) => i);
  const dayWeights = dayPopulation.map((d) =>
    d < 5 || d % 7 === 1 || d % 7 === 2 ? 4 : d < 18 ? 2 : 1,
  );
  const storeWeights = SEED_STORES.map((s) => storeSaleWeights[s.code] ?? 0.25);

  const sales: MockSaleEntity[] = [];
  for (let i = 0; i < 80; i += 1) {
    const daysAgo = pickWeighted(rng, dayPopulation, dayWeights);
    const soldAt = new Date(
      nowMs - daysAgo * 86_400_000 - randInt(rng, 1, 12) * 3_600_000 - randInt(rng, 0, 59) * 60_000,
    );
    const store = pickWeighted(rng, SEED_STORES, storeWeights);
    const boosts = categoryBoost[store.code] ?? {};
    const productWeights = SEED_PRODUCTS.map((p) => boosts[p.category] ?? 1);
    const product = pickWeighted(rng, SEED_PRODUCTS, productWeights);
    const [qLo, qHi] = qtyRange[store.code] ?? [1, 3];
    let quantity = randInt(rng, qLo, qHi);
    if (product.category === 'Lehenga') {
      quantity = Math.max(1, Math.min(quantity, 3));
    }
    sales.push({
      id: i + 1,
      store_id: store.id,
      product_id: product.id,
      quantity,
      revenue: Math.round(quantity * product.unit_price),
      sold_at: soldAt.toISOString(),
    });
  }

  const activities: ActivityEntry[] = [
    {
      id: 1,
      event_type: 'allocation',
      title: 'Replenishment approved for KOS-SAR-001',
      detail: '18 units queued for Bengaluru Flagship ahead of weekend bridal appointments.',
      actor: 'Ananya R.',
      created_at: new Date(nowMs - 14 * 60_000).toISOString(),
    },
    {
      id: 2,
      event_type: 'sales',
      title: 'Peak gown sell-through in Mumbai Kala Ghoda',
      detail: 'Midnight Sequined Gown (KOS-GWN-005) hit 91% of weekly cocktail edit target.',
      actor: 'POS Sync',
      created_at: new Date(nowMs - 52 * 60_000).toISOString(),
    },
    {
      id: 3,
      event_type: 'alert',
      title: 'Critical stock on KOS-LEH-003 in Hyderabad',
      detail: 'Hyderabad Jubilee Hills dropped below reorder point on Bridal Lehenga inventory.',
      actor: 'Inventory Monitor',
      created_at: new Date(nowMs - 135 * 60_000).toISOString(),
    },
    {
      id: 4,
      event_type: 'transfer',
      title: 'Inter-store transfer dispatched',
      detail: '8 units of Ivory Mirrorwork Anarkali moved from Delhi Mehrauli to Hyderabad.',
      actor: 'Vikram S.',
      created_at: new Date(nowMs - 290 * 60_000).toISOString(),
    },
    {
      id: 5,
      event_type: 'allocation',
      title: 'Festive lehenga allocation calibrated',
      detail: 'Rebalanced Velvet Zardozi Lehenga (KOS-LEH-007) toward top-selling metro stores.',
      actor: 'Priya M.',
      created_at: new Date(nowMs - 540 * 60_000).toISOString(),
    },
    {
      id: 6,
      event_type: 'store',
      title: 'Weekly cycle count completed',
      detail: 'Delhi Mehrauli verified all 8 Atelier SKUs with zero discrepancy.',
      actor: 'Store Ops',
      created_at: new Date(nowMs - 1380 * 60_000).toISOString(),
    },
  ];

  return {
    stores: SEED_STORES,
    products: SEED_PRODUCTS,
    allocations,
    sales,
    activities,
  };
}

let cachedDb: MockDatabase | null = null;

function getDb(): MockDatabase {
  if (cachedDb) {
    return cachedDb;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as MockDatabase;
      if (
        Array.isArray(parsed?.stores) &&
        Array.isArray(parsed?.products) &&
        Array.isArray(parsed?.allocations) &&
        Array.isArray(parsed?.sales) &&
        Array.isArray(parsed?.activities)
      ) {
        cachedDb = parsed;
        return cachedDb;
      }
    }
  } catch {
    // Fall back to freshly seeded in-memory store.
  }
  cachedDb = buildInitialDb();
  persistDb(cachedDb);
  return cachedDb;
}

function persistDb(db: MockDatabase): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage quota errors in restricted browsers.
  }
}

function toAllocationRecord(db: MockDatabase, row: MockAllocationEntity): AllocationRecord {
  const store = db.stores.find((s) => s.id === row.store_id)!;
  const product = db.products.find((p) => p.id === row.product_id)!;
  return {
    id: row.id,
    store_id: row.store_id,
    store_code: store.code,
    store_city: store.city,
    store_name: store.name,
    product_id: row.product_id,
    sku: product.sku,
    product_name: product.name,
    category: product.category,
    unit_price: product.unit_price,
    unit_cost: product.unit_cost,
    image_url: product.image_url,
    allocated_qty: row.allocated_qty,
    on_hand_qty: row.on_hand_qty,
    reorder_point: row.reorder_point,
    updated_at: row.updated_at,
    updated_by: row.updated_by,
  };
}

export function getDashboardData(): DashboardResponse {
  const db = getDb();
  let unitsInStock = 0;
  let pendingAllocations = 0;

  const stockByStore = db.stores.map((store) => {
    const storeAllocs = db.allocations.filter((a) => a.store_id === store.id);
    const onHand = storeAllocs.reduce((sum, a) => sum + a.on_hand_qty, 0);
    const allocated = storeAllocs.reduce((sum, a) => sum + a.allocated_qty, 0);
    const lowSkus = storeAllocs.filter((a) => a.on_hand_qty <= a.reorder_point).length;
    unitsInStock += onHand;
    pendingAllocations += storeAllocs.filter((a) => a.allocated_qty > a.on_hand_qty).length;
    return {
      store_id: store.id,
      code: store.code,
      name: store.name,
      city: store.city,
      on_hand: onHand,
      allocated,
      capacity_units: store.capacity_units,
      status: deriveStoreStatus(onHand, lowSkus, storeAllocs.length),
    };
  });

  // Build 28-day sales velocity buckets.
  const today = new Date();
  const buckets = new Map<string, { date: string; units: number; revenue: number }>();
  for (let offset = 27; offset >= 0; offset -= 1) {
    const day = new Date(today.getTime() - offset * 86_400_000);
    const key = day.toISOString().slice(0, 10);
    buckets.set(key, {
      date: day.toLocaleDateString('en-US', { month: 'short', day: '2-digit' }),
      units: 0,
      revenue: 0,
    });
  }
  for (const sale of db.sales) {
    const key = sale.sold_at.slice(0, 10);
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.units += sale.quantity;
      bucket.revenue = Math.round((bucket.revenue + sale.revenue) * 100) / 100;
    }
  }

  return {
    stats: {
      total_skus: db.products.length,
      stores_active: db.stores.length,
      units_in_stock: unitsInStock,
      pending_allocations: pendingAllocations,
    },
    stock_by_store: stockByStore,
    sales_trend: Array.from(buckets.values()),
    recent_activity: [...db.activities]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 6),
  };
}

export function getStores(): StoreSummary[] {
  const db = getDb();
  return db.stores.map((store) => {
    const storeAllocs = db.allocations.filter((a) => a.store_id === store.id);
    const onHand = storeAllocs.reduce((sum, a) => sum + a.on_hand_qty, 0);
    const allocated = storeAllocs.reduce((sum, a) => sum + a.allocated_qty, 0);
    const lowSkus = storeAllocs.filter((a) => a.on_hand_qty <= a.reorder_point).length;
    const utilization = store.capacity_units ? Math.round((onHand / store.capacity_units) * 100) : 0;
    return {
      id: store.id,
      code: store.code,
      name: store.name,
      city: store.city,
      region: store.region,
      capacity_units: store.capacity_units,
      stock_count: onHand,
      allocated_count: allocated,
      sku_count: storeAllocs.length,
      low_stock_skus: lowSkus,
      utilization_pct: Math.min(100, utilization),
      status: deriveStoreStatus(onHand, lowSkus, storeAllocs.length),
    };
  });
}

export function addStore(name: string, city: string, actor = 'Demo Operator'): StoreSummary {
  const db = getDb();
  const trimmedName = name.trim();
  const trimmedCity = city.trim();

  if (db.stores.some((s) => s.city.toLowerCase() === trimmedCity.toLowerCase())) {
    throw new Error(`A store in ${trimmedCity} already exists.`);
  }

  const prefix = trimmedCity.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 3).padEnd(3, 'X');
  const existingCodes = new Set(db.stores.map((s) => s.code));
  let seq = 1;
  let code = `${prefix}-${String(seq).padStart(2, '0')}`;
  while (existingCodes.has(code)) {
    seq += 1;
    code = `${prefix}-${String(seq).padStart(2, '0')}`;
  }

  const nextStoreId = db.stores.reduce((m, s) => Math.max(m, s.id), 0) + 1;
  const newStore: MockStoreEntity = {
    id: nextStoreId,
    code,
    name: trimmedName,
    city: trimmedCity,
    region: 'Domestic',
    capacity_units: 360,
  };
  db.stores.push(newStore);

  const nowIso = new Date().toISOString();
  let nextAllocId = db.allocations.reduce((m, a) => Math.max(m, a.id), 0) + 1;
  for (const product of db.products) {
    db.allocations.push({
      id: nextAllocId++,
      store_id: newStore.id,
      product_id: product.id,
      allocated_qty: 0,
      on_hand_qty: 0,
      reorder_point: 10,
      updated_at: nowIso,
      updated_by: actor,
    });
  }

  const nextActivityId = db.activities.reduce((m, a) => Math.max(m, a.id), 0) + 1;
  db.activities.unshift({
    id: nextActivityId,
    event_type: 'store',
    title: `Store added: ${trimmedName}`,
    detail: `Opened location ${code} in ${trimmedCity} with ${db.products.length} SKUs initialized.`,
    actor,
    created_at: nowIso,
  });

  persistDb(db);

  return {
    id: newStore.id,
    code: newStore.code,
    name: newStore.name,
    city: newStore.city,
    region: newStore.region,
    capacity_units: newStore.capacity_units,
    stock_count: 0,
    allocated_count: 0,
    sku_count: db.products.length,
    low_stock_skus: db.products.length,
    utilization_pct: 0,
    status: 'critical',
  };
}

export function getProducts(): ProductRecord[] {
  const db = getDb();
  return db.products.map((product) => {
    const storeStock = db.allocations
      .filter((a) => a.product_id === product.id)
      .sort((a, b) => a.store_id - b.store_id)
      .map((a) => {
        const store = db.stores.find((s) => s.id === a.store_id)!;
        return {
          allocation_id: a.id,
          store_id: a.store_id,
          store_code: store.code,
          store_name: store.name,
          store_city: store.city,
          on_hand_qty: a.on_hand_qty,
          allocated_qty: a.allocated_qty,
          reorder_point: a.reorder_point,
        };
      });

    return {
      id: product.id,
      sku: product.sku,
      name: product.name,
      category: product.category,
      collection: product.collection,
      unit_price: product.unit_price,
      unit_cost: product.unit_cost,
      image_url: product.image_url,
      total_on_hand: storeStock.reduce((sum, item) => sum + item.on_hand_qty, 0),
      total_allocated: storeStock.reduce((sum, item) => sum + item.allocated_qty, 0),
      store_stock: storeStock,
    };
  });
}

export function getAllAllocations(): AllocationRecord[] {
  const db = getDb();
  return db.allocations
    .slice()
    .sort((a, b) => a.store_id - b.store_id || a.product_id - b.product_id)
    .map((row) => toAllocationRecord(db, row));
}

export function computeAllocationPlan(productId: number): AllocationPlan {
  const db = getDb();
  const product = db.products.find((p) => p.id === productId);
  if (!product) {
    throw new Error('Product not found');
  }

  const productAllocs = db.allocations
    .filter((a) => a.product_id === productId)
    .sort((a, b) => a.store_id - b.store_id);

  const cutoffMs = Date.now() - 28 * 86_400_000;
  const salesByStore = new Map<number, number>();
  for (const sale of db.sales) {
    if (sale.product_id === productId && new Date(sale.sold_at).getTime() >= cutoffMs) {
      salesByStore.set(sale.store_id, (salesByStore.get(sale.store_id) ?? 0) + sale.quantity);
    }
  }

  const totalSales = Array.from(salesByStore.values()).reduce((sum, qty) => sum + qty, 0);
  const totalAvailableStock = productAllocs.reduce((sum, row) => sum + row.on_hand_qty, 0);
  const generatedAt = new Date().toISOString();

  if (totalSales === 0) {
    return {
      product: {
        id: product.id,
        sku: product.sku,
        name: product.name,
        category: product.category,
        collection: product.collection,
        unit_price: product.unit_price,
        unit_cost: product.unit_cost,
        image_url: product.image_url,
      },
      items: [],
      reason: 'no sales history',
      total_sales: 0,
      total_available_stock: totalAvailableStock,
      total_suggested: 0,
      generated_at: generatedAt,
    };
  }

  const items: AllocationPlanItem[] = productAllocs.map((row) => {
    const store = db.stores.find((s) => s.id === row.store_id)!;
    const sold28d = salesByStore.get(row.store_id) ?? 0;
    const share = sold28d / totalSales;
    const suggested = Math.floor(share * totalAvailableStock);
    const sharePct = Math.round(share * 1000) / 10;

    return {
      allocation_id: row.id,
      store_id: row.store_id,
      store_code: store.code,
      store_city: store.city,
      store_name: store.name,
      product_id: product.id,
      sku: product.sku,
      current_stock: row.on_hand_qty,
      allocated_qty: row.allocated_qty,
      reorder_point: row.reorder_point,
      sales_28d: sold28d,
      suggested_qty: suggested,
      reason: `${sharePct.toFixed(1)}% of 28-day sales (${sold28d}/${totalSales} units) of ${totalAvailableStock} available stock`,
      updated_at: row.updated_at,
    };
  });

  return {
    product: {
      id: product.id,
      sku: product.sku,
      name: product.name,
      category: product.category,
      collection: product.collection,
      unit_price: product.unit_price,
      unit_cost: product.unit_cost,
      image_url: product.image_url,
    },
    items,
    reason: null,
    total_sales: totalSales,
    total_available_stock: totalAvailableStock,
    total_suggested: items.reduce((sum, item) => sum + item.suggested_qty, 0),
    generated_at: generatedAt,
  };
}

export function runClientAllocation(productId: number, actor = 'Demo Operator'): AllocationPlan {
  const db = getDb();
  const plan = computeAllocationPlan(productId);
  const nowIso = new Date().toISOString();

  const updatedRecords: AllocationRecord[] = [];
  if ((plan.total_sales ?? 0) > 0) {
    const byId = new Map(plan.items.map((item) => [item.allocation_id, item]));
    for (const row of db.allocations) {
      if (row.product_id !== productId) {
        continue;
      }
      const suggestion = byId.get(row.id);
      if (!suggestion) {
        continue;
      }
      row.allocated_qty = suggestion.suggested_qty;
      row.updated_at = nowIso;
      row.updated_by = actor;
      suggestion.allocated_qty = row.allocated_qty;
      suggestion.updated_at = nowIso;
      updatedRecords.push(toAllocationRecord(db, row));
    }

    const nextActivityId = db.activities.reduce((m, a) => Math.max(m, a.id), 0) + 1;
    db.activities.unshift({
      id: nextActivityId,
      event_type: 'allocation',
      title: `Allocation run for ${plan.product.sku}`,
      detail: `Allocated ${plan.total_suggested} units across ${plan.items.length} stores based on 28-day sales share.`,
      actor,
      created_at: nowIso,
    });
    persistDb(db);
  }

  const eventPayload: AllocationPlan = {
    ...plan,
    updated_records: updatedRecords,
    actor,
    ran_at: nowIso,
  };

  for (const listener of planListeners) {
    listener(eventPayload);
  }

  return eventPayload;
}
