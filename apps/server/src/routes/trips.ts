import { errorJson, json, readJson } from '../http.ts';
import { canEdit, getTripPermission } from '../permissions.ts';
import type { Env, SessionUser } from '../types.ts';

const dec = (segment: string) => decodeURIComponent(segment);

export async function handleTripRoutes(
  request: Request,
  url: URL,
  env: Env,
  user: SessionUser,
): Promise<Response | null> {
  const parts = url.pathname.split('/').filter(Boolean);
  // Expect /api/trips/...
  if (parts[0] !== 'api' || parts[1] !== 'trips' || parts.length < 3) {
    return null;
  }

  const method = request.method.toUpperCase();
  const tripId = dec(parts[2]);

  // PUT /api/trips/:tripId (create or update)
  if (parts.length === 3 && method === 'PUT') {
    const body = await readJson<{
      name?: string;
      startDate?: string;
      endDate?: string;
      archived?: boolean;
      sharedWith?: Array<{
        email: string;
        permission: 'view' | 'edit';
        addedAt?: string;
        addedBy?: string;
      }>;
    }>(request);
    if (!body) return errorJson('Invalid JSON payload', 400);

    const existing = await env.DB.prepare('SELECT id, owner_id FROM trips WHERE id = ? LIMIT 1')
      .bind(tripId)
      .first<{ id: string; owner_id: string }>();

    const now = Date.now();
    const statements: D1PreparedStatement[] = [];

    if (existing) {
      const perm = await getTripPermission(env.DB, tripId, user);
      if (!canEdit(perm)) {
        return errorJson('Forbidden', 403);
      }

      statements.push(
        env.DB.prepare(
          `UPDATE trips
           SET name = ?, start_date = ?, end_date = ?, archived = ?, updated_at = ?
           WHERE id = ?`,
        ).bind(
          String(body.name ?? 'Untitled Trip'),
          body.startDate ?? null,
          body.endDate ?? null,
          body.archived ? 1 : 0,
          now,
          tripId,
        ),
      );
    } else {
      statements.push(
        env.DB.prepare(
          `INSERT INTO trips (id, name, owner_id, start_date, end_date, archived, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(
          tripId,
          String(body.name ?? 'Untitled Trip'),
          user.uid,
          body.startDate ?? null,
          body.endDate ?? null,
          body.archived ? 1 : 0,
          now,
          now,
        ),
      );
    }

    // Sync trip_shares if provided
    if (Array.isArray(body.sharedWith)) {
      statements.push(env.DB.prepare('DELETE FROM trip_shares WHERE trip_id = ?').bind(tripId));
      const seen = new Set<string>();
      for (const share of body.sharedWith) {
        const email = String(share.email ?? '').trim().toLowerCase();
        if (!email || seen.has(email)) continue;
        seen.add(email);
        const permission = share.permission === 'edit' ? 'edit' : 'view';
        statements.push(
          env.DB.prepare(
            `INSERT INTO trip_shares (trip_id, email, permission, added_at, added_by)
             VALUES (?, ?, ?, ?, ?)`,
          ).bind(
            tripId,
            email,
            permission,
            share.addedAt ?? new Date().toISOString(),
            share.addedBy ?? user.email,
          ),
        );
      }
    }

    await env.DB.batch(statements);
    return json({ ok: true, id: tripId });
  }

  // DELETE /api/trips/:tripId (owner only; cascades everything)
  if (parts.length === 3 && method === 'DELETE') {
    const perm = await getTripPermission(env.DB, tripId, user);
    if (perm !== 'owner') {
      return errorJson('Only the owner can delete the trip', 403);
    }

    await env.DB.prepare('DELETE FROM trips WHERE id = ?').bind(tripId).run();
    return json({ ok: true });
  }

  // Sub-resources: /api/trips/:tripId/:resource/:resourceId
  const resource = parts[3];

  // Dashboards: /api/trips/:tripId/dashboards/:dashboardId
  if (resource === 'dashboards' && parts.length === 5) {
    const dashboardId = dec(parts[4]);

    if (method === 'PUT') {
      const perm = await getTripPermission(env.DB, tripId, user);
      if (!canEdit(perm)) return errorJson('Forbidden', 403);

      const body = await readJson<{
        name?: string;
        days?: number;
        startDate?: string;
        backgroundColor?: string;
        createdAt?: string;
        accommodation?: unknown;
      }>(request);
      if (!body) return errorJson('Invalid JSON payload', 400);

      await env.DB.prepare(
        `INSERT INTO dashboards (id, trip_id, name, days, start_date, background_color, accommodation_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           days = excluded.days,
           start_date = excluded.start_date,
           background_color = excluded.background_color,
           accommodation_json = excluded.accommodation_json,
           updated_at = excluded.updated_at`,
      )
        .bind(
          dashboardId,
          tripId,
          String(body.name ?? 'Itinerary'),
          typeof body.days === 'number' ? body.days : 7,
          body.startDate ?? null,
          body.backgroundColor ?? null,
          body.accommodation ? JSON.stringify(body.accommodation) : null,
          body.createdAt ?? new Date().toISOString(),
          Date.now(),
        )
        .run();

      return json({ ok: true, id: dashboardId });
    }

    if (method === 'DELETE') {
      const perm = await getTripPermission(env.DB, tripId, user);
      if (perm !== 'owner') {
        return errorJson('Only the owner can delete dashboards', 403);
      }

      await env.DB.prepare('DELETE FROM dashboards WHERE id = ? AND trip_id = ?')
        .bind(dashboardId, tripId)
        .run();
      return json({ ok: true });
    }
  }

  // Groups: /api/trips/:tripId/dashboards/:dashboardId/groups/:groupId
  if (resource === 'dashboards' && parts.length === 7 && parts[5] === 'groups') {
    const dashboardId = dec(parts[4]);
    const groupId = dec(parts[6]);
    const perm = await getTripPermission(env.DB, tripId, user);
    if (!canEdit(perm)) return errorJson('Forbidden', 403);

    if (method === 'PUT') {
      const body = await readJson<{
        name?: string;
        order?: number;
        createdAt?: string;
      }>(request);
      if (!body) return errorJson('Invalid JSON payload', 400);

      await env.DB.prepare(
        `INSERT INTO groups (id, trip_id, dashboard_id, name, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           sort_order = excluded.sort_order,
           updated_at = excluded.updated_at`,
      )
        .bind(
          groupId,
          tripId,
          dashboardId,
          String(body.name ?? 'Group'),
          typeof body.order === 'number' ? body.order : null,
          body.createdAt ?? new Date().toISOString(),
          Date.now(),
        )
        .run();

      return json({ ok: true, id: groupId });
    }

    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM groups WHERE id = ? AND trip_id = ? AND dashboard_id = ?')
        .bind(groupId, tripId, dashboardId)
        .run();
      return json({ ok: true });
    }
  }

  // Cards: /api/trips/:tripId/cards/:cardId
  if (resource === 'cards' && parts.length === 5) {
    const cardId = dec(parts[4]);
    const perm = await getTripPermission(env.DB, tripId, user);
    if (!canEdit(perm)) return errorJson('Forbidden', 403);

    if (method === 'PUT') {
      const body = await readJson<Record<string, unknown>>(request);
      if (!body) return errorJson('Invalid JSON payload', 400);

      await env.DB.prepare(
        `INSERT INTO cards (
           id, trip_id, dashboard_id, title, icon, date, description, type, parent_id, option_id,
           sort_order, column_type, group_id, color, notes, completed, completed_at, time,
           cost, currency, created_at, created_by, last_edited_by, last_edited_at,
           location_json, checklist_json, updated_at
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           dashboard_id = excluded.dashboard_id,
           title = excluded.title,
           icon = excluded.icon,
           date = excluded.date,
           description = excluded.description,
           type = excluded.type,
           parent_id = excluded.parent_id,
           option_id = excluded.option_id,
           sort_order = excluded.sort_order,
           column_type = excluded.column_type,
           group_id = excluded.group_id,
           color = excluded.color,
           notes = excluded.notes,
           completed = excluded.completed,
           completed_at = excluded.completed_at,
           time = excluded.time,
           cost = excluded.cost,
           currency = excluded.currency,
           created_by = excluded.created_by,
           last_edited_by = excluded.last_edited_by,
           last_edited_at = excluded.last_edited_at,
           location_json = excluded.location_json,
           checklist_json = excluded.checklist_json,
           updated_at = excluded.updated_at`,
      )
        .bind(
          cardId,
          tripId,
          (body.dashboardId as string | undefined) ?? null,
          String(body.title ?? ''),
          (body.icon as string | undefined) ?? null,
          (body.date as string | undefined) ?? null,
          (body.description as string | undefined) ?? null,
          (body.type as string | undefined) ?? null,
          (body.parentId as string | undefined) ?? null,
          (body.optionId as string | undefined) ?? null,
          typeof body.order === 'number' ? body.order : null,
          (body.columnType as string | undefined) ?? null,
          (body.groupId as string | undefined) ?? null,
          (body.color as string | undefined) ?? null,
          (body.notes as string | undefined) ?? null,
          body.completed ? 1 : 0,
          (body.completedAt as string | undefined) ?? null,
          (body.time as string | undefined) ?? null,
          typeof body.cost === 'number' ? body.cost : null,
          (body.currency as string | undefined) ?? null,
          (body.createdAt as string | undefined) ?? new Date().toISOString(),
          (body.createdBy as string | undefined) ?? null,
          (body.lastEditedBy as string | undefined) ?? null,
          (body.lastEditedAt as string | undefined) ?? null,
          body.location ? JSON.stringify(body.location) : null,
          body.checklist ? JSON.stringify(body.checklist) : null,
          Date.now(),
        )
        .run();

      return json({ ok: true, id: cardId });
    }

    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM cards WHERE id = ? AND trip_id = ?')
        .bind(cardId, tripId)
        .run();
      return json({ ok: true });
    }
  }

  // Expenses: /api/trips/:tripId/expenses/:expenseId
  if (resource === 'expenses' && parts.length === 5) {
    const expenseId = dec(parts[4]);
    const perm = await getTripPermission(env.DB, tripId, user);
    if (!canEdit(perm)) return errorJson('Forbidden', 403);

    if (method === 'PUT') {
      const body = await readJson<Record<string, unknown>>(request);
      if (!body) return errorJson('Invalid JSON payload', 400);

      await env.DB.prepare(
        `INSERT INTO expenses (
           id, trip_id, description, amount, currency, installments, start_date,
           payer_id, involved_user_ids_json, split_type, split_ratios_json,
           created_at, created_by, updated_at
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           description = excluded.description,
           amount = excluded.amount,
           currency = excluded.currency,
           installments = excluded.installments,
           start_date = excluded.start_date,
           payer_id = excluded.payer_id,
           involved_user_ids_json = excluded.involved_user_ids_json,
           split_type = excluded.split_type,
           split_ratios_json = excluded.split_ratios_json,
           updated_at = excluded.updated_at`,
      )
        .bind(
          expenseId,
          tripId,
          String(body.description ?? ''),
          Number(body.amount ?? 0),
          String(body.currency ?? 'BRL'),
          Number(body.installments ?? 1),
          String(body.startDate ?? ''),
          String(body.payerId ?? ''),
          JSON.stringify(Array.isArray(body.involvedUserIds) ? body.involvedUserIds : []),
          (body.splitType as string | undefined) ?? null,
          body.splitRatios ? JSON.stringify(body.splitRatios) : null,
          (body.createdAt as string | undefined) ?? new Date().toISOString(),
          String(body.createdBy ?? user.email),
          Date.now(),
        )
        .run();

      return json({ ok: true, id: expenseId });
    }

    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM expenses WHERE id = ? AND trip_id = ?')
        .bind(expenseId, tripId)
        .run();
      return json({ ok: true });
    }
  }

  // Reminders: /api/trips/:tripId/reminders/:reminderId
  if (resource === 'reminders' && parts.length === 5) {
    const reminderId = dec(parts[4]);
    const perm = await getTripPermission(env.DB, tripId, user);
    if (!canEdit(perm)) return errorJson('Forbidden', 403);

    if (method === 'PUT') {
      const body = await readJson<Record<string, unknown>>(request);
      if (!body) return errorJson('Invalid JSON payload', 400);

      const nowIso = new Date().toISOString();
      await env.DB.prepare(
        `INSERT INTO reminders (id, trip_id, items_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           items_json = excluded.items_json,
           updated_at = excluded.updated_at`,
      )
        .bind(
          reminderId,
          tripId,
          JSON.stringify(Array.isArray(body.items) ? body.items : []),
          (body.createdAt as string | undefined) ?? nowIso,
          (body.updatedAt as string | undefined) ?? nowIso,
        )
        .run();

      return json({ ok: true, id: reminderId });
    }

    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM reminders WHERE id = ? AND trip_id = ?')
        .bind(reminderId, tripId)
        .run();
      return json({ ok: true });
    }
  }

  return null;
}
