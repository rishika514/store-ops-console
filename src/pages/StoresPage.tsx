import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { MapPin, Plus, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { StoreStatus, StoreSummary } from '../types';
import { getStoreBanner } from '../utils/media';

const STATUS_META: Record<
  StoreStatus,
  { dot: string; label: string; pill: string }
> = {
  healthy: {
    dot: 'bg-emerald-400',
    label: 'Healthy',
    pill: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30',
  },
  warning: {
    dot: 'bg-amber-400',
    label: 'Low stock',
    pill: 'bg-amber-500/20 text-amber-200 border-amber-400/30',
  },
  critical: {
    dot: 'bg-rose-400',
    label: 'Critical',
    pill: 'bg-rose-500/20 text-rose-200 border-rose-400/30',
  },
};

export function StoresPage() {
  const { authFetch } = useAuth();
  const [stores, setStores] = useState<StoreSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});

  const [panelOpen, setPanelOpen] = useState(false);
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const loadStores = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/stores');
      if (!res.ok) {
        throw new Error('Could not load stores.');
      }
      const data = (await res.json()) as StoreSummary[];
      setStores(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch stores.');
    } finally {
      setIsLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadStores();
  }, [loadStores]);

  useEffect(() => {
    if (!panelOpen) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPanelOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [panelOpen]);

  function openPanel() {
    setName('');
    setCity('');
    setFormError(null);
    setPanelOpen(true);
  }

  async function handleAddStore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    if (name.trim().length < 2) {
      setFormError('Enter a store name (at least 2 characters).');
      return;
    }
    if (city.trim().length < 2) {
      setFormError('Enter a city name (at least 2 characters).');
      return;
    }

    setIsSaving(true);
    try {
      const res = await authFetch('/api/stores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          city: city.trim(),
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.detail || 'Failed to add store.');
      }
      const created = (await res.json()) as StoreSummary;
      setStores((prev) => [...prev, created]);
      setPanelOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not add store.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-100">
            Stores
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Flagship boutiques with live stock health, capacity, and replenishment status.
          </p>
        </div>

        <button
          type="button"
          onClick={openPanel}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-indigo-500 hover:bg-indigo-400 rounded-xl shadow-lg shadow-indigo-500/20 transition-all duration-200 hover:-translate-y-0.5 whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add Store</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="text-sm text-rose-200 bg-rose-500/15 border border-rose-500/30 rounded-2xl px-4 py-3"
        >
          {error}
        </div>
      )}

      {/* Store Card Grid with Boutique Cover Photo Headers */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {isLoading &&
          Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="bg-slate-800 border border-slate-700/60 rounded-2xl overflow-hidden"
            >
              <div className="h-36 bg-slate-700/50 animate-pulse" />
              <div className="p-5 space-y-3">
                <div className="h-5 w-2/3 rounded bg-slate-700/60 animate-pulse" />
                <div className="h-9 w-24 rounded bg-slate-700/50 animate-pulse" />
              </div>
            </div>
          ))}

        {!isLoading &&
          stores.map((store) => {
            const meta = STATUS_META[store.status] ?? STATUS_META.warning;
            const banner = getStoreBanner(store.city, store.id);
            const imgOk = !failedImages[store.id];

            return (
              <article
                key={store.id}
                className="group bg-slate-800/90 border border-slate-700/60 hover:border-indigo-500/40 rounded-2xl overflow-hidden shadow-lg shadow-slate-950/25 flex flex-col transition-all duration-200 hover:-translate-y-1"
              >
                {/* Cover Photo Header with Dark Gradient Scrim */}
                <div className="relative h-40 overflow-hidden bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-800">
                  {imgOk && (
                    <img
                      src={banner}
                      alt={`${store.name} boutique in ${store.city}`}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [store.id]: true }))
                      }
                      className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                    />
                  )}
                  <div
                    className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/45 to-slate-950/25"
                    aria-hidden="true"
                  />

                  <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-slate-950/60 text-slate-200 border border-white/15 backdrop-blur-md">
                      {store.code}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full border backdrop-blur-md ${meta.pill}`}
                    >
                      <span className={`w-2 h-2 rounded-full ${meta.dot}`} aria-hidden="true" />
                      <span>{meta.label}</span>
                    </span>
                  </div>

                  <div className="absolute bottom-3.5 left-4 right-4">
                    <h2 className="text-lg font-semibold text-white leading-tight truncate">
                      {store.name}
                    </h2>
                    <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-slate-200/90">
                      <MapPin className="w-3.5 h-3.5 text-indigo-300" aria-hidden="true" />
                      <span>{store.city}</span>
                    </p>
                  </div>
                </div>

                {/* Card Body */}
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <p className="text-xs font-medium text-slate-400">Units in stock</p>
                      <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-slate-100">
                        {store.stock_count.toLocaleString()}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-slate-400">Capacity</p>
                      <p className="mt-1 font-mono text-sm font-medium tabular-nums text-slate-200">
                        {store.utilization_pct}%
                      </p>
                    </div>
                  </div>

                  <div className="mt-4">
                    <div className="h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-sky-400 transition-all duration-300"
                        style={{ width: `${Math.min(100, store.utilization_pct)}%` }}
                      />
                    </div>
                    <div className="mt-2.5 flex items-center justify-between text-xs text-slate-400">
                      <span>{store.sku_count} SKUs tracked</span>
                      <span className="tabular-nums">
                        {store.allocated_count.toLocaleString()} target
                      </span>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
      </section>

      {!isLoading && stores.length === 0 && (
        <div className="bg-slate-800 border border-slate-700/60 rounded-2xl p-12 text-center">
          <p className="text-sm text-slate-400">No stores configured yet.</p>
          <button
            type="button"
            onClick={openPanel}
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-500 hover:bg-indigo-400 rounded-xl"
          >
            <Plus className="w-4 h-4" />
            <span>Add first store</span>
          </button>
        </div>
      )}

      {/* Right Slide-Over Panel (Add Store) */}
      {panelOpen && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="add-store-title">
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm transition-opacity"
            onClick={() => setPanelOpen(false)}
            aria-hidden="true"
          />

          <div className="relative z-10 w-full max-w-md bg-slate-800/95 backdrop-blur-xl border-l border-slate-700/70 h-full flex flex-col shadow-2xl">
            <div className="px-6 py-5 border-b border-slate-700/70 flex items-center justify-between gap-4">
              <div>
                <h2 id="add-store-title" className="text-lg font-semibold text-slate-100">
                  Add Store
                </h2>
                <p className="mt-0.5 text-sm text-slate-400">
                  Register a new retail location for inventory allocation.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                aria-label="Close slide-over panel"
                className="p-2 text-slate-400 hover:text-slate-100 rounded-xl hover:bg-slate-700/70 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddStore} className="flex-1 flex flex-col justify-between p-6" noValidate>
              <div className="space-y-5">
                <div>
                  <label htmlFor="store-name" className="block text-sm font-medium text-slate-300 mb-1.5">
                    Store name
                  </label>
                  <input
                    id="store-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Pune Koregaon Park"
                    autoFocus
                    className="w-full h-11 px-3.5 text-sm bg-slate-900 border border-slate-700/80 rounded-xl text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 transition-colors"
                  />
                </div>

                <div>
                  <label htmlFor="store-city" className="block text-sm font-medium text-slate-300 mb-1.5">
                    City
                  </label>
                  <input
                    id="store-city"
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Pune"
                    className="w-full h-11 px-3.5 text-sm bg-slate-900 border border-slate-700/80 rounded-xl text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 transition-colors"
                  />
                </div>

                {formError && (
                  <p role="alert" className="text-sm text-rose-200 bg-rose-500/15 border border-rose-500/30 rounded-xl px-3.5 py-2.5">
                    {formError}
                  </p>
                )}
              </div>

              <div className="pt-6 border-t border-slate-700/70 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setPanelOpen(false)}
                  className="px-4 py-2.5 text-sm font-medium text-slate-300 bg-slate-900 border border-slate-700 rounded-xl hover:bg-slate-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2.5 text-sm font-medium text-white bg-indigo-500 hover:bg-indigo-400 disabled:opacity-60 disabled:cursor-not-allowed rounded-xl shadow-lg shadow-indigo-500/20 transition-colors"
                >
                  {isSaving ? 'Saving...' : 'Create Store'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
