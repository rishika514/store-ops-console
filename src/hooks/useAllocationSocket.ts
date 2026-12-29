import { useCallback, useEffect, useState } from 'react';
import { ConnectionState } from 'wse-client';
import { useAuth } from '../context/AuthContext';
import { getAllAllocations, subscribeAllocationPlan } from '../data/mockStore';
import type { AllocationPlan, AllocationRecord } from '../types';

export const ALLOCATION_TOPIC = 'allocation';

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
  const { isAuthenticated } = useAuth();
  const [allocations, setAllocations] = useState<AllocationRecord[]>(() =>
    isAuthenticated ? getAllAllocations() : [],
  );
  const [isLoading, setIsLoading] = useState(false);
  const [lastEventAt, setLastEventAt] = useState<string | null>(null);
  const [lastUpdatedSku, setLastUpdatedSku] = useState<string | null>(null);
  const [latestPlanEvent, setLatestPlanEvent] = useState<AllocationPlan | null>(null);
  const [eventCount, setEventCount] = useState(0);

  const refreshAllocations = useCallback(async () => {
    if (!isAuthenticated) {
      return;
    }
    setIsLoading(true);
    setAllocations(getAllAllocations());
    setIsLoading(false);
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) {
      setAllocations([]);
      setLatestPlanEvent(null);
      setIsLoading(false);
      return;
    }
    setAllocations(getAllAllocations());

    return subscribeAllocationPlan((plan) => {
      setLatestPlanEvent(plan);
      setAllocations(getAllAllocations());
      setLastEventAt(plan.ran_at ?? plan.generated_at);
      setLastUpdatedSku(plan.product.sku);
      setEventCount((count) => count + 1);
    });
  }, [isAuthenticated]);

  return {
    allocations,
    connectionHealth: isAuthenticated ? ConnectionState.CONNECTED : ConnectionState.DISCONNECTED,
    isLoading,
    error: null,
    lastEventAt,
    lastUpdatedSku,
    latestPlanEvent,
    eventCount,
    refreshAllocations,
  };
}
