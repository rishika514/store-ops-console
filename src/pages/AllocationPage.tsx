import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, Package, Play, Radio } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ConnectionState } from 'wse-client';
import { useAuth } from '../context/AuthContext';
import { useAllocationSocket } from '../hooks/useAllocationSocket';
import type { AllocationPlan, ProductRecord } from '../types';
import { getCategoryBadgeClass, getProductImage } from '../utils/media';

function getConnectionMeta(state: ConnectionState): {
  label: string;
  pillClass: string;
  dotClass: string;
} {
  switch (state) {
    case ConnectionState.CONNECTED:
      return {
        label: 'Live socket connected',
        pillClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
        dotClass: 'bg-emerald-400',
      };
    case ConnectionState.CONNECTING:
      return {
        label: 'Connecting socket',
        pillClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
        dotClass: 'bg-amber-400',
      };
    case ConnectionState.RECONNECTING:
      return {
        label: 'Reconnecting socket',
        pillClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
        dotClass: 'bg-amber-400',
      };
    case ConnectionState.DEGRADED:
      return {
        label: 'Degraded connection',
        pillClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
        dotClass: 'bg-amber-400',
      };
    case ConnectionState.ERROR:
      return {
        label: 'Socket error',
        pillClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
        dotClass: 'bg-rose-400',
      };
    default:
      return {
        label: 'Socket disconnected',
        pillClass: 'bg-slate-700/50 text-slate-300 border-slate-600/60',
        dotClass: 'bg-slate-400',
      };
  }
}

