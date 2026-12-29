export interface AuthUser {
  id: number | string;
  username: string;
  email: string;
  is_active: boolean;
  is_verified: boolean;
  roles: string[];
}

export interface TokenResponse {
  access_token: string;
  refresh_token?: string | null;
  token_type: string;
}

export type StoreStatus = 'healthy' | 'warning' | 'critical';

export interface StoreSummary {
  id: number;
  code: string;
  name: string;
  city: string;
  region: string;
  capacity_units: number;
  stock_count: number;
  allocated_count: number;
  sku_count: number;
  low_stock_skus: number;
  utilization_pct: number;
  status: StoreStatus;
}

export interface ProductStoreStock {
  allocation_id: number;
  store_id: number;
  store_code: string;
  store_name: string;
  store_city: string;
  on_hand_qty: number;
  allocated_qty: number;
  reorder_point: number;
}

export interface ProductRecord {
  id: number;
  sku: string;
  name: string;
  category: string;
  collection: string;
  unit_price: number;
  unit_cost?: number;
  image_url?: string;
  total_on_hand: number;
  total_allocated: number;
  store_stock: ProductStoreStock[];
}

export interface AllocationRecord {
  id: number;
  store_id: number;
  store_code: string;
  store_city: string;
  store_name: string;
  product_id: number;
  sku: string;
  product_name: string;
  category: string;
  unit_price: number;
  unit_cost?: number;
  image_url?: string;
  allocated_qty: number;
  on_hand_qty: number;
  reorder_point: number;
  updated_at: string | null;
  updated_by: string | null;
}

export interface ActivityEntry {
  id: number;
  event_type: string;
  title: string;
  detail: string;
  actor: string;
  created_at: string;
}

export interface DashboardResponse {
  stats: {
    total_skus: number;
    stores_active: number;
    units_in_stock: number;
    pending_allocations: number;
  };
  stock_by_store: Array<{
    store_id: number;
    code: string;
    name: string;
    city: string;
    on_hand: number;
    allocated: number;
    capacity_units: number;
    status: StoreStatus;
  }>;
  recent_activity: ActivityEntry[];
  sales_trend?: Array<{
    date: string;
    units: number;
    revenue: number;
  }>;
}

export interface AllocationPlanItem {
  allocation_id: number;
  store_id: number;
  store_code: string;
  store_city: string;
  store_name: string;
  product_id: number;
  sku: string;
  current_stock: number;
  allocated_qty: number;
  reorder_point: number;
  sales_28d: number;
  suggested_qty: number;
  reason: string;
  updated_at: string | null;
}

export interface AllocationPlan {
  product: {
    id: number;
    sku: string;
    name: string;
    category: string;
    collection: string;
    unit_price: number;
    unit_cost?: number;
    image_url?: string;
  };
  items: AllocationPlanItem[];
  reason?: string | null;
  total_sales?: number;
  total_available_stock?: number;
  total_suggested: number;
  generated_at: string;
  updated_records?: AllocationRecord[];
  actor?: string;
  ran_at?: string;
}

export interface HealthResponse {
  status: string;
  service: string;
  database: string;
  counts: {
    users: number;
    stores: number;
    products: number;
    allocations: number;
    sales: number;
    activities?: number;
  };
  wse: {
    running: boolean;
    topic: string;
    allocation_subscribers: number;
    connections: number;
    recovery_enabled: boolean;
    uptime_secs: number;
  };
}
