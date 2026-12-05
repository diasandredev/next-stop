import { betterAuth } from 'better-auth';
import { D1Dialect } from 'kysely-d1';
import { json } from './http.ts';
import type { Env, SessionUser } from './types.ts';

export function isGoogleConfigured(env: Env): boolean {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

export function createAuth(env: Env, request: Request) {
  const requestOrigin = new URL(request.url).origin;
  const baseURL = (env.BETTER_AUTH_URL || requestOrigin).replace(/\/+$/, '');
  const trustedOrigins = Array.from(new Set([requestOrigin, baseURL]));

  return betterAuth({
    database: {
      dialect: new D1Dialect({ database: env.DB }),
      type: 'sqlite',
    },
    secret: env.BETTER_AUTH_SECRET || 'dev-only-insecure-secret-change-in-production',
    baseURL,
    trustedOrigins,
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 6,
    },
    ...(isGoogleConfigured(env)
      ? {
          socialProviders: {
            google: {
              clientId: env.GOOGLE_CLIENT_ID!,
              clientSecret: env.GOOGLE_CLIENT_SECRET!,
            },
          },
        }
      : {}),
    advanced: {
      ipAddress: {
        ipAddressHeaders: ['cf-connecting-ip'],
      },
    },
  });
}

export async function getSessionUser(request: Request, env: Env): Promise<SessionUser | null> {
  const auth = createAuth(env, request);
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) return null;

  return {
    uid: session.user.id,
    email: session.user.email,
    displayName: session.user.name ?? null,
    photoURL: session.user.image ?? null,
  };
}

export async function handleAuthRoutes(
  request: Request,
  url: URL,
  env: Env,
): Promise<Response | null> {
  if (url.pathname === '/api/auth/providers' && request.method.toUpperCase() === 'GET') {
    return json({
      google: isGoogleConfigured(env),
    });
  }

  if (url.pathname.startsWith('/api/auth/')) {
    const auth = createAuth(env, request);
    return auth.handler(request);
  }

  return null;
}

export async function cleanupExpiredAuth(db: D1Database): Promise<void> {
  const nowIso = new Date().toISOString();
  await db.batch([
    db.prepare('DELETE FROM session WHERE expiresAt <= ?').bind(nowIso),
    db.prepare('DELETE FROM verification WHERE expiresAt <= ?').bind(nowIso),
  ]);
}
