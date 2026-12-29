import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { ProductRecord } from '../types';

const INR_FORMAT = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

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
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-100">
          Products
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Search SKUs, filter by category, and click any row to inspect store-level stock.
        </p>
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
            className="w-full h-10 pl-10 pr-4 text-sm bg-slate-800 border border-slate-700 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 transition-colors"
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
                className={`px-3.5 py-1.5 text-xs font-medium rounded-full border transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-indigo-500 border-indigo-500 text-white'
                    : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700 hover:text-slate-100'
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
          className="text-sm text-red-300 bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-3"
        >
          {error}
        </div>
      )}

      {/* Products Table */}
      <section className="bg-slate-800 border border-slate-700/70 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-700 bg-slate-800/80 text-left text-xs font-medium text-slate-400">
                <th className="py-3.5 px-6">SKU</th>
                <th className="py-3.5 px-4">Product</th>
                <th className="py-3.5 px-4">Category</th>
                <th className="py-3.5 px-4 text-right">Unit Price</th>
                <th className="py-3.5 px-4 text-right">On Hand</th>
                <th className="py-3.5 px-6 text-right">Allocated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/60">
              {isLoading &&
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx}>
                    <td className="py-4 px-6">
                      <div className="h-6 w-28 rounded-md bg-slate-700/60 animate-pulse" />
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-4 w-48 rounded bg-slate-700/50 animate-pulse" />
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-4 w-20 rounded bg-slate-700/40 animate-pulse" />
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
                  return (
                    <tr
                      key={product.id}
                      onClick={() => setActiveProduct(product)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-indigo-500/10' : 'hover:bg-slate-700/40'
                      }`}
                    >
                      <td className="py-3.5 px-6 whitespace-nowrap">
                        <span className="inline-block font-mono text-xs font-medium px-2.5 py-1 rounded-md bg-slate-900 text-indigo-300 border border-slate-700">
                          {product.sku}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-slate-100">{product.name}</p>
                        <p className="text-xs text-slate-400">{product.collection}</p>
                      </td>
                      <td className="py-3.5 px-4 text-slate-300 whitespace-nowrap">
                        {product.category}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-200 whitespace-nowrap">
                        {INR_FORMAT.format(product.unit_price)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-slate-100">
                        {product.total_on_hand.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-6 text-right font-mono tabular-nums text-slate-300">
                        {product.total_allocated.toLocaleString()}
                      </td>
                    </tr>
                  );
                })}

              {!isLoading && filteredProducts.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-12 px-6 text-center text-sm text-slate-400">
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
            className="fixed inset-0 bg-slate-950/70"
            onClick={() => setActiveProduct(null)}
            aria-hidden="true"
          />

          <aside className="relative z-10 w-full max-w-md bg-slate-800 border-l border-slate-700 h-full flex flex-col shadow-2xl">
            <div className="px-6 py-5 border-b border-slate-700 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <span className="inline-block font-mono text-xs font-medium px-2.5 py-1 rounded-md bg-slate-900 text-indigo-300 border border-slate-700">
                  {activeProduct.sku}
                </span>
                <h2
                  id="product-drawer-title"
                  className="mt-3 text-lg font-semibold text-slate-100 leading-snug"
                >
                  {activeProduct.name}
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  {activeProduct.category} · {activeProduct.collection} · {INR_FORMAT.format(activeProduct.unit_price)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setActiveProduct(null)}
                aria-label="Close detail drawer"
                className="p-2 text-slate-400 hover:text-slate-100 rounded-lg hover:bg-slate-700/70 transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-slate-900/70 border border-slate-700/70 rounded-lg p-4">
                  <p className="text-xs text-slate-400">Total On Hand</p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-100">
                    {activeProduct.total_on_hand.toLocaleString()}
                  </p>
                </div>
                <div className="bg-slate-900/70 border border-slate-700/70 rounded-lg p-4">
                  <p className="text-xs text-slate-400">Total Allocated</p>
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
                        className="bg-slate-900/60 border border-slate-700/60 rounded-lg p-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-medium text-slate-100">
                              {item.store_name}
                            </p>
                            <p className="text-xs text-slate-400">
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
                            <p className="text-xs text-slate-400">
                              {lowStock ? 'Below reorder' : 'Nominal'}
                            </p>
                          </div>
                        </div>
                        <div className="mt-3 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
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
