import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { StoreStatus, StoreSummary } from '../types';

const STATUS_META: Record<StoreStatus, { dot: string; label: string }> = {
  healthy: { dot: 'bg-emerald-500', label: 'Healthy' },
  warning: { dot: 'bg-amber-500', label: 'Low stock' },
  critical: { dot: 'bg-red-500', label: 'Critical' },
};

export function StoresPage() {
  const { authFetch } = useAuth();
  const [stores, setStores] = useState<StoreSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-100">
            Stores
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Monitor stock health and capacity across retail locations.
          </p>
        </div>

        <button
          type="button"
          onClick={openPanel}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-indigo-500 hover:bg-indigo-400 rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add Store</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="text-sm text-red-300 bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-3"
        >
          {error}
        </div>
      )}

      {/* Store Card Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
        {isLoading &&
          Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="bg-slate-800 border border-slate-700/70 rounded-xl p-6 space-y-4"
            >
              <div className="h-5 w-2/3 rounded bg-slate-700/60 animate-pulse" />
              <div className="h-4 w-1/3 rounded bg-slate-700/40 animate-pulse" />
              <div className="h-9 w-24 rounded bg-slate-700/60 animate-pulse" />
            </div>
          ))}

        {!isLoading &&
          stores.map((store) => {
            const meta = STATUS_META[store.status] ?? STATUS_META.warning;
            return (
              <article
                key={store.id}
                className="bg-slate-800 border border-slate-700/70 hover:border-slate-600 rounded-xl p-6 flex flex-col justify-between transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold text-slate-100 truncate">
                      {store.name}
                    </h2>
                    <p className="mt-0.5 text-sm text-slate-400">
                      {store.city}
                      <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
                      <span className="font-mono text-xs text-slate-400">{store.code}</span>
                    </p>
                  </div>

                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-300 shrink-0 pt-0.5">
                    <span className={`w-2.5 h-2.5 rounded-full ${meta.dot}`} aria-hidden="true" />
                    <span>{meta.label}</span>
                  </span>
                </div>

                <div className="mt-6 pt-5 border-t border-slate-700/60">
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <p className="text-xs font-medium text-slate-400">Units in stock</p>
                      <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-slate-100">
                        {store.stock_count.toLocaleString()}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-slate-400">Capacity</p>
                      <p className="mt-1 font-mono text-sm tabular-nums text-slate-300">
                        {store.utilization_pct}%
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-indigo-500 transition-all duration-300"
                      style={{ width: `${Math.min(100, store.utilization_pct)}%` }}
                    />
                  </div>
                </div>
              </article>
            );
          })}
      </section>

      {!isLoading && stores.length === 0 && (
        <div className="bg-slate-800 border border-slate-700/70 rounded-xl p-12 text-center">
          <p className="text-sm text-slate-400">No stores configured yet.</p>
          <button
            type="button"
            onClick={openPanel}
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-500 hover:bg-indigo-400 rounded-lg"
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
            className="fixed inset-0 bg-slate-950/70 transition-opacity"
            onClick={() => setPanelOpen(false)}
            aria-hidden="true"
          />

          <div className="relative z-10 w-full max-w-md bg-slate-800 border-l border-slate-700 h-full flex flex-col shadow-2xl">
            <div className="px-6 py-5 border-b border-slate-700 flex items-center justify-between gap-4">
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
                className="p-2 text-slate-400 hover:text-slate-100 rounded-lg hover:bg-slate-700/70 transition-colors"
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
                    className="w-full h-11 px-3.5 text-sm bg-slate-900 border border-slate-700 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 transition-colors"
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
                    className="w-full h-11 px-3.5 text-sm bg-slate-900 border border-slate-700 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 transition-colors"
                  />
                </div>

                {formError && (
                  <p role="alert" className="text-sm text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-3.5 py-2.5">
                    {formError}
                  </p>
                )}
              </div>

              <div className="pt-6 border-t border-slate-700 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setPanelOpen(false)}
                  className="px-4 py-2.5 text-sm font-medium text-slate-300 bg-slate-900 border border-slate-700 rounded-lg hover:bg-slate-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2.5 text-sm font-medium text-white bg-indigo-500 hover:bg-indigo-400 disabled:opacity-60 disabled:cursor-not-allowed rounded-lg transition-colors"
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
