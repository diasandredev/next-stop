import { useState, useEffect, useCallback, useRef } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { AccountSettings, Trip, Dashboard, Card, Reminder } from '@/types/kanban';
import { Group } from '@/types/group';
import { Expense } from '@/types/finance';

const SYNC_POLL_INTERVAL_MS = 10_000;

export type SyncStatus = 'idle' | 'syncing' | 'error' | 'offline';

interface RealtimeSyncState {
  trips: Trip[];
  dashboards: Dashboard[];
  groups: Group[];
  cards: Card[];
  expenses: Expense[];
  reminders: Reminder[];
  accountSettings: AccountSettings | null;
  isLoading: boolean;
  syncStatus: SyncStatus;
  error: Error | null;
}

interface UseRealtimeSyncReturn extends RealtimeSyncState {
  saveTrip: (trip: Trip) => Promise<void>;
  deleteTrip: (tripId: string) => Promise<void>;
  saveDashboard: (tripId: string, dashboard: Dashboard) => Promise<void>;
  deleteDashboard: (tripId: string, dashboardId: string) => Promise<void>;
  saveGroup: (dashboardId: string, group: Group) => Promise<void>;
  deleteGroup: (dashboardId: string, groupId: string) => Promise<void>;
  saveCard: (tripId: string, card: Card) => Promise<void>;
  deleteCard: (tripId: string, cardId: string) => Promise<void>;
  saveExpense: (tripId: string, expense: Expense) => Promise<void>;
  deleteExpense: (tripId: string, expenseId: string) => Promise<void>;
  saveReminder: (tripId: string, reminder: Reminder) => Promise<void>;
  deleteReminder: (tripId: string, reminderId: string) => Promise<void>;
  refresh: () => Promise<void>;
}

function upsertById<T extends { id: string }>(items: T[], item: T): T[] {
  const index = items.findIndex((x) => x.id === item.id);
  if (index === -1) return [...items, item];
  const next = [...items];
  next[index] = item;
  return next;
}

/**
 * Sync hook backed by Cloudflare Workers + D1 API.
 * Uses optimistic local state, a sequential write queue (preserving FK causal order),
 * and near real-time background polling (<10s) when the tab is active.
 */
