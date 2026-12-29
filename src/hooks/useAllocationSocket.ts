import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ConnectionState, useWSE, type HandlerRegistry } from 'wse-client';
import { useAuth } from '../context/AuthContext';
import type { AllocationPlan, AllocationRecord } from '../types';

export const ALLOCATION_TOPIC = 'allocation';

function buildWseEndpoint(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/wse`;
}

function upsertAllocation(
  current: AllocationRecord[],
  incoming: AllocationRecord,
): AllocationRecord[] {
  const index = current.findIndex((item) => item.id === incoming.id);
  if (index === -1) {
    return [...current, incoming].sort(
      (a, b) => a.store_id - b.store_id || a.product_id - b.product_id,
    );
  }
  const existing = current[index];
  if (
    existing.updated_at &&
    incoming.updated_at &&
    existing.updated_at === incoming.updated_at &&
    existing.allocated_qty === incoming.allocated_qty &&
    existing.on_hand_qty === incoming.on_hand_qty
  ) {
    return current;
  }
  const next = current.slice();
  next[index] = incoming;
  return next;
}

export interface AllocationSocketState {
  allocations: AllocationRecord[];
  connectionHealth: ConnectionState;
  isLoading: boolean;
  error: string | null;
  lastEventAt: string | null;
  lastUpdatedSku: string | null;
  latestPlanEvent: AllocationPlan | null;
  eventCount: number;
  refreshAllocations: () => Promise<void>;
}

export function useAllocationSocket(): AllocationSocketState {
  const { isAuthenticated, authFetch } = useAuth();
  const [allocations, setAllocations] = useState<AllocationRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastEventAt, setLastEventAt] = useState<string | null>(null);
  const [lastUpdatedSku, setLastUpdatedSku] = useState<string | null>(null);
  const [latestPlanEvent, setLatestPlanEvent] = useState<AllocationPlan | null>(null);
  const [eventCount, setEventCount] = useState(0);

  const handleSingleUpdate = useCallback((rawMessage: { p?: unknown; ts?: string }) => {
    const payload = rawMessage?.p as AllocationRecord | AllocationRecord[] | undefined;
    if (!payload) {
      return;
    }
    if (Array.isArray(payload)) {
      setAllocations(payload);
      setLastEventAt(rawMessage.ts ?? new Date().toISOString());
      setEventCount((count) => count + 1);
      return;
    }
    if (typeof payload.id === 'number') {
      setAllocations((prev) => upsertAllocation(prev, payload));
      setLastEventAt(payload.updated_at ?? rawMessage.ts ?? new Date().toISOString());
      setLastUpdatedSku(`${payload.sku} · ${payload.store_city}`);
      setEventCount((count) => count + 1);
    }
  }, []);

  const handlePlanUpdate = useCallback((rawMessage: { p?: unknown; ts?: string }) => {
    const payload = rawMessage?.p as AllocationPlan | undefined;
    if (!payload || !payload.product || !Array.isArray(payload.items)) {
      return;
    }
    setLatestPlanEvent(payload);
    if (Array.isArray(payload.updated_records)) {
      setAllocations((prev) => {
        let next = prev;
        for (const record of payload.updated_records!) {
          next = upsertAllocation(next, record);
        }
        return next;
      });
    }
    setLastEventAt(payload.ran_at ?? payload.generated_at ?? rawMessage.ts ?? new Date().toISOString());
    setLastUpdatedSku(payload.product.sku);
    setEventCount((count) => count + 1);
  }, []);

  const singleRef = useRef(handleSingleUpdate);
  singleRef.current = handleSingleUpdate;

  const planRef = useRef(handlePlanUpdate);
  planRef.current = handlePlanUpdate;

  const wseConfig = useMemo(
    () => ({
      endpoints: [buildWseEndpoint()],
      registerHandlers: (registry: HandlerRegistry) => {
        registry.registerHandler('allocation_updated', (msg) => {
          singleRef.current(msg);
        });
        registry.registerHandler('allocation_snapshot', (msg) => {
          singleRef.current(msg);
        });
        registry.registerHandler('allocation_plan_updated', (msg) => {
          planRef.current(msg);
        });
      },
      reconnection: {
        mode: 'exponential' as const,
        baseDelay: 1000,
        maxDelay: 15000,
        maxAttempts: -1,
        factor: 1.5,
        jitter: true,
      },
    }),
    [],
  );

  const topics = useMemo(() => [ALLOCATION_TOPIC], []);

  const { connectionHealth } = useWSE(
    isAuthenticated ? 'cookie' : undefined,
    topics,
    wseConfig,
  );

  const refreshAllocations = useCallback(async () => {
    if (!isAuthenticated) {
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/allocations');
      if (!res.ok) {
        throw new Error('Failed to load allocation records.');
      }
      const data = (await res.json()) as AllocationRecord[];
      setAllocations(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch allocations.');
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, authFetch]);

  useEffect(() => {
    if (isAuthenticated) {
      void refreshAllocations();
    } else {
      setAllocations([]);
      setLatestPlanEvent(null);
      setIsLoading(false);
    }
  }, [isAuthenticated, refreshAllocations]);

  return {
    allocations,
    connectionHealth,
    isLoading,
    error,
    lastEventAt,
    lastUpdatedSku,
    latestPlanEvent,
    eventCount,
    refreshAllocations,
  };
}
