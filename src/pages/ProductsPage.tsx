import { useCallback, useEffect, useMemo, useState } from 'react';
import { Package, Search, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { ProductRecord } from '../types';
import { getCategoryBadgeClass, getProductImage } from '../utils/media';

const INR_FORMAT = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

function ProductThumb({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`${className} flex items-center justify-center bg-gradient-to-br from-indigo-500/30 via-slate-800 to-slate-900 text-indigo-300 border border-slate-700/60`}
        aria-hidden="true"
      >
        <Package className="w-5 h-5 opacity-80" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} object-cover border border-slate-700/60 bg-slate-900`}
    />
  );
}

export function ProductsPage() {
  const { authFetch } = useAuth();
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [activeProduct, setActiveProduct] = useState<ProductRecord | null>(null);

  const loadProducts = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/products');
      if (!res.ok) {
        throw new Error('Could not load product catalog.');
      }
      const data = (await res.json()) as ProductRecord[];
      setProducts(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch products.');
    } finally {
      setIsLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    if (!activeProduct) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActiveProduct(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeProduct]);

  const categories = useMemo(() => {
    const unique = new Set<string>();
    for (const product of products) {
      unique.add(product.category);
    }
    return ['All', ...Array.from(unique).sort()];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return products.filter((product) => {
      const matchesCategory =
        selectedCategory === 'All' || product.category === selectedCategory;
      if (!matchesCategory) {
        return false;
      }
      if (!query) {
        return true;
      }
      return (
        product.sku.toLowerCase().includes(query) ||
        product.name.toLowerCase().includes(query) ||
        product.category.toLowerCase().includes(query) ||
        product.collection.toLowerCase().includes(query)
      );
    });
  }, [products, search, selectedCategory]);

  const maxStoreQty = useMemo(() => {
    if (!activeProduct || activeProduct.store_stock.length === 0) {
      return 1;
    }
    return Math.max(
      1,
      ...activeProduct.store_stock.map((item) => Math.max(item.on_hand_qty, item.allocated_qty)),
    );
  }, [activeProduct]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-100">
            Products
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Search SKUs, filter by category, and select any row to inspect store-level inventory.
          </p>
        </div>
        {!isLoading && (
          <span className="inline-flex items-center self-start sm:self-auto px-3 py-1 rounded-full text-xs font-medium bg-slate-800/80 border border-slate-700/60 text-slate-300 tabular-nums">
            {filteredProducts.length} of {products.length} SKUs
          </span>
        )}
      </div>

      {/* Search + Category Filter Chips */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="relative w-full lg:max-w-sm">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search SKU, product, or collection..."
            aria-label="Search products"
            className="w-full h-11 pl-10 pr-4 text-sm bg-slate-800/80 border border-slate-700/60 rounded-2xl text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 transition-all"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
          {categories.map((category) => {
            const active = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-full border transition-all whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-indigo-500 border-indigo-400 text-white shadow-lg shadow-indigo-500/20'
                    : 'bg-slate-800/80 border-slate-700/60 text-slate-300 hover:bg-slate-700/80 hover:text-slate-100'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="text-sm text-rose-200 bg-rose-500/10 border border-rose-500/30 rounded-2xl px-4 py-3"
        >
          {error}
        </div>
      )}

      {/* Products Table */}
      <section className="bg-slate-800/80 backdrop-blur-sm border border-slate-700/60 rounded-2xl overflow-hidden shadow-xl shadow-slate-950/30">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-700/60 bg-slate-900/40 text-left text-xs font-medium text-slate-400">
                <th className="py-3.5 px-6">Item & SKU</th>
                <th className="py-3.5 px-4">Product</th>
                <th className="py-3.5 px-4">Category</th>
                <th className="py-3.5 px-4 text-right">Unit Price</th>
                <th className="py-3.5 px-4 text-right">On Hand</th>
                <th className="py-3.5 px-6 text-right">Allocated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/50">
              {isLoading &&
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx}>
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-3.5">
                        <div className="w-11 h-11 rounded-xl bg-slate-700/60 animate-pulse shrink-0" />
                        <div className="h-6 w-28 rounded-md bg-slate-700/60 animate-pulse" />
                      </div>
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-4 w-48 rounded bg-slate-700/50 animate-pulse" />
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-6 w-20 rounded-full bg-slate-700/40 animate-pulse" />
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-4 w-16 ml-auto rounded bg-slate-700/40 animate-pulse" />
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-4 w-12 ml-auto rounded bg-slate-700/50 animate-pulse" />
                    </td>
                    <td className="py-4 px-6">
                      <div className="h-4 w-12 ml-auto rounded bg-slate-700/50 animate-pulse" />
                    </td>
                  </tr>
                ))}

              {!isLoading &&
                filteredProducts.map((product) => {
                  const isSelected = activeProduct?.id === product.id;
                  const imageSrc = getProductImage(product.category, product.sku, product.image_url);
                  return (
                    <tr
                      key={product.id}
                      onClick={() => setActiveProduct(product)}
                      className={`group cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-indigo-500/10'
                          : 'hover:bg-slate-700/35'
                      }`}
                    >
                      <td className="py-3.5 px-6 whitespace-nowrap">
                        <div className="flex items-center gap-3.5">
                          <div className="overflow-hidden rounded-xl shrink-0 shadow-md shadow-slate-950/30">
                            <ProductThumb
                              src={imageSrc}
                              alt={product.name}
                              className="w-11 h-11 rounded-xl transition-transform duration-300 group-hover:scale-105"
                            />
                          </div>
                          <span className="inline-block font-mono text-xs font-medium px-2.5 py-1 rounded-lg bg-slate-900/90 text-indigo-300 border border-slate-700/70">
                            {product.sku}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-slate-100 group-hover:text-white transition-colors">
                          {product.name}
                        </p>
                        <p className="text-xs text-slate-400 mt-0.5">{product.collection}</p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${getCategoryBadgeClass(
                            product.category,
                          )}`}
                        >
                          {product.category}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <p className="font-mono tabular-nums text-slate-200">
                          {INR_FORMAT.format(product.unit_price)}
                        </p>
                        {typeof product.unit_cost === 'number' && product.unit_cost > 0 && (
                          <p className="font-mono tabular-nums text-[11px] text-slate-400">
                            Cost {INR_FORMAT.format(product.unit_cost)}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-100">
                        {product.total_on_hand.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-6 text-right font-mono tabular-nums text-indigo-300">
                        {product.total_allocated.toLocaleString()}
                      </td>
                    </tr>
                  );
                })}

              {!isLoading && filteredProducts.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-14 px-6 text-center text-sm text-slate-400">
                    No products match your search or category filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Right-Side Product Detail Drawer */}
      {activeProduct && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-drawer-title"
        >
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs"
            onClick={() => setActiveProduct(null)}
            aria-hidden="true"
          />

          <aside className="relative z-10 w-full max-w-md bg-slate-900/95 backdrop-blur-xl border-l border-slate-700/60 h-full flex flex-col shadow-2xl shadow-slate-950/80">
            <div className="relative h-44 w-full shrink-0 overflow-hidden bg-slate-950">
              <ProductThumb
                src={getProductImage(
                  activeProduct.category,
                  activeProduct.sku,
                  activeProduct.image_url,
                )}
                alt={activeProduct.name}
                className="w-full h-full border-0"
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-slate-900 via-slate-900/45 to-slate-950/20"
                aria-hidden="true"
              />
              <button
                type="button"
                onClick={() => setActiveProduct(null)}
                aria-label="Close detail drawer"
                className="absolute top-4 right-4 p-2 text-slate-200 bg-slate-950/60 backdrop-blur-md border border-white/10 hover:bg-slate-800 rounded-xl transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="absolute bottom-4 left-6 right-6 flex items-end justify-between gap-3">
                <span className="inline-block font-mono text-xs font-medium px-2.5 py-1 rounded-lg bg-slate-950/80 backdrop-blur-md text-indigo-300 border border-white/15">
                  {activeProduct.sku}
                </span>
                <span
                  className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border backdrop-blur-md ${getCategoryBadgeClass(
                    activeProduct.category,
                  )}`}
                >
                  {activeProduct.category}
                </span>
              </div>
            </div>

            <div className="px-6 py-5 border-b border-slate-700/60">
              <h2
                id="product-drawer-title"
                className="text-xl font-semibold text-slate-100 leading-snug"
              >
                {activeProduct.name}
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                {activeProduct.collection} ·{' '}
                <span className="font-mono text-slate-200">
                  {INR_FORMAT.format(activeProduct.unit_price)}
                </span>
                {typeof activeProduct.unit_cost === 'number' && activeProduct.unit_cost > 0 && (
                  <>
                    {' '}· Cost{' '}
                    <span className="font-mono text-slate-300">
                      {INR_FORMAT.format(activeProduct.unit_cost)}
                    </span>
                  </>
                )}
              </p>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-slate-800/80 border border-slate-700/60 rounded-2xl p-4">
                  <p className="text-xs text-slate-400">Total On Hand</p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-100">
                    {activeProduct.total_on_hand.toLocaleString()}
                  </p>
                </div>
                <div className="bg-indigo-500/10 border border-indigo-500/25 rounded-2xl p-4">
                  <p className="text-xs text-indigo-200/80">Total Allocated</p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-indigo-300">
                    {activeProduct.total_allocated.toLocaleString()}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-100 mb-3">
                  Stock per Store
                </h3>

                <ul className="space-y-3">
                  {activeProduct.store_stock.map((item) => {
                    const widthPct = Math.round((item.on_hand_qty / maxStoreQty) * 100);
                    const lowStock = item.on_hand_qty <= item.reorder_point;
                    return (
                      <li
                        key={item.store_id}
                        className="bg-slate-800/70 border border-slate-700/60 rounded-2xl p-4 hover:border-slate-600/80 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-medium text-slate-100">
                              {item.store_name}
                            </p>
                            <p className="text-xs text-slate-400 mt-0.5">
                              {item.store_city} · {item.store_code}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-mono text-base font-semibold tabular-nums text-slate-100">
                              {item.on_hand_qty}
                              <span className="text-xs font-normal text-slate-400">
                                {' '}/ {item.allocated_qty}
                              </span>
                            </p>
                            <span
                              className={`inline-flex items-center mt-1 px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                                lowStock
                                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                  : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              }`}
                            >
                              {lowStock ? 'Below reorder' : 'Nominal'}
                            </span>
                          </div>
                        </div>
                        <div className="mt-3 h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              lowStock ? 'bg-amber-500' : 'bg-indigo-500'
                            }`}
                            style={{ width: `${Math.max(4, widthPct)}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
