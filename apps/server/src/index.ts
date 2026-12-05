import { cleanupExpiredAuth, getSessionUser, handleAuthRoutes } from './auth.ts';
import { errorJson, isAllowedOrigin, json } from './http.ts';
import { handleSyncRoutes } from './routes/sync.ts';
import { handleTripRoutes } from './routes/trips.ts';
import type { Env } from './types.ts';

export default {
  async fetch(request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    // Health check
    if (url.pathname === '/api/health' && request.method === 'GET') {
      return json({ ok: true });
    }

    // All API routes
    if (url.pathname.startsWith('/api/')) {
      try {
        // 1. Better Auth routes (/api/auth/*) — Better Auth handles its own CSRF/origin checks
        const authResponse = await handleAuthRoutes(request, url, env);
        if (authResponse) return authResponse;

        // 2. CSRF origin check for app mutation routes
        if (!isAllowedOrigin(request, env.BETTER_AUTH_URL)) {
          return errorJson('Origin not allowed', 403);
        }

        // 3. Authenticated app routes
        const user = await getSessionUser(request, env);
        if (!user) {
          return errorJson('Unauthorized', 401, 'auth/unauthorized');
        }

        const syncResponse = await handleSyncRoutes(request, url, env, user);
        if (syncResponse) return syncResponse;

        const tripResponse = await handleTripRoutes(request, url, env, user);
        if (tripResponse) return tripResponse;

        return errorJson('Not found', 404);
      } catch (error) {
        console.error('Unhandled API error:', error);
        return errorJson('Internal server error', 500);
      }
    }

    // Serve static frontend assets (Vite SPA) when deployed with Workers Assets
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return errorJson('Not found', 404);
  },

  async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(cleanupExpiredAuth(env.DB));
  },
};
