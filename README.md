<h1 align="center"><img src="public/pickupnews-mark.svg" width="36" height="36" align="absmiddle" /> PickUpNews</h1>

<p align="center"><b>Your RSS feeds, one calm place to read.</b><br>
Aggregate all your favorite RSS feeds and read the news in a single elegant, intuitive interface — chronological or grouped by site, with saved articles, notifications and an installable offline PWA.</p>

<p align="center">
  <a href="https://www.faber04.com/app/pick-up-news/"><img src="https://img.shields.io/badge/Live_Demo-0ea5e9?style=for-the-badge" alt="Live demo"></a>
  <a href="https://github.com/Faber04/com.faber04.app.pick-up-news"><img src="https://img.shields.io/badge/GitHub-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub"></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-3.4.0-0ea5e9" alt="version">
  <img src="https://img.shields.io/badge/PWA-installable-22c55e" alt="PWA">
  <img src="https://img.shields.io/badge/license-MIT-fbbf24" alt="license">
  <img src="https://img.shields.io/badge/EN_%2F_IT-i18n-8b5cf6" alt="i18n">
</p>

---

## The reader

| | | | |
|---|---|---|---|
| **Read** | **Organize** | **Save & share** | **Stay notified** |
| Home lists every article chronologically or grouped by site/category, with instant search over title, source and description. Full article in a clean modal. | Add feeds by website URL — RSS 2.0, Atom and JSON Feed are auto-detected. Reorder with drag & drop, tag with categories, import/export everything as `.json`. | Bookmark articles to the Saved section; share via device sheet, copy link, Facebook or X. | In-app notification center plus native browser push on new articles. Installable PWA works offline. |

### Design

iOS-native design system: **light/dark theme** (persisted), sticky bottom tab bar on mobile with desktop header on larger screens, splash screen until the first load completes, empty / error / loading states on every screen, **IT/EN i18n** with persistent language selection.

---

## RSS fetching — CORS architecture

Feeds are read directly from the browser through a 2-level proxy chain; each call is protected by a **10-second timeout** (`AbortController`) and items are always sorted by descending date.

| Level | Service | Method | Item limit |
|-------|---------|--------|------------|
| 1st (primary) | Self-hosted Cloudflare Worker (`workers/cors-proxy.js`) | Raw XML → parsed with the native `DOMParser` | All feed items |
| 2nd (fallback) | [rss2json.com](https://rss2json.com) | Pre-parsed JSON | Max 10 items (free tier) |

New articles are detected by GUID comparison against `localStorage` and can fire in-app and browser notifications (click deep-links to the article).

---

## Quick start

```bash
git clone https://github.com/Faber04/com.faber04.app.pick-up-news.git
cd com.faber04.app.pick-up-news
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
npm run deploy     # build + FTP publish (needs INTERNAL/.ftp.env)
```

Production is served under a subfolder: `https://www.faber04.com/app/pick-up-news/`. FTP credentials live in `INTERNAL/.ftp.env` (gitignored, never committed) — copy `ftp.env.example` and fill `FTP_USER`, `FTP_PASS`, `FTP_HOST`, `FTP_BASE`. `npm run deploy` removes stale files on the server, including outdated hashed assets.

---

## Tech stack

<p align="center">
  <img src="https://img.shields.io/badge/React_18-61dafb?logo=react&logoColor=black" alt="React">
  <img src="https://img.shields.io/badge/TypeScript_5-3178c6?logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Vite_4-646cff?logo=vite&logoColor=white" alt="Vite">
  <img src="https://img.shields.io/badge/Tailwind_3-38bdf8?logo=tailwindcss&logoColor=white" alt="Tailwind">
  <img src="https://img.shields.io/badge/PWA-Workbox_6-22c55e" alt="PWA + Workbox">
  <img src="https://img.shields.io/badge/React_Router_7-ff6b6b" alt="React Router">
</p>

shadcn/ui-style primitives on Radix (Slot, Accordion) with `class-variance-authority`, `clsx`, `tailwind-merge`. Custom browser-native XML parser for RSS/Atom — no RSS library. State: React hooks + localStorage.

## Project structure

```text
src/
  components/          # Header, NewsList, NewsDetailModal, FeedList, NotificationPanel, ui/ primitives
  pages/               # Home, Saved, Settings (nested feed management + breadcrumb trail)
  hooks/               # useAppState and friends
  services/            # rss.ts — proxy chain, parsing, GUID-based new-article detection
  i18n/locales/        # it.json / en.json dictionaries
  lib/ utils/ types/
workers/               # self-hosted Cloudflare CORS proxy (cors-proxy.js + wrangler.toml)
scripts/               # publish-ftp.sh
```

## Quality

```bash
npm run lint       # ESLint, zero warnings
npm run build      # tsc + vite build
npm test           # Vitest: RSS parsing, feed text encoding, loading queues (tests/)
```

## Roadmap

- **v3.4.0** — current: feed categories (format v3, backward compatible), Home refresh shortcut, splash gate, default feed seeding, notification deep-linking
- **v3.1–3.3** — iOS-native restyling, sharing actions, PWA update handling, Home search, saved articles in export/import
- **v3.0.0** — migration from public CORS proxy to the self-hosted Cloudflare Worker
- **v2.x** — installable PWA, notification center, browser push, `.json` import/export
- Next milestones: none defined yet

---

> **Privacy**: feeds and saved articles live only in your browser's localStorage. The app ships with a Privacy Policy, a Cookie Policy and a first-launch storage notice banner.

<p align="center">
  <img src="https://img.shields.io/badge/license-MIT-fbbf24" alt="MIT">
</p>

<p align="center">Built by <a href="https://github.com/Faber04">@Faber04</a></p>
