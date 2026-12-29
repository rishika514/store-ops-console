import { useCallback, useEffect, useState } from 'react';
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
import { useAuth } from '../context/AuthContext';
import type { DashboardResponse } from '../types';

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.max(1, Math.floor(diffMs / 60_000));
  if (minutes < 60) {
    return `${minutes}m ago`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours}h ago`;
  }
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function DashboardPage() {
  const { authFetch } = useAuth();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/dashboard');
      if (!res.ok) {
        throw new Error('Could not load dashboard metrics.');
      }
      const payload = (await res.json()) as DashboardResponse;
      setData(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch dashboard.');
    } finally {
      setIsLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const statCards = [
    {
      label: 'Total SKUs',
      value: data?.stats.total_skus,
      sublabel: 'Active catalog styles',
      gradient: 'from-indigo-500/20 via-slate-800 to-slate-800',
    },
    {
      label: 'Stores Active',
      value: data?.stats.stores_active,
      sublabel: 'Connected retail boutiques',
      gradient: 'from-sky-500/15 via-slate-800 to-slate-800',
    },
    {
      label: 'Units in Stock',
      value: data?.stats.units_in_stock,
      sublabel: 'Total on-hand inventory',
      gradient: 'from-emerald-500/15 via-slate-800 to-slate-800',
    },
    {
      label: 'Pending Allocations',
      value: data?.stats.pending_allocations,
      sublabel: 'Lines awaiting replenishment',
      gradient: 'from-amber-500/15 via-slate-800 to-slate-800',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-100">
          Dashboard
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Real-time snapshot of inventory position across retail locations.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="text-sm text-red-300 bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-3 flex items-center justify-between gap-4"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="text-xs font-medium text-red-200 underline underline-offset-2 hover:text-white whitespace-nowrap"
          >
            Retry
          </button>
        </div>
      )}

      {/* 4 Stat Cards */}
      <section aria-label="Key metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {statCards.map((card) => (
          <div
            key={card.label}
            className={`bg-slate-800 bg-gradient-to-br ${card.gradient} border border-slate-700/70 rounded-xl p-6`}
          >
            <p className="text-sm font-medium text-slate-400">{card.label}</p>
            <p className="mt-3 font-mono text-4xl font-bold tracking-tight tabular-nums text-slate-100">
              {isLoading ? (
                <span className="inline-block h-9 w-20 rounded bg-slate-700/60 animate-pulse" />
              ) : (
                (card.value ?? 0).toLocaleString()
              )}
            </p>
            <p className="mt-2 text-xs text-slate-400">{card.sublabel}</p>
          </div>
        ))}
      </section>

      {/* Main Content Split: Chart + Recent Activity */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        <div className="lg:col-span-2 bg-slate-800 border border-slate-700/70 rounded-xl p-6 flex flex-col">
          <div className="mb-6">
            <h2 className="text-base font-semibold text-slate-100">
              Stock by Store
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              On-hand inventory compared with allocated target per boutique.
            </p>
          </div>

          <div className="flex-1 min-h-[320px] w-full">
            {data && data.stock_by_store.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.stock_by_store}
                  margin={{ top: 8, right: 16, left: -8, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                  <XAxis
                    dataKey="city"
                    tick={{ fill: '#CBD5E1', fontSize: 12 }}
                    axisLine={{ stroke: '#475569' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#94A3B8', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      borderColor: '#334155',
                      borderRadius: '10px',
                      color: '#F1F5F9',
                      fontSize: '12px',
                    }}
                    labelStyle={{ color: '#F1F5F9', fontWeight: 600, marginBottom: '4px' }}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: '12px', paddingTop: '12px', color: '#CBD5E1' }}
                  />
                  <Bar
                    dataKey="on_hand"
                    name="Units in Stock"
                    fill="#6366F1"
                    radius={[6, 6, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="allocated"
                    name="Allocated Target"
                    fill="#64748B"
                    radius={[6, 6, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-400">
                {isLoading ? 'Loading stock chart...' : 'No store stock data available.'}
              </div>
            )}
          </div>
        </div>

        {/* Recent Activity Feed */}
        <aside className="bg-slate-800 border border-slate-700/70 rounded-xl p-6 flex flex-col">
          <div className="mb-5">
            <h2 className="text-base font-semibold text-slate-100">
              Recent Activity
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Latest store operations and allocation events.
            </p>
          </div>

          <ul className="divide-y divide-slate-700/60 flex-1">
            {isLoading &&
              Array.from({ length: 6 }).map((_, idx) => (
                <li key={idx} className="py-3.5 space-y-2">
                  <div className="h-4 w-3/4 rounded bg-slate-700/60 animate-pulse" />
                  <div className="h-3 w-full rounded bg-slate-700/40 animate-pulse" />
                </li>
              ))}

            {!isLoading &&
              (data?.recent_activity ?? []).map((entry) => (
                <li key={entry.id} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-medium text-slate-100 leading-snug">
                      {entry.title}
                    </p>
                    <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
                      {formatRelativeTime(entry.created_at)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                    {entry.detail}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {entry.actor}
                  </p>
                </li>
              ))}

            {!isLoading && (!data || data.recent_activity.length === 0) && (
              <li className="py-8 text-center text-sm text-slate-400">
                No recent activity recorded.
              </li>
            )}
          </ul>
        </aside>
      </section>
    </div>
  );
}
