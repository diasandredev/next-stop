import type { AccountSettings, Card, Dashboard, Reminder, Trip } from '@/types/kanban';
import type { Group } from '@/types/group';
import type { Expense } from '@/types/finance';

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') ?? '';

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    let code: string | undefined;
    try {
      const data = (await res.json()) as { error?: string; code?: string };
      if (data.error) message = data.error;
      if (data.code) code = data.code;
    } catch {
      // ignore non-JSON error body
    }
    throw new ApiError(message, res.status, code);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}

export interface SyncPayload {
  trips: Trip[];
  dashboards: Dashboard[];
  groups: Group[];
  cards: Card[];
  expenses: Expense[];
  reminders: Reminder[];
  accountSettings: AccountSettings | null;
}

const enc = (id: string) => encodeURIComponent(id);

export const api = {
  // Auth providers
  authProviders: () => request<{ google: boolean }>('/api/auth/providers'),

  // Sync & Settings
  sync: () => request<SyncPayload>('/api/sync'),

  saveAccountSettings: (settings: AccountSettings) =>
    request<{ ok: boolean }>('/api/account-settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),

  // Trips
  saveTrip: (trip: Trip) =>
    request<{ ok: boolean; id: string }>(`/api/trips/${enc(trip.id)}`, {
      method: 'PUT',
      body: JSON.stringify(trip),
    }),

  deleteTrip: (tripId: string) =>
    request<{ ok: boolean }>(`/api/trips/${enc(tripId)}`, {
      method: 'DELETE',
    }),

  // Dashboards
  saveDashboard: (tripId: string, dashboard: Dashboard) =>
    request<{ ok: boolean; id: string }>(
      `/api/trips/${enc(tripId)}/dashboards/${enc(dashboard.id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(dashboard),
      },
    ),

  deleteDashboard: (tripId: string, dashboardId: string) =>
    request<{ ok: boolean }>(
      `/api/trips/${enc(tripId)}/dashboards/${enc(dashboardId)}`,
      {
        method: 'DELETE',
      },
    ),

  // Groups
  saveGroup: (tripId: string, dashboardId: string, group: Group) =>
    request<{ ok: boolean; id: string }>(
      `/api/trips/${enc(tripId)}/dashboards/${enc(dashboardId)}/groups/${enc(group.id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(group),
      },
    ),

  deleteGroup: (tripId: string, dashboardId: string, groupId: string) =>
    request<{ ok: boolean }>(
      `/api/trips/${enc(tripId)}/dashboards/${enc(dashboardId)}/groups/${enc(groupId)}`,
      {
        method: 'DELETE',
      },
    ),

  // Cards
  saveCard: (tripId: string, card: Card) =>
    request<{ ok: boolean; id: string }>(
      `/api/trips/${enc(tripId)}/cards/${enc(card.id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(card),
      },
    ),

  deleteCard: (tripId: string, cardId: string) =>
    request<{ ok: boolean }>(`/api/trips/${enc(tripId)}/cards/${enc(cardId)}`, {
      method: 'DELETE',
    }),

  // Expenses
  saveExpense: (tripId: string, expense: Expense) =>
    request<{ ok: boolean; id: string }>(
      `/api/trips/${enc(tripId)}/expenses/${enc(expense.id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(expense),
      },
    ),

  deleteExpense: (tripId: string, expenseId: string) =>
    request<{ ok: boolean }>(`/api/trips/${enc(tripId)}/expenses/${enc(expenseId)}`, {
      method: 'DELETE',
    }),

  // Reminders
  saveReminder: (tripId: string, reminder: Reminder) =>
    request<{ ok: boolean; id: string }>(
      `/api/trips/${enc(tripId)}/reminders/${enc(reminder.id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(reminder),
      },
    ),

  deleteReminder: (tripId: string, reminderId: string) =>
    request<{ ok: boolean }>(`/api/trips/${enc(tripId)}/reminders/${enc(reminderId)}`, {
      method: 'DELETE',
    }),
};
