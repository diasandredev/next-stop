import { errorJson, json, readJson } from '../http.ts';
import type { Env, SessionUser } from '../types.ts';

function parseJsonSafe<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function handleSyncRoutes(
  request: Request,
  url: URL,
  env: Env,
  user: SessionUser,
): Promise<Response | null> {
  const { pathname } = url;
  const method = request.method.toUpperCase();

  if (pathname === '/api/sync' && method === 'GET') {
    // 1. Fetch all trips owned by or shared with this user
    const tripsRes = await env.DB.prepare(
      `SELECT DISTINCT t.id, t.name, t.owner_id, t.start_date, t.end_date, t.archived
       FROM trips t
       LEFT JOIN trip_shares ts ON ts.trip_id = t.id
       WHERE t.owner_id = ? OR lower(ts.email) = lower(?)
       ORDER BY t.created_at ASC`,
    )
      .bind(user.uid, user.email)
      .all<{
        id: string;
        name: string;
        owner_id: string;
        start_date: string | null;
        end_date: string | null;
        archived: number;
      }>();

    // 2. Fetch account settings
    const settingsRow = await env.DB.prepare(
      `SELECT default_trip_id, timezone, custom_colors_json, recent_icons_json
       FROM account_settings
       WHERE user_id = ?
       LIMIT 1`,
    )
      .bind(user.uid)
      .first<{
        default_trip_id: string;
        timezone: string | null;
        custom_colors_json: string | null;
        recent_icons_json: string | null;
      }>();

    const accountSettings = settingsRow
      ? {
          defaultTripId: settingsRow.default_trip_id,
          ...(settingsRow.timezone ? { timezone: settingsRow.timezone } : {}),
          ...(settingsRow.custom_colors_json
            ? { customColors: parseJsonSafe<string[]>(settingsRow.custom_colors_json, []) }
            : {}),
          ...(settingsRow.recent_icons_json
            ? { recentIcons: parseJsonSafe<string[]>(settingsRow.recent_icons_json, []) }
            : {}),
        }
      : null;

    const tripRows = tripsRes.results ?? [];
    if (tripRows.length === 0) {
      return json({
        trips: [],
        dashboards: [],
        groups: [],
        cards: [],
        expenses: [],
        reminders: [],
        accountSettings,
      });
    }

    const tripIds = tripRows.map((t) => t.id);
    const placeholders = tripIds.map(() => '?').join(', ');

    const [sharesRes, dashboardsRes, groupsRes, cardsRes, expensesRes, remindersRes] = await env.DB.batch([
      env.DB.prepare(
        `SELECT trip_id, email, permission, added_at, added_by
         FROM trip_shares
         WHERE trip_id IN (${placeholders})`,
      ).bind(...tripIds),
      env.DB.prepare(
        `SELECT id, trip_id, name, days, start_date, background_color, accommodation_json, created_at
         FROM dashboards
         WHERE trip_id IN (${placeholders})`,
      ).bind(...tripIds),
      env.DB.prepare(
        `SELECT id, trip_id, dashboard_id, name, sort_order, created_at
         FROM groups
         WHERE trip_id IN (${placeholders})`,
      ).bind(...tripIds),
      env.DB.prepare(
        `SELECT id, trip_id, dashboard_id, title, icon, date, description, type, parent_id, option_id,
                sort_order, column_type, group_id, color, notes, completed, completed_at, time,
                cost, currency, created_at, created_by, last_edited_by, last_edited_at,
                location_json, checklist_json
         FROM cards
         WHERE trip_id IN (${placeholders})`,
      ).bind(...tripIds),
      env.DB.prepare(
        `SELECT id, trip_id, description, amount, currency, installments, start_date,
                payer_id, involved_user_ids_json, split_type, split_ratios_json, created_at, created_by
         FROM expenses
         WHERE trip_id IN (${placeholders})`,
      ).bind(...tripIds),
      env.DB.prepare(
        `SELECT id, trip_id, items_json, created_at, updated_at
         FROM reminders
         WHERE trip_id IN (${placeholders})`,
      ).bind(...tripIds),
    ]);

    const sharesByTrip = new Map<
      string,
      Array<{ email: string; permission: 'view' | 'edit'; addedAt: string; addedBy: string }>
    >();

    for (const s of (sharesRes.results ?? []) as Array<{
      trip_id: string;
      email: string;
      permission: 'view' | 'edit';
      added_at: string;
      added_by: string;
    }>) {
      const list = sharesByTrip.get(s.trip_id) ?? [];
      list.push({
        email: s.email,
        permission: s.permission,
        addedAt: s.added_at,
        addedBy: s.added_by,
      });
      sharesByTrip.set(s.trip_id, list);
    }

    const trips = tripRows.map((t) => ({
      id: t.id,
      name: t.name,
      ownerId: t.owner_id,
      sharedWith: sharesByTrip.get(t.id) ?? [],
      archived: Boolean(t.archived),
      ...(t.start_date ? { startDate: t.start_date } : {}),
      ...(t.end_date ? { endDate: t.end_date } : {}),
    }));

    const dashboards = (
      (dashboardsRes.results ?? []) as Array<{
        id: string;
        trip_id: string;
        name: string;
        days: number;
        start_date: string | null;
        background_color: string | null;
        accommodation_json: string | null;
        created_at: string | null;
      }>
    ).map((d) => ({
      id: d.id,
      tripId: d.trip_id,
      name: d.name,
      days: d.days,
      ...(d.start_date ? { startDate: d.start_date } : {}),
      ...(d.background_color ? { backgroundColor: d.background_color } : {}),
      ...(d.created_at ? { createdAt: d.created_at } : {}),
      ...(d.accommodation_json ? { accommodation: parseJsonSafe(d.accommodation_json, undefined) } : {}),
    }));

    const groups = (
      (groupsRes.results ?? []) as Array<{
        id: string;
        dashboard_id: string;
        name: string;
        sort_order: number | null;
        created_at: string;
      }>
    ).map((g) => ({
      id: g.id,
      dashboardId: g.dashboard_id,
      name: g.name,
      ...(g.sort_order !== null && g.sort_order !== undefined ? { order: g.sort_order } : {}),
      createdAt: g.created_at,
    }));

    const cards = (
      (cardsRes.results ?? []) as Array<{
        id: string;
        dashboard_id: string | null;
        title: string;
        icon: string | null;
        date: string | null;
        description: string | null;
        type: 'default' | 'options' | null;
        parent_id: string | null;
        option_id: string | null;
        sort_order: number | null;
        column_type: 'day' | 'extra' | null;
        group_id: string | null;
        color: string | null;
        notes: string | null;
        completed: number;
        completed_at: string | null;
        time: string | null;
        cost: number | null;
        currency: string | null;
        created_at: string;
        created_by: string | null;
        last_edited_by: string | null;
        last_edited_at: string | null;
        location_json: string | null;
        checklist_json: string | null;
      }>
    ).map((c) => ({
      id: c.id,
      title: c.title,
      ...(c.icon ? { icon: c.icon } : {}),
      ...(c.date ? { date: c.date } : {}),
      ...(c.description ? { description: c.description } : {}),
      ...(c.type ? { type: c.type } : {}),
      ...(c.parent_id ? { parentId: c.parent_id } : {}),
      ...(c.option_id ? { optionId: c.option_id } : {}),
      ...(c.sort_order !== null && c.sort_order !== undefined ? { order: c.sort_order } : {}),
      ...(c.column_type ? { columnType: c.column_type } : {}),
      ...(c.group_id ? { groupId: c.group_id } : {}),
      ...(c.color ? { color: c.color } : {}),
      ...(c.notes ? { notes: c.notes } : {}),
      completed: Boolean(c.completed),
      ...(c.completed_at ? { completedAt: c.completed_at } : {}),
      ...(c.time ? { time: c.time } : {}),
      ...(c.cost !== null && c.cost !== undefined ? { cost: c.cost } : {}),
      ...(c.currency ? { currency: c.currency } : {}),
      createdAt: c.created_at,
      ...(c.dashboard_id ? { dashboardId: c.dashboard_id } : {}),
      ...(c.created_by ? { createdBy: c.created_by } : {}),
      ...(c.last_edited_by ? { lastEditedBy: c.last_edited_by } : {}),
      ...(c.last_edited_at ? { lastEditedAt: c.last_edited_at } : {}),
      ...(c.location_json ? { location: parseJsonSafe(c.location_json, undefined) } : {}),
      ...(c.checklist_json ? { checklist: parseJsonSafe(c.checklist_json, undefined) } : {}),
    }));

    const expenses = (
      (expensesRes.results ?? []) as Array<{
        id: string;
        trip_id: string;
        description: string;
        amount: number;
        currency: string;
        installments: number;
        start_date: string;
        payer_id: string;
        involved_user_ids_json: string;
        split_type: 'equal' | 'percentage' | null;
        split_ratios_json: string | null;
        created_at: string;
        created_by: string;
      }>
    ).map((e) => ({
      id: e.id,
      tripId: e.trip_id,
      description: e.description,
      amount: e.amount,
      currency: e.currency,
      installments: e.installments,
      startDate: e.start_date,
      payerId: e.payer_id,
      involvedUserIds: parseJsonSafe<string[]>(e.involved_user_ids_json, []),
      ...(e.split_type ? { splitType: e.split_type } : {}),
      ...(e.split_ratios_json
        ? { splitRatios: parseJsonSafe<Record<string, number>>(e.split_ratios_json, {}) }
        : {}),
      createdAt: e.created_at,
      createdBy: e.created_by,
    }));

    const reminders = (
      (remindersRes.results ?? []) as Array<{
        id: string;
        trip_id: string;
        items_json: string;
        created_at: string;
        updated_at: string;
      }>
    ).map((r) => ({
      id: r.id,
      tripId: r.trip_id,
      items: parseJsonSafe(r.items_json, []),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    return json({
      trips,
      dashboards,
      groups,
      cards,
      expenses,
      reminders,
      accountSettings,
    });
  }

  if (pathname === '/api/account-settings' && method === 'PUT') {
    const body = await readJson<{
      defaultTripId?: string;
      timezone?: string;
      customColors?: string[];
      recentIcons?: string[];
    }>(request);
    if (!body) return errorJson('Invalid JSON payload', 400);

    await env.DB.prepare(
      `INSERT INTO account_settings (user_id, default_trip_id, timezone, custom_colors_json, recent_icons_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         default_trip_id = excluded.default_trip_id,
         timezone = excluded.timezone,
         custom_colors_json = excluded.custom_colors_json,
         recent_icons_json = excluded.recent_icons_json,
         updated_at = excluded.updated_at`,
    )
      .bind(
        user.uid,
        String(body.defaultTripId ?? ''),
        body.timezone ? String(body.timezone) : null,
        body.customColors ? JSON.stringify(body.customColors) : null,
        body.recentIcons ? JSON.stringify(body.recentIcons) : null,
        Date.now(),
      )
      .run();

    return json({ ok: true });
  }

  return null;
}