export const useRealtimeSync = (): UseRealtimeSyncReturn => {
  const { user } = useAuth();
  const [state, setState] = useState<RealtimeSyncState>({
    trips: [],
    dashboards: [],
    groups: [],
    cards: [],
    expenses: [],
    reminders: [],
    accountSettings: null,
    isLoading: true,
    syncStatus: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'idle',
    error: null,
  });

  useEffect(() => {
    const onOffline = () => setState((prev) => ({ ...prev, syncStatus: 'offline' }));
    const onOnline = () => setState((prev) => ({ ...prev, syncStatus: 'idle' }));
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  const stateRef = useRef(state);
  stateRef.current = state;

  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());
  const pendingWritesRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchSnapshot = useCallback(async (isInitial = false) => {
    if (!user?.uid) return;
    if (!isInitial && pendingWritesRef.current > 0) return;

    try {
      const data = await api.sync();
      if (!mountedRef.current) return;
      // If a write started while the GET was in flight, avoid clobbering optimistic state
      if (!isInitial && pendingWritesRef.current > 0) return;

      setState({
        trips: data.trips,
        dashboards: data.dashboards,
        groups: data.groups,
        cards: data.cards,
        expenses: data.expenses,
        reminders: data.reminders,
        accountSettings: data.accountSettings,
        isLoading: false,
        syncStatus: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'idle',
        error: null,
      });
    } catch (err) {
      if (!mountedRef.current) return;
      const error = err instanceof Error ? err : new Error('Failed to sync with server');
      console.error('Sync error:', error);
      setState((prev) => ({
        ...prev,
        isLoading: false,
        syncStatus: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error',
        error,
      }));
    }
  }, [user?.uid]);

  useEffect(() => {
    if (!user?.uid) {
      setState({
        trips: [],
        dashboards: [],
        groups: [],
        cards: [],
        expenses: [],
        reminders: [],
        accountSettings: null,
        isLoading: false,
        syncStatus: 'idle',
        error: null,
      });
      return;
    }

    setState((prev) => ({ ...prev, isLoading: true }));
    fetchSnapshot(true);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchSnapshot(false);
      }
    }, SYNC_POLL_INTERVAL_MS);

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        fetchSnapshot(false);
      }
    };

    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [user?.uid, fetchSnapshot]);

  const enqueueWrite = useCallback(
    (task: () => Promise<void>): Promise<void> => {
      pendingWritesRef.current += 1;
      setState((prev) => ({ ...prev, syncStatus: 'syncing' }));
      const next = writeQueueRef.current
        .catch(() => {})
        .then(async () => {
          try {
            await task();
          } catch (error) {
            console.error('Write failed, resyncing from server:', error);
            if (mountedRef.current) {
              setState((prev) => ({
                ...prev,
                syncStatus: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error',
              }));
            }
            // Resync to recover true server state on failure
            await fetchSnapshot(true);
            throw error;
          } finally {
            pendingWritesRef.current = Math.max(0, pendingWritesRef.current - 1);
            if (mountedRef.current && pendingWritesRef.current === 0) {
              setState((prev) => ({
                ...prev,
                syncStatus:
                  typeof navigator !== 'undefined' && !navigator.onLine
                    ? 'offline'
                    : prev.syncStatus === 'error'
                      ? 'error'
                      : 'idle',
              }));
            }
          }
        });
      writeQueueRef.current = next.catch(() => {});
      return next;
    },
    [fetchSnapshot],
  );

  const saveTrip = useCallback(
    async (trip: Trip) => {
      if (!user?.uid) return;

      const normalized: Trip = {
        ...trip,
        ownerId:
          trip.ownerId && trip.ownerId !== 'current-user-will-be-set-in-sync'
            ? trip.ownerId
            : user.uid,
      };

      setState((prev) => ({
        ...prev,
        trips: upsertById(prev.trips, normalized),
      }));

      await enqueueWrite(async () => {
        await api.saveTrip(normalized);
      });
    },
    [user?.uid, enqueueWrite],
  );

  const deleteTrip = useCallback(
    async (tripId: string) => {
      const trip = stateRef.current.trips.find((t) => t.id === tripId);
      if (!trip) return;
      if (trip.ownerId !== user?.uid) {
        throw new Error('Only the owner can delete the trip');
      }

      setState((prev) => {
        const removedDashboardIds = new Set(
          prev.dashboards.filter((d) => d.tripId === tripId).map((d) => d.id),
        );
        return {
          ...prev,
          trips: prev.trips.filter((t) => t.id !== tripId),
          dashboards: prev.dashboards.filter((d) => d.tripId !== tripId),
          groups: prev.groups.filter((g) => !removedDashboardIds.has(g.dashboardId)),
          cards: prev.cards.filter((c) => !removedDashboardIds.has(c.dashboardId || '')),
          expenses: prev.expenses.filter((e) => e.tripId !== tripId),
          reminders: prev.reminders.filter((r) => r.tripId !== tripId),
        };
      });

      await enqueueWrite(async () => {
        await api.deleteTrip(tripId);
      });
    },
    [user?.uid, enqueueWrite],
  );

  const saveDashboard = useCallback(
    async (tripId: string, dashboard: Dashboard) => {
      const normalized: Dashboard = { ...dashboard, tripId };
      setState((prev) => ({
        ...prev,
        dashboards: upsertById(prev.dashboards, normalized),
      }));

      await enqueueWrite(async () => {
        await api.saveDashboard(tripId, normalized);
      });
    },
    [enqueueWrite],
  );

  const deleteDashboard = useCallback(
    async (tripId: string, dashboardId: string) => {
      const trip = stateRef.current.trips.find((t) => t.id === tripId);
      if (!trip) return;
      if (trip.ownerId !== user?.uid) {
        throw new Error('Only the owner can delete dashboards');
      }

      setState((prev) => ({
        ...prev,
        dashboards: prev.dashboards.filter((d) => d.id !== dashboardId),
        groups: prev.groups.filter((g) => g.dashboardId !== dashboardId),
        cards: prev.cards.filter((c) => c.dashboardId !== dashboardId),
      }));

      await enqueueWrite(async () => {
        await api.deleteDashboard(tripId, dashboardId);
      });
    },
    [user?.uid, enqueueWrite],
  );

  const saveGroup = useCallback(
    async (dashboardId: string, group: Group) => {
      const dashboard = stateRef.current.dashboards.find((d) => d.id === dashboardId);
      if (!dashboard) return;

      const normalized: Group = { ...group, dashboardId };
      setState((prev) => ({
        ...prev,
        groups: upsertById(prev.groups, normalized),
      }));

      await enqueueWrite(async () => {
        await api.saveGroup(dashboard.tripId, dashboardId, normalized);
      });
    },
    [enqueueWrite],
  );

  const deleteGroup = useCallback(
    async (dashboardId: string, groupId: string) => {
      const dashboard = stateRef.current.dashboards.find((d) => d.id === dashboardId);
      if (!dashboard) return;

      setState((prev) => ({
        ...prev,
        groups: prev.groups.filter((g) => g.id !== groupId),
      }));

      await enqueueWrite(async () => {
        await api.deleteGroup(dashboard.tripId, dashboardId, groupId);
      });
    },
    [enqueueWrite],
  );

  const saveCard = useCallback(
    async (tripId: string, card: Card) => {
      setState((prev) => ({
        ...prev,
        cards: upsertById(prev.cards, card),
      }));

      await enqueueWrite(async () => {
        await api.saveCard(tripId, card);
      });
    },
    [enqueueWrite],
  );

  const deleteCard = useCallback(
    async (tripId: string, cardId: string) => {
      setState((prev) => ({
        ...prev,
        cards: prev.cards.filter((c) => c.id !== cardId),
      }));

      await enqueueWrite(async () => {
        await api.deleteCard(tripId, cardId);
      });
    },
    [enqueueWrite],
  );

  const saveExpense = useCallback(
    async (tripId: string, expense: Expense) => {
      const normalized: Expense = { ...expense, tripId };
      setState((prev) => ({
        ...prev,
        expenses: upsertById(prev.expenses, normalized),
      }));

      await enqueueWrite(async () => {
        await api.saveExpense(tripId, normalized);
      });
    },
    [enqueueWrite],
  );

  const deleteExpense = useCallback(
    async (tripId: string, expenseId: string) => {
      setState((prev) => ({
        ...prev,
        expenses: prev.expenses.filter((e) => e.id !== expenseId),
      }));

      await enqueueWrite(async () => {
        await api.deleteExpense(tripId, expenseId);
      });
    },
    [enqueueWrite],
  );

  const saveReminder = useCallback(
    async (tripId: string, reminder: Reminder) => {
      const normalized: Reminder = { ...reminder, tripId };
      setState((prev) => ({
        ...prev,
        reminders: upsertById(prev.reminders, normalized),
      }));

      await enqueueWrite(async () => {
        await api.saveReminder(tripId, normalized);
      });
    },
    [enqueueWrite],
  );

  const deleteReminder = useCallback(
    async (tripId: string, reminderId: string) => {
      setState((prev) => ({
        ...prev,
        reminders: prev.reminders.filter((r) => r.id !== reminderId),
      }));

      await enqueueWrite(async () => {
        await api.deleteReminder(tripId, reminderId);
      });
    },
    [enqueueWrite],
  );

  const refresh = useCallback(async () => {
    await fetchSnapshot(true);
  }, [fetchSnapshot]);

  return {
    ...state,
    saveTrip,
    deleteTrip,
    saveDashboard,
    deleteDashboard,
    saveGroup,
    deleteGroup,
    saveCard,
    deleteCard,
    saveExpense,
    deleteExpense,
    saveReminder,
    deleteReminder,
    refresh,
  };
};
