import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Boxes,
  Clock,
  Package,
  Store,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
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
import { getActivityBadge } from '../utils/media';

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

  const total28dUnits = useMemo(
    () => (data?.sales_trend ?? []).reduce((sum, d) => sum + d.units, 0),
    [data?.sales_trend],
  );

  const statCards = [
    {
      label: 'Total SKUs',
      value: data?.stats.total_skus,
      sublabel: 'Active catalog styles',
      icon: Package,
      gradient: 'from-indigo-500/20 via-slate-800/90 to-slate-800',
      iconClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
      badge: 'Catalog',
      badgeClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    },
    {
      label: 'Stores Active',
      value: data?.stats.stores_active,
      sublabel: 'Connected retail boutiques',
      icon: Store,
      gradient: 'from-emerald-500/15 via-slate-800/90 to-slate-800',
      iconClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
      badge: 'Online',
      badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    },
    {
      label: 'Units in Stock',
      value: data?.stats.units_in_stock,
      sublabel: 'Total on-hand inventory',
      icon: Boxes,
      gradient: 'from-sky-500/15 via-slate-800/90 to-slate-800',
      iconClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
      badge: 'Live',
      badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    },
    {
      label: 'Pending Allocations',
      value: data?.stats.pending_allocations,
      sublabel: 'Lines awaiting replenishment',
      icon: Clock,
      gradient: 'from-amber-500/15 via-slate-800/90 to-slate-800',
      iconClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      badge: 'Action',
      badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-100">
            Dashboard
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Live snapshot of inventory position, 28-day sell-through, and flagship activity.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 self-start sm:self-auto">
          <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="tabular-nums">
            {isLoading ? 'Syncing...' : `${total28dUnits.toLocaleString()} units sold (28d)`}
          </span>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="text-sm text-rose-200 bg-rose-500/15 border border-rose-500/30 rounded-2xl px-4 py-3 flex items-center justify-between gap-4"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="text-xs font-medium text-rose-100 underline underline-offset-2 hover:text-white whitespace-nowrap"
          >
            Retry
          </button>
        </div>
      )}

      {/* 4 Stat Cards with Lucide icons, gradients, hover lift */}
      <section aria-label="Key metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className={`group bg-slate-800 bg-gradient-to-br ${card.gradient} border border-slate-700/60 hover:border-slate-600/80 rounded-2xl p-6 shadow-lg shadow-slate-950/20 transition-all duration-200 hover:-translate-y-1`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className={`h-10 w-10 rounded-xl border flex items-center justify-center ${card.iconClass}`}>
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </div>
                <span className={`px-2.5 py-0.5 text-[11px] font-medium rounded-full border ${card.badgeClass}`}>
                  {card.badge}
                </span>
              </div>

              <p className="mt-5 text-sm font-medium text-slate-400">{card.label}</p>
              <p className="mt-1.5 font-mono text-4xl font-bold tracking-tight tabular-nums text-slate-100">
                {isLoading ? (
                  <span className="inline-block h-9 w-24 rounded-lg bg-slate-700/60 animate-pulse" />
                ) : (
                  (card.value ?? 0).toLocaleString()
                )}
              </p>
              <p className="mt-2 text-xs text-slate-400">{card.sublabel}</p>
            </div>
          );
        })}
      </section>

      {/* Main Content Split: Charts + Recent Activity */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        <div className="lg:col-span-2 flex flex-col gap-6">
          {/* Bar Chart: Stock by Store */}
          <div className="bg-slate-800/90 border border-slate-700/60 rounded-2xl p-6 shadow-lg shadow-slate-950/20 transition-all duration-200 hover:border-slate-600/80">
            <div className="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-100">
                  Stock by Store
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  On-hand inventory compared with allocated target per flagship.
                </p>
              </div>
              <span className="px-2.5 py-1 text-xs font-medium rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 self-start sm:self-auto">
                Live Snapshot
              </span>
            </div>

            <div className="h-[280px] w-full">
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
                        borderRadius: '12px',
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
                      radius={[8, 8, 0, 0]}
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey="allocated"
                      name="Allocated Target"
                      fill="#64748B"
                      radius={[8, 8, 0, 0]}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full rounded-xl bg-slate-900/40 flex items-center justify-center text-sm text-slate-400">
                  {isLoading ? 'Loading stock chart...' : 'No store stock data available.'}
                </div>
              )}
            </div>
          </div>

          {/* Area Sparkline Chart: 28-Day Sales Velocity */}
          <div className="bg-slate-800/90 border border-slate-700/60 rounded-2xl p-6 shadow-lg shadow-slate-950/20 transition-all duration-200 hover:border-slate-600/80">
            <div className="mb-4 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-100">
                  28-Day Sales Velocity
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  Daily unit sell-through across all seeded retail stores.
                </p>
              </div>
              <span className="font-mono text-sm font-semibold tabular-nums text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 rounded-full">
                {total28dUnits.toLocaleString()} units
              </span>
            </div>

            <div className="h-[170px] w-full">
              {data?.sales_trend && data.sales_trend.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={data.sales_trend}
                    margin={{ top: 8, right: 8, left: -24, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="salesAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                    <XAxis
                      dataKey="date"
                      interval={5}
                      tick={{ fill: '#94A3B8', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: '#94A3B8', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0F172A',
                        borderColor: '#334155',
                        borderRadius: '12px',
                        color: '#F1F5F9',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="units"
                      name="Units Sold"
                      stroke="#10B981"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#salesAreaGrad)"
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full rounded-xl bg-slate-900/40 flex items-center justify-center text-sm text-slate-400">
                  {isLoading ? 'Loading sales velocity...' : 'No sales history in the last 28 days.'}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Recent Activity Feed with Colorful Status Pills */}
        <aside className="bg-slate-800/90 border border-slate-700/60 rounded-2xl p-6 shadow-lg shadow-slate-950/20 flex flex-col">
          <div className="mb-5 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Recent Activity
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Latest store ops and allocation events.
              </p>
            </div>
          </div>

          <ul className="divide-y divide-slate-700/50 flex-1">
            {isLoading &&
              Array.from({ length: 6 }).map((_, idx) => (
                <li key={idx} className="py-4 space-y-2">
                  <div className="h-4 w-20 rounded-full bg-slate-700/50 animate-pulse" />
                  <div className="h-4 w-3/4 rounded bg-slate-700/60 animate-pulse" />
                  <div className="h-3 w-full rounded bg-slate-700/40 animate-pulse" />
                </li>
              ))}

            {!isLoading &&
              (data?.recent_activity ?? []).map((entry) => {
                const badge = getActivityBadge(entry.event_type);
                return (
                  <li key={entry.id} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className={`px-2 py-0.5 text-[11px] font-medium rounded-full border ${badge.className}`}>
                        {badge.label}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
                        {formatRelativeTime(entry.created_at)}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-slate-100 leading-snug">
                      {entry.title}
                    </p>
                    <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                      {entry.detail}
                    </p>
                    <p className="mt-1.5 text-[11px] text-slate-500">
                      {entry.actor}
                    </p>
                  </li>
                );
              })}

            {!isLoading && (!data || data.recent_activity.length === 0) && (
              <li className="py-10 text-center text-sm text-slate-400">
                No recent activity recorded.
              </li>
            )}
          </ul>
        </aside>
      </section>
    </div>
  );
}
