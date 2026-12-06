# AGENTS.md: AI Collaboration Guide

This document provides essential context for AI models interacting with the **Next Stop** monorepo (**React + TypeScript + Cloudflare Workers + D1 + Better Auth + Bun**).

## 1. Project Overview & Purpose

*   **Primary Goal:** "Next Stop" is a travel planning application combining a Kanban board for itinerary management with interactive maps, expenses, reminders, and cloud synchronization.
*   **Business Domain:** Travel Technology, Productivity, Trip Planning.

## 2. Core Technologies & Stack

*   **Runtime & Package Manager:** Bun workspaces (`apps/web`, `apps/server`).
*   **Frontend (`apps/web`):** React 18 (Vite + PWA), TypeScript, Tailwind CSS (v3.4), Shadcn/ui (Radix UI), `lucide-react`, `@dnd-kit/core`, `maplibre-gl` + `react-map-gl`, `date-fns`, `sonner`, `cmdk`, `idb` (IndexedDB offline cache), `better-auth/react`.
*   **Backend (`apps/server`):** Pure **Cloudflare Worker** (no framework bloat) + **Cloudflare D1 (SQLite)** with raw SQL + **Better Auth** (`kysely-d1` dialect, PBKDF2-SHA256 via Web Crypto, Google OAuth).
*   **Hosting & Deploy:** Single-domain deployment via **Cloudflare Workers with Static Assets** (`wrangler deploy` serves `apps/web/dist` and routes `/api/*` to the Worker).

## 3. Architectural Patterns

*   **Monorepo Structure:**
    *   `apps/web/src/components`: Shared UI and feature components (`ui/` holds Shadcn primitives).
    *   `apps/web/src/hooks/kanban`: Core business logic and optimistic sync (`useRealtimeSync.ts`, `useKanbanData.ts`, `useCardOperations.ts`, etc.).
    *   `apps/web/src/contexts`: `AuthContext.tsx` (Better Auth client) and `KanbanProvider.tsx`.
    *   `apps/web/src/lib`: `api.ts` (typed HTTP client), `authClient.ts`, `utils.ts`.
    *   `apps/server/src`: `index.ts` (router, security headers, cron), `auth.ts` (Better Auth + PBKDF2), `permissions.ts`, `routes/sync.ts`, `routes/trips.ts`.
    *   `apps/server/migrations`: Ordered D1 SQL migrations (`0001_initial.sql`, `0002_trip_archived.sql`, ...).
*   **Data Sync Strategy:** Optimistic local state + sequential write queue in `useRealtimeSync.ts` + background polling (`GET /api/sync` every 10s while visible + on focus) + IndexedDB persistence.

## 4. Coding Conventions & Style Guide

*   **TypeScript:** `apps/server` uses `strict: true`; `apps/web` has loose strictness (`strictNullChecks: false`) — prefer strict types for new files.
*   **Styling:** Tailwind CSS utility classes + `cn()`. Reuse `apps/web/src/components/ui` primitives. Use `@/` path alias in `apps/web`.
*   **Security:**
    *   Never put backend secrets in `wrangler.jsonc` or `VITE_*` variables — always use `wrangler secret put` (and `.dev.vars` locally).
    *   Always use parameterized D1 `.bind(...)` queries.
    *   Enforce trip permissions (`owner` / `edit` / `view`) server-side in `permissions.ts`.

## 5. Scripts & Workflow (from repo root)

*   `bun run dev:server`: Runs local Cloudflare Worker + local D1 (`http://127.0.0.1:8787`).
*   `bun run dev:web`: Runs Vite dev server (`http://localhost:8080`, proxies `/api` to `8787`).
*   `bun run build`: Builds `apps/web`.
*   `bun run typecheck`: Typechecks `apps/server`.
*   `bun run test`: Runs Vitest in `apps/web`.
*   `bun run migrations:local` / `bun run migrations:remote`: Applies D1 SQL migrations.
*   `bun run deploy`: Builds frontend and deploys Worker + Static Assets to Cloudflare.