function SelectedProductThumb({
  src,
  alt,
}: {
  src: string;
  alt: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed) {
    return (
      <div
        className="w-12 h-12 rounded-xl flex items-center justify-center bg-gradient-to-br from-indigo-500/30 via-slate-800 to-slate-900 border border-slate-700/60 text-indigo-300 shrink-0"
        aria-hidden="true"
      >
        <Package className="w-5 h-5" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-12 h-12 rounded-xl object-cover border border-slate-700/60 bg-slate-900 shrink-0 shadow-md shadow-slate-950/30"
    />
  );
}

export function AllocationPage() {
  const { authFetch } = useAuth();
  const { connectionHealth, latestPlanEvent, lastEventAt } = useAllocationSocket();

  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [plan, setPlan] = useState<AllocationPlan | null>(null);
  const [isLoadingProducts, setIsLoadingProducts] = useState(true);
  const [isLoadingPlan, setIsLoadingPlan] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [liveNotice, setLiveNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setIsLoadingProducts(true);
    authFetch('/api/products')
      .then((res) => {
        if (!res.ok) {
          throw new Error('Could not load products.');
        }
        return res.json() as Promise<ProductRecord[]>;
      })
      .then((data) => {
        if (!active) {
          return;
        }
        setProducts(data);
        if (data.length > 0) {
          setSelectedProductId((prev) => prev ?? data[0].id);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to fetch products.');
        }
      })
      .finally(() => {
        if (active) {
          setIsLoadingProducts(false);
        }
      });
    return () => {
      active = false;
    };
  }, [authFetch]);

  const loadPlan = useCallback(
    async (productId: number) => {
      setIsLoadingPlan(true);
      setError(null);
      try {
        const res = await authFetch(`/api/allocation/plan?product_id=${productId}`);
        if (!res.ok) {
          throw new Error('Could not load allocation plan.');
        }
        const data = (await res.json()) as AllocationPlan;
        setPlan(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to fetch allocation plan.');
      } finally {
        setIsLoadingPlan(false);
      }
    },
    [authFetch],
  );

  useEffect(() => {
    if (selectedProductId !== null) {
      setLiveNotice(null);
      void loadPlan(selectedProductId);
    }
  }, [selectedProductId, loadPlan]);

  // Apply real-time WSE allocation updates arriving on topic "allocation".
  useEffect(() => {
    if (!latestPlanEvent || selectedProductId === null) {
      return;
    }
    if (latestPlanEvent.product.id === selectedProductId) {
      setPlan(latestPlanEvent);
      const timestamp = new Date(
        latestPlanEvent.ran_at ?? latestPlanEvent.generated_at,
      ).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setLiveNotice(
        `Live allocation update received for ${latestPlanEvent.product.sku} at ${timestamp}.`,
      );
    }
  }, [latestPlanEvent, selectedProductId]);

  async function handleRunAllocation() {
    if (selectedProductId === null) {
      return;
    }
    setIsRunning(true);
    setError(null);
    setLiveNotice(null);
    try {
      const res = await authFetch('/api/allocation/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product_id: selectedProductId }),
      });
      if (!res.ok) {
        throw new Error('Allocation run failed.');
      }
      const updated = (await res.json()) as AllocationPlan;
      setPlan(updated);
      const timestamp = new Date(updated.ran_at ?? updated.generated_at).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setLiveNotice(
        `Allocation broadcast published to topic "allocation" for ${updated.product.sku} at ${timestamp}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run allocation.');
    } finally {
      setIsRunning(false);
    }
  }

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? null,
    [products, selectedProductId],
  );

  const chartData = useMemo(() => {
    if (!plan) {
      return [];
    }
    return plan.items.map((item) => ({
      store: item.store_city,
      suggested: item.suggested_qty,
      current: item.current_stock,
    }));
  }, [plan]);

  const connectionMeta = getConnectionMeta(connectionHealth);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-100">
            Allocation
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2.5 text-xs text-slate-400">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-medium border ${connectionMeta.pillClass}`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${connectionMeta.dotClass}`}
                aria-hidden="true"
              />
              {connectionMeta.label}
            </span>
            <span className="text-slate-500">Topic: allocation</span>
            {lastEventAt && (
              <span className="font-mono tabular-nums text-slate-400">
                · Last event{' '}
                {new Date(lastEventAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </span>
            )}
          </div>
        </div>

        {/* Product Selector + Run Allocation Button */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full lg:w-auto">
          <label htmlFor="allocation-product" className="sr-only">
            Select product
          </label>
          <select
            id="allocation-product"
            disabled={isLoadingProducts || products.length === 0}
            value={selectedProductId ?? ''}
            onChange={(e) => setSelectedProductId(Number(e.target.value))}
            className="h-11 px-3.5 pr-8 text-sm bg-slate-800/80 border border-slate-700/60 rounded-2xl text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 min-w-[270px] transition-all"
          >
            {products.map((product) => (
              <option key={product.id} value={product.id}>
                {product.sku} — {product.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={isRunning || selectedProductId === null}
            onClick={() => void handleRunAllocation()}
            className="h-11 inline-flex items-center justify-center gap-2 px-5 text-sm font-medium text-white bg-indigo-500 hover:bg-indigo-400 disabled:opacity-60 disabled:cursor-not-allowed rounded-2xl shadow-lg shadow-indigo-500/25 hover:-translate-y-0.5 active:translate-y-0 transition-all whitespace-nowrap shrink-0"
          >
            {isRunning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Running...</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4" aria-hidden="true" />
                <span>Run Allocation</span>
              </>
            )}
          </button>
        </div>
      </div>

      {liveNotice && (
        <div
          role="status"
          className="flex items-center gap-2.5 text-sm text-indigo-100 bg-indigo-500/12 border border-indigo-500/30 rounded-2xl px-4 py-3"
        >
          <Radio className="w-4 h-4 text-indigo-300 shrink-0" aria-hidden="true" />
          <span>{liveNotice}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="text-sm text-rose-200 bg-rose-500/10 border border-rose-500/30 rounded-2xl px-4 py-3"
        >
          {error}
        </div>
      )}

      {/* Horizontal Recharts BarChart */}
      <section className="bg-slate-800/80 backdrop-blur-sm border border-slate-700/60 rounded-2xl p-6 shadow-xl shadow-slate-950/30 transition-colors hover:border-slate-600/70">
        <div className="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            {selectedProduct && (
              <SelectedProductThumb
                src={getProductImage(
                  selectedProduct.category,
                  selectedProduct.sku,
                  selectedProduct.image_url,
                )}
                alt={selectedProduct.name}
              />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-slate-100">
                  Suggested Allocation per Store
                </h2>
                {selectedProduct && (
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${getCategoryBadgeClass(
                      selectedProduct.category,
                    )}`}
                  >
                    {selectedProduct.category}
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-slate-400 truncate">
                {plan
                  ? plan.total_sales === 0
                    ? `${plan.product.sku} · ${plan.product.name} · ${plan.reason ?? 'no sales history'}`
                    : `${plan.product.sku} · ${plan.product.name} · ${plan.total_suggested.toLocaleString()} allocated from ${(plan.total_available_stock ?? 0).toLocaleString()} available stock (${plan.total_sales ?? 0} sales in 28d)`
                  : 'Select a product to inspect replenishment quantities.'}
              </p>
            </div>
          </div>
        </div>

        <div className="h-[300px] w-full">
          {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 8, right: 24, left: 16, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fill: '#94A3B8', fontSize: 12 }}
                  axisLine={{ stroke: '#475569' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="store"
                  width={92}
                  tick={{ fill: '#CBD5E1', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    borderColor: '#334155',
                    borderRadius: '12px',
                    color: '#F1F5F9',
                    fontSize: '12px',
                  }}
                />
                <Legend
                  wrapperStyle={{ fontSize: '12px', paddingTop: '8px', color: '#CBD5E1' }}
                />
                <Bar
                  dataKey="suggested"
                  name="Suggested"
                  fill="#6366F1"
                  radius={[0, 8, 8, 0]}
                  barSize={18}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="current"
                  name="Current Stock"
                  fill="#64748B"
                  radius={[0, 8, 8, 0]}
                  barSize={18}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-sm text-slate-400">
              {isLoadingPlan
                ? 'Calculating allocation plan...'
                : plan?.reason === 'no sales history'
                  ? 'No sales history in the last 28 days for this product.'
                  : 'No store allocation data available.'}
            </div>
          )}
        </div>
      </section>

      {/* Allocation Table */}
      <section className="bg-slate-800/80 backdrop-blur-sm border border-slate-700/60 rounded-2xl overflow-hidden shadow-xl shadow-slate-950/30">
        <div className="px-6 py-4 border-b border-slate-700/60 flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-100">
            Allocation Breakdown
          </h2>
          {plan && plan.items.length > 0 && (
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {plan.items.length} stores
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-700/60 bg-slate-900/40 text-left text-xs font-medium text-slate-400">
                <th className="py-3.5 px-6">Store</th>
                <th className="py-3.5 px-4 text-right">Current Stock</th>
                <th className="py-3.5 px-4 text-right">Suggested</th>
                <th className="py-3.5 px-6">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/50">
              {isLoadingPlan &&
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={idx}>
                    <td className="py-4 px-6">
                      <div className="h-4 w-36 rounded bg-slate-700/60 animate-pulse" />
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-4 w-12 ml-auto rounded bg-slate-700/50 animate-pulse" />
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-4 w-12 ml-auto rounded bg-slate-700/50 animate-pulse" />
                    </td>
                    <td className="py-4 px-6">
                      <div className="h-4 w-64 rounded bg-slate-700/40 animate-pulse" />
                    </td>
                  </tr>
                ))}

              {!isLoadingPlan &&
                (plan?.items ?? []).map((item) => (
                  <tr key={item.allocation_id} className="hover:bg-slate-700/35 transition-colors">
                    <td className="py-4 px-6 whitespace-nowrap">
                      <p className="font-medium text-slate-100">{item.store_name}</p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {item.store_city} · {item.store_code}
                      </p>
                    </td>
                    <td className="py-4 px-4 text-right font-mono tabular-nums text-slate-200">
                      {item.current_stock}
                    </td>
                    <td className="py-4 px-4 text-right font-mono tabular-nums font-semibold text-indigo-300">
                      {item.suggested_qty}
                    </td>
                    <td className="py-4 px-6 text-slate-400 max-w-md">
                      {item.reason}
                    </td>
                  </tr>
                ))}

              {!isLoadingPlan && (!plan || plan.items.length === 0) && (
                <tr>
                  <td colSpan={4} className="py-12 px-6 text-center text-sm text-slate-400">
                    {plan?.reason === 'no sales history'
                      ? 'No allocation generated: no sales history in the last 28 days.'
                      : 'No allocation rows found for this product.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
