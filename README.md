<div align="center">
  <img src="apps/web/public/favicon.svg" alt="Next Stop Logo" width="120" />
  <h1>Next Stop</h1>
  <p>A travel planning app combining daily Kanban itineraries, interactive maps, shared expenses, reminders, and offline-first sync — powered by Cloudflare Workers &amp; D1.</p>
</div>

---

## Features

### ✈️ Trip & Itinerary Management
- **Active & Archived Trips**: Organize upcoming trips and archive past ones without losing itineraries, maps, or expenses.
- **Multi-City Dashboards**: Split a trip into multiple cities/phases with custom dates, colors, and linked accommodations.
- **Smooth Kanban Drag & Drop**: Reorder activities across days, groups, and branching *Options* with live ghost placeholders.
- **Day Productivity**: Quick completion checkboxes, checklist progress bars, card duplication, daily cost totals, one-click sort by time, and Undo toasts.
- **Command Palette (`⌘K` / `Ctrl+K`)**: Search activities, switch trips, navigate pages, or toggle themes from anywhere.

### 🗺️ Maps & Routes
- **Interactive Trip Map**: Visualize stops, daily routes, and accommodations using MapLibre GL.
- **Google Maps Integration**: Search places with autocomplete and launch one-click or custom multi-stop routes in Google Maps.

### 💰 Expenses, Reminders & Export
- **Shared Expenses**: Track trip expenses with multi-currency support, installments, and automatic monthly balance settlement.
- **Trip Reminders**: Lightweight text & checklist notes linked directly to itinerary cards.
- **PDF Export**: Download a clean printable itinerary report for offline backup.

### ☁️ Cloudflare Edge & Offline-First PWA
- **Cloudflare Workers + D1 (SQLite)**: Single-domain deployment serving the React SPA and `/api/*` from the edge.
- **Better Auth**: Email/password (Web Crypto PBKDF2-SHA256) and Google OAuth with `HttpOnly` secure cookies.
- **Offline Cache & PWA**: IndexedDB persistence + installable Progressive Web App.

---

## Architecture

```text
next-stop/
├── apps/
│   ├── web/        # React 18 + Vite + TypeScript + Tailwind + Shadcn/ui + PWA
│   └── server/     # Pure Cloudflare Worker + D1 SQL + Better Auth
└── package.json    # Bun workspaces
```

---

## Getting Started

### Prerequisites
- [Bun](https://bun.sh/) (v1.1+)
- A Cloudflare account (free tier supported) for production deploys

### Local Development

1. **Clone & install dependencies:**
   ```bash
   git clone https://github.com/diasandredev/next-stop.git
   cd next-stop
   bun install
   ```

2. **Configure environment files:**
   - Copy `.env.example` to `.env` (add `VITE_GOOGLE_MAPS_API_KEY` for Places autocomplete).
   - Copy `apps/server/.dev.vars.example` to `apps/server/.dev.vars` (optional: add Google OAuth credentials).

3. **Apply local D1 migrations:**
   ```bash
   bun run migrations:local
   ```

4. **Run backend & frontend (two terminals):**
   ```bash
   bun run dev:server   # Worker + local D1 on http://127.0.0.1:8787
   bun run dev:web      # Vite on http://localhost:8080 (proxies /api -> 8787)
   ```

5. Open `http://localhost:8080`.

---

## Deployment (Cloudflare Workers + D1)

1. Authenticate Wrangler and create your D1 database:
   ```bash
   bunx wrangler login
   cd apps/server && bunx wrangler d1 create next-stop
   ```
2. Update `account_id` and `database_id` in `apps/server/wrangler.jsonc`.
3. Apply remote migrations and configure secrets:
   ```bash
   bun run migrations:remote
   cd apps/server
   bunx wrangler secret put BETTER_AUTH_SECRET
   bunx wrangler secret put BETTER_AUTH_URL
   # Optional for Google Login:
   bunx wrangler secret put GOOGLE_CLIENT_ID
   bunx wrangler secret put GOOGLE_CLIENT_SECRET
   ```
4. Build and deploy frontend + Worker together:
   ```bash
   bun run deploy
   ```

---

## Tech Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Shadcn/ui, `@dnd-kit`, MapLibre GL, `cmdk`, `idb`, `jspdf`
- **Backend**: Cloudflare Workers, Cloudflare D1 (raw SQL), Better Auth (`kysely-d1`)
- **Runtime**: Bun workspaces

## License

This project is licensed under the MIT License.
