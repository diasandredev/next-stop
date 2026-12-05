import type { PermissionLevel, SessionUser } from './types.ts';

export async function getTripPermission(
  db: D1Database,
  tripId: string,
  user: SessionUser,
): Promise<PermissionLevel> {
  const row = await db
    .prepare(
      `SELECT t.owner_id, ts.permission
       FROM trips t
       LEFT JOIN trip_shares ts
         ON ts.trip_id = t.id AND lower(ts.email) = lower(?)
       WHERE t.id = ?
       LIMIT 1`,
    )
    .bind(user.email, tripId)
    .first<{ owner_id: string; permission: 'view' | 'edit' | null }>();

  if (!row) return 'none';
  if (row.owner_id === user.uid) return 'owner';
  if (row.permission === 'edit') return 'edit';
  if (row.permission === 'view') return 'view';
  return 'none';
}

export function canView(level: PermissionLevel): boolean {
  return level === 'owner' || level === 'edit' || level === 'view';
}

export function canEdit(level: PermissionLevel): boolean {
  return level === 'owner' || level === 'edit';
}
