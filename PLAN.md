# Personal Website, Digital Workshop & Open-Source Portfolio Plan

**Created:** 2026-12-13  
**Hosting & Domain:** Self-hosted on Proxmox homelab behind Cloudflare Tunnel — public portfolio & projects on **`roons.dev`**, private friends-and-family services separated behind Cloudflare Access.  
**Purpose:** A real-name, career-friendly personal digital workshop—built to educate both myself and others (explaining technical ideas clearly enough that a non-technical reader like my dad can follow along), share open-source tools and interactive science labs, and stay crisp enough to link on a CV or LinkedIn.

---

## 1. Repository & Project Ecosystem

Keep each major project in its own independent, public (MIT-licensed) GitHub repository—no monorepo bloat, clean separation of concerns:

| Repo | Role | Stack | Hosting |
| :--- | :--- | :--- | :--- |
| **`Personal Blog` (this repo)** | Personal website, project showcase, 4-track blog, hobby hub & embedded browser science/systems labs | Astro (Markdown/MDX static build) + Caddy in Docker | Proxmox + Cloudflare Tunnel (`roons.dev`) |
| **Flagship #1 — `DayTracker`** *(sibling repo, Phase 1B)* | Local-first work project, task & time-tracking web app built for low-friction daily focus and effortless timesheet rollups | FastAPI + SQLAlchemy/Alembic + SQLite-first (Postgres-ready) + pure Python `engine/` + lightweight web UI | Local Docker + optional synthetic demo (`demo.roons.dev`) |
| **Flagship #2 — Friends & Family Local AI Portal + Home Hub** *(sibling repo, Phase 2)* | Approachable, jargon-free family chat interface for the Proxmox `llama.cpp` server + private media/services hub (Jellyfin, Seerr, Local AI) | Lightweight Python/TS web app talking to `llama.cpp` OpenAI-compatible API + Caddy/Cloudflare Access | Proxmox + Cloudflare Access (`hub.ninjatv.stream` / `ai.ninjatv.stream`) |
| **Flagship #3 — NZIHL & Ice Hockey Stats Explorer** *(sibling repo, Phase 3)* | Public data pipeline & interactive visual stats explorer for NZIHL & Ice Blacks history (team eras, skater/goalie comparisons) | Python data pipeline (SQLite/JSON) + interactive static/web explorer | Proxmox + Cloudflare Tunnel (`hockey.roons.dev`) |
| **Flagship #4 — Homelab & Game-Server Control Deck** *(sibling repo, Phase 4)* | Proxmox/Docker service health, Compose hygiene, backup verification, `llama.cpp` status & on-demand dedicated game server launcher | Python API/CLI + web control deck + sanitized health JSON | Proxmox homelab → feeds live status badge on `roons.dev` |

---

## 2. Website Navigation, Design Direction & Directory Structure

### Design Direction *(Locked in Phase 0 — 2026-12-13)*

#### Core Visual Principles — "Warm Workshop"
1. **Tactile studio-desk warmth without visual clutter:** Warm linen surfaces in Light mode and warm charcoal-espresso in Dark mode create an inviting, human digital workshop that stays crisp enough to share on a CV or LinkedIn.
2. **Unified restrained palette; media supplies colour:** Technical pages (`/projects`, `/homelab`) and personal hobby pages (`/off-the-clock`) share the exact same neutral surfaces, ink, and terracotta accent. Real photos, interactive maps, architecture diagrams, and subtle muted track badges carry colour rather than noisy UI chrome.
3. **Calm, low-friction reading ergonomics as a first-class rule:** Generous whitespace, a strict `65ch` prose measure, clear typographic hierarchy, scannable rows, and zero ambient motion reduce cognitive friction across every page.

#### Explicit "Avoid" Guardrails
* **Anti-SaaS / anti-AI-slop:** No purple/indigo gradients, glassmorphism blur cards, neon glows, or generic pulsing status badges.
* **Strict low-stimulation:** Zero ambient animations, marquees, auto-advancing carousels, or decorative chrome; always honour `prefers-reduced-motion`.
* **Anti-resume / anti-corporate:** No skill-percentage bars, stock photography, or stiff corporate portfolio templates.
* **Anti-terminal cliché:** No pure-black `#000000` backgrounds or `#00ff00` phosphor hacker styling (even on `/homelab`).

#### Typography Pairing *(Self-Hosted via `@fontsource`, Zero External Requests)*
* **Display & Headings:** `Plus Jakarta Sans` (`@fontsource-variable/plus-jakarta-sans`) — weights `600`/`700`, tight `-0.025em` tracking, clean upright emphasis (accent terracotta span rather than ornate italics).
* **Body & UI:** `DM Sans` (`@fontsource-variable/dm-sans`) — weights `400`/`500`/`600`, `16.5px` base size, `1.68` line-height, `65ch` prose measure.
* **Monospace / Metadata / Code:** `IBM Plex Mono` (`@fontsource/ibm-plex-mono`) — weights `400`/`500`, `font-variant-numeric: tabular-nums` for dates, coordinates, status strips, stack tags, and code blocks.

#### Layout Rhythm, Navigation & CSS Architecture
* **Styling stack:** Vanilla CSS + semantic CSS custom properties (`src/styles/global.css`) + Astro scoped `<style>` blocks—zero CSS framework overhead.
* **Theme mode:** Both **Light** and **Dark** supported via `prefers-color-scheme` + manual in-nav toggle (`data-theme="light" | "dark"`), with all text and accent pairs verified **WCAG AA+** (`≥ 4.8:1` even for faint metadata on elevated cards).
* **Header & Hero:** Text-only typographic wordmark in the nav + text-first Home hero (personal photos saved for `/about` and `/off-the-clock`). No empty "Coming Soon" tabs—start with 5 crisp nav links in Phase 1A (`Projects`, `Blog`, `Off the Clock`, `Homelab`, `About`), adding `/tools` in Phase 2.
* **Components:** `960px` max container; soft-tinted 2-column project cards (`11px` radius, `1px` warm borders, no heavy drop shadows); clean horizontal hairline-separated writing list with pill track filters; static calm status pill.
* **Isolated experiments:** Standalone files in `public/experiments/` stay visually self-contained rather than dictating (or being constrained by) the site's design system.

#### Copy-Ready CSS Tokens (`src/styles/global.css` starter for Phase 1A)
```css
:root,
[data-theme="light"] {
  /* Surfaces & Borders */
  --bg: #FAF7F2;
  --bg-elevated: #F2ECE1;
  --bg-subtle: #EAE2D3;
  --border: #DFD5C4;
  --border-strong: #C5B69E;

  /* Ink (WCAG AA+ on both --bg and --bg-elevated) */
  --text: #1F1C18;         /* 15.8:1 */
  --text-muted: #585046;   /* 7.5:1 */
  --text-faint: #6D6457;   /* 5.4:1 */

  /* Accent & Semantics */
  --accent: #A94220;       /* 5.6:1 */
  --accent-hover: #8C3417;
  --accent-soft: #F5E4DC;
  --accent-ink: #FAF7F2;
  --tag-bg: #EDE5D7;
  --tag-text: #4A4238;
  --code-bg: #EFE9DD;
  --status-ok: #36724A;

  /* Map & Media Tokens */
  --map-land: #E7DFCF;
  --map-water: #DCE6E7;
  --map-stroke: #BFAF97;
  --pin-surf: #2C6E7F;
  --pin-snow: #4E5E82;
  --pin-wake: #A94220;
}

[data-theme="dark"] {
  /* Surfaces & Borders (warm charcoal-espresso — zero pure #000000) */
  --bg: #191714;
  --bg-elevated: #221F1B;
  --bg-subtle: #2B2722;
  --border: #363029;
  --border-strong: #4D453B;

  /* Ink (WCAG AA+ on both --bg and --bg-elevated) */
  --text: #EFEAE1;         /* 14.6:1 */
  --text-muted: #B2A799;   /* 7.4:1 */
  --text-faint: #988E80;   /* 5.4:1 */

  /* Accent & Semantics */
  --accent: #E38460;       /* 6.8:1 */
  --accent-hover: #EDA082;
  --accent-soft: #36251E;
  --accent-ink: #191714;
  --tag-bg: #2B2620;
  --tag-text: #CFC5B7;
  --code-bg: #231F1B;
  --status-ok: #6BB381;

  /* Map & Media Tokens */
  --map-land: #29251F;
  --map-water: #1D2527;
  --map-stroke: #463E34;
  --pin-surf: #6EB5C4;
  --pin-snow: #98A9CE;
  --pin-wake: #E38460;
}

:root {
  /* Self-hosted via @fontsource in Phase 1A */
  --font-display: 'Plus Jakarta Sans Variable', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
  --font-body: 'DM Sans Variable', 'DM Sans', system-ui, -apple-system, sans-serif;
  --font-mono: 'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace;

  --display-weight: 700;
  --display-ls: -0.025em;

  --text-xs: 0.78rem;
  --text-sm: 0.9rem;
  --text-base: 1.03125rem; /* 16.5px */
  --text-lg: 1.2rem;
  --text-xl: 1.4rem;
  --text-2xl: clamp(1.75rem, 3.4vw, 2.25rem);
  --text-hero: clamp(1.95rem, 4vw, 2.7rem);

  --leading-tight: 1.18;
  --leading-snug: 1.32;
  --leading-body: 1.68;

  --container-max: 960px;
  --prose-max: 65ch;

  --radius-sm: 6px;
  --radius-md: 11px;
  --radius-pill: 999px;

  --space-section: clamp(3.5rem, 6vw, 4.75rem);
}
```

### Site Map & Page Blueprint

| Route | Launch Phase | Purpose | Key Content & Features |
| :--- | :---: | :--- | :--- |
| **`/` (Home)** | Phase 1A | 30-second first impression | Concise intro ("building local-first software, AI workflows & homelab systems"), **Featured Projects & Interactive Science/Systems Labs**, **Latest 3 Blog Posts**, and subtle status pill (upgraded with live homelab health in Phase 4). |
| **`/projects`** | Phase 1A | Technical & science showcase | Top: **Flagship Projects** (`DayTracker`, Family Local AI Portal, NZIHL Stats Explorer, Homelab Control Deck). Bottom: **Interactive Science & Systems Labs**—launching on Day 1 with `neon-asteroids-game.html`, `lev-sim.html`, and `lspr-hamr-sim.html`, followed by **Game Theory Sandbox** and pencilled-in Chem/Bio labs. |
| **`/projects/[slug]`** | Phase 1A | Architecture case studies | Problem statement, architecture diagram (Mermaid/SVG), key engineering tradeoffs (deterministic engine isolation, local-first SQLite, privacy boundaries), screenshots, and GitHub/live demo links. |
| **`/blog`** | Phase 1A | Filterable 4-track writing | Client-side filter pills across 4 distinct tracks: **`Building & AI`** · **`Homelab`** · **`Systems & Focus`** · **`Life & Sport`**. Clean reading list with date, read time, and track badge. |
| **`/off-the-clock`** | Phase 1A | First-class hobby showcase | **Interactive Surf / Snow / Wake Map** (Leaflet pinned with favourite WA/NZ breaks, snow mountains & wake spots), **Sport Highlights** (Ice Blacks & NZIHL ice hockey, NZ Junior Men's wakeboarding title, rugby, snowboarding, surfing), and **Gaming Shelf** (currently playing, favourites, rig specs, homelab game servers). |
| **`/homelab`** | Phase 1A *(static)* → Phase 4 *(live)* | Infrastructure & local AI page | Proxmox hardware/topology, Docker & Cloudflare Tunnel architecture, local `llama.cpp` inference setup—upgraded in Phase 4 with a live sanitized health/backup pill fed by the Homelab Control Deck. |
| **`/about`** | Phase 1A | Authentic human bio | Concise, grounded story tying together chemistry/science roots, building with AI, homelabbing, calm systems thinking, high-performance sport background, and external links (GitHub, LinkedIn). |
| **`/tools`** | Phase 2 | Embedded focus & utility micro-tools | Zero-login, static browser utilities embedded directly in Astro (visual focus timer, "2-minute starter" task unblocker, lightweight weekly reset checklist). |

### Proxmox + Cloudflare Tunnel Topology
```text
Internet
  └── Cloudflare Tunnel (TLS + WAF)
        ├── roons.dev                   → Astro Static Site Container (Caddy, ~11 MB RAM, :8080)
        ├── demo.roons.dev              → DayTracker Synthetic Sandbox (Phase 1B)
        ├── hockey.roons.dev            → NZIHL & Ice Hockey Stats Explorer (Phase 3)
        ├── hub.ninjatv.stream          → Private Friends & Family Hub behind Cloudflare Access
        │                                 (Jellyfin · Seerr · Family llama.cpp AI · Guides)
        └── (Phase 4) /status.json      → Sanitized Homelab Health JSON served via Caddy
```

### Build, Verify & Deploy Workflow (Simple, Zero-Drama)
* **Local dev:** `npm run dev` (hot reload), `npm run check` (strict TypeScript & Content Collections check), and `npm run build` (static build check).
* **CI (GitHub Actions):** Run `npm ci && npm run check && npm run build` on every push/PR to catch broken Markdown schemas, TypeScript errors, or build issues before deploy.
* **Proxmox deploy (repurposing the `hygieneapp` Docker LXC):**
  1. **Take down the old stack** on the `hygieneapp` LXC (inside the old repo directory):
     ```bash
     docker compose down --remove-orphans
     # Optional cleanup once confirmed you no longer need old images/volumes:
     # docker system prune -f
     ```
  2. **Clone & launch `Personal Blog`** on the same Docker LXC:
     ```bash
     git clone <your-github-repo-url> ~/personal-blog
     cd ~/personal-blog
     docker compose up -d --build
     curl -fsS http://127.0.0.1:8080/healthz   # should return "ok"
     ```
  3. **Cut over Cloudflare Tunnel (Zero Trust dashboard → Networks → Tunnels → Public Hostnames):**
     * Remove or disable the retiring `hygieneapp.ninjatv.stream` route.
     * Add/update `roons.dev` (and optionally `www.roons.dev`) → Service: `HTTP`, URL: `127.0.0.1:8080`.
  4. **Ongoing updates:**
     ```bash
     cd ~/personal-blog && git pull && docker compose up -d --build
     ```
  5. **Adding future repos on the same LXC (e.g. Phase 1B `demo.ninjatv.stream` or Phase 2 `hub.ninjatv.stream`):** Clone each sibling repo into its own folder, expose it on the next internal port (`:8081`, `:8082`, etc.), and add a new Public Hostname in the same Cloudflare Tunnel (adding a **Cloudflare Access** policy for private family/homelab routes).

### Content Schema (`src/content.config.ts`)
* **Blog posts (`src/content/blog/*.mdx`):**
  * `title`, `description`, `pubDate`, `updatedDate?`, `track` (`"Building & AI" | "Homelab" | "Systems & Focus" | "Life & Sport"`), `tags[]`, `draft` (boolean).
* **Projects (`src/content/projects/*.mdx`):**
  * `title`, `summary`, `category` (`"flagship" | "lab" | "experiment"`), `status` (`"live" | "in-progress" | "planned"`), `stack[]`, `repoUrl?`, `demoUrl?`, `featured` (boolean), `order` (number).

### Astro Repository Layout (`Personal Blog/`)
```text
Personal Blog/
├── PLAN.md
├── Dockerfile                  # Multi-stage: node:24-alpine build -> caddy:2-alpine static serve
├── docker-compose.yml          # Lightweight Proxmox container config (non-root, read-only friendly)
├── Caddyfile                   # Static routing, cache headers, security headers, clean 404
├── astro.config.mjs
├── package.json
├── public/
│   ├── favicon.svg
│   ├── images/                 # Screenshots, architecture diagrams, sport/surf photos
│   └── experiments/
│       ├── neon-asteroids-game.html   # Standalone arcade experiment
│       ├── lev-sim.html               # LEV capture velocity simulator (+ educational disclaimer)
│       ├── lspr-hamr-sim.html         # Phase 2: LSPR & HAMR plasmonics simulator
│       └── game-theory-lab.html       # Phase 2: Interactive Game Theory tournament sandbox
└── src/
    ├── site.config.ts          # Centralised author, nav, social & domain metadata
    ├── content.config.ts       # Typed Astro Content Collections schemas
    ├── data/
    │   ├── spots.json          # Surf, snow & wake spots (lat/lon, type, notes) for interactive map
    │   ├── gaming.json         # Currently playing, all-time favourites, rig specs, homelab servers
    │   └── sport-timeline.json # Ice Blacks, NZIHL, wakeboarding, rugby highlights
    ├── content/
    │   ├── blog/
    │   │   ├── 01-building-with-ai-systematically.mdx
    │   │   ├── 02-proxmox-cloudflare-astro-setup.mdx
    │   │   ├── 03-calm-time-and-project-systems.mdx       # Future Systems & Focus post
    │   │   └── 04-game-theory-cooperation-in-noisy-worlds.mdx
    │   └── projects/
    │       ├── project-time-tracker.mdx
    │       ├── family-local-ai-hub.mdx
    │       ├── nzihl-stats-explorer.mdx
    │       ├── homelab-control-deck.mdx
    │       ├── neon-asteroids.mdx
    │       └── lev-simulator.mdx
    ├── layouts/
    │   ├── BaseLayout.astro    # Warm Workshop tokens, dark/light toggle, nav, footer
    │   └── PostLayout.astro    # Article layout with track badge, read time & TOC
    ├── components/
    │   ├── Nav.astro
    │   ├── ProjectCard.astro
    │   ├── TrackFilter.astro   # Client-side filter pills for the 4 blog tracks
    │   ├── SpotMap.astro       # Interactive Leaflet surf/snow/wake map (theme-aware tiles)
    │   └── HomelabStatus.astro # Phase 4 live Proxmox/backup health pill
    ├── pages/
    │   ├── index.astro
    │   ├── about.astro
    │   ├── off-the-clock.astro
    │   ├── homelab.astro
    │   ├── projects/
    │   │   ├── index.astro
    │   │   └── [slug].astro
    │   ├── blog/
    │   │   ├── index.astro
    │   │   └── [slug].astro
    │   ├── tools/              # Added in Phase 2 when first focus micro-tool ships
    │   │   └── index.astro
    │   ├── rss.xml.ts
    │   └── 404.astro
    └── styles/
        └── global.css
```

---

## 3. Flagship #1 Concept: `DayTracker` (Local-First Project & Time Tracker)

### Product Thesis
Managing multiple concurrent work projects and accurately tracking time is surprisingly painful in bloated enterprise tools—too many clicks to start/switch tasks, cluttered screens, and painful end-of-week timesheet reconstruction. **`DayTracker`** flips the model around low-friction daily focus:
* **Local-first & private by default:** Single Docker container, portable SQLite database (with a clean PostgreSQL path), zero cloud lock-in, full ownership of work logs.
* **Deterministic core:** All time-entry calculations, overlap/forgotten-timer resolution rules, project budget burn, and weekly/timesheet rollups live in an **AST-enforced pure Python `engine/`** completely isolated from HTTP and ORM layers.
* **1-click capture & "On My Plate Today" view:** Fast keyboard-first task switching, active focus strip, and gentle recovery prompts when you forget to stop a timer or log a meeting—zero guilt, zero busywork.
* **Clean timesheet & project reporting:** Instant daily/weekly summaries grouped by project/client/category with clean CSV/Markdown export for work reporting.

---

## 4. Phased Roadmap (Phase 0 → Short → Medium → Long → Ambitious)

### Phase 0 — Visual Discovery & Design Spec *(Completed — 2026-12-13)*
*Goal: Establish an authentic visual identity from scratch by reacting to concrete mockups rather than abstract theory, so Phase 1A layouts and CSS start on solid ground without stalling momentum.*
* [x] **Explored 4 contrasting visual directions** (Warm Workshop, Crisp Technical Instrument, Calm Minimalist Reader, Tactile Field-Notes) across Home, Blog Post, and Projects/Off-the-Clock views in both Light and Dark modes.
* [x] **Narrowed & remixed** via a live Typography Lab on the Warm Workshop look, landing on `Plus Jakarta Sans` + `DM Sans` + `IBM Plex Mono`.
* [x] **Locked Design Spec & CSS custom-property tokens** in Section 2 above and cleaned up temporary `_phase0/` mockups.

### Phase 1A — Immediate Win (Weeks 1–2): Ship the Personal Site Live on Proxmox
*Goal: Get the site live at `roons.dev` with real content and zero unfinished placeholder pages.*
* [x] Scaffold Astro project implementing the Phase 0 design tokens in `src/styles/global.css`, with typed Content Collections, responsive layout, and CI build check.
* [x] Move existing standalone experiments into `public/experiments/` (`neon-asteroids-game.html` and `lev-sim.html` with educational disclaimer) and build **LSPR & HAMR Plasmonics Simulator** (`lspr-hamr-sim.html`), featuring all three on `/projects`.
* [x] Build `/off-the-clock` with initial `spots.json` (interactive Leaflet map), `sport-timeline.json`, and `gaming.json`, plus static `/homelab` and `/about` pages.
* [x] Draft Post #1 (*"What Is This Website, and Who Is It For?"*), family history post skeleton, and initial technical drafts (all kept `draft: true` until human-edited & approved).
* [ ] Review/edit Post #1 in your own voice (flip `draft: false`), personalise `src/site.config.ts` links, push to GitHub, and deploy on the repurposed `hygieneapp` Docker LXC behind Cloudflare Tunnel.

### Phase 1B — Short-Term (Weeks 3–5): Flagship #1 — `DayTracker` (New Sibling Repo)
*Goal: Build a genuinely useful daily work tool while establishing an exemplary public Python repo with rock-solid boundaries from Commit #1.*
* Initialize FastAPI + SQLAlchemy + Alembic + SQLite + Docker skeleton with an **AST-enforced pure `engine/` boundary** and GitHub Actions pytest CI.
* Build the **Today / Active Focus** board: 1-click project/task timer switching, quick manual block entry, forgotten-timer trim/split helper, and lightweight project/task notes.
* Build deterministic **Weekly Timesheet & Project Rollups** with clean CSV/Markdown export.
* Deploy an optional synthetic live demo (`demo.roons.dev`) and publish an architecture case study on `Personal Blog` under `/projects/daytracker`.

### Phase 2 — Medium-Term (Months 2–3): Flagship #2 (Friends & Family Local AI + Hub) & Signature Science/Systems Labs
* **Flagship #2 — Friends & Family Local AI Portal + Private Hub (`hub.ninjatv.stream`):**
  * **Approachable `llama.cpp` Chat Interface:** Clean, warm, non-technical web UI talking directly to your Proxmox `llama.cpp` OpenAI-compatible API—curated starter prompts (*"Summarize this"*, *"Draft an email"*, *"Explain simply"*), zero intimidating model hyperparameters, and a clean single-GPU queue/busy indicator.
  * **Private Friends & Family Hub (`hub.ninjatv.stream`):** Gated behind **Cloudflare Access** (kept separate from the public CV-facing site) linking **Jellyfin**, **Seerr** (media requests), the **Family Local AI**, and a friendly onboarding/login guide for TVs and phones.
  * **Playful Multi-Step Windup Easter Egg:** A comedic, progressively irritating multi-step front-door gag puzzle with fake endings—a solvable windup path leading to *"Access Media Centre (Jellyfin)"* alongside an absurd unsolvable gag option like *"View Rooney's Bank Accounts"* (purely an in-joke widget for mates/family on our own hub).
* **Signature Interactive Science & Systems Labs (on `/projects`):**
  * **[The Plasmonics Lab development plan](docs/labs/PLASMONICS_LAB.md)** — Expand the existing LSPR and HAMR demo in stages. Start by letting visitors find a particle's resonance, then connect colour, particle coupling and local heating to writing and reading back a message on a simulated disk.
  * **Game Theory Sandbox (`game-theory-lab.html`) + Companion Blog Post:** Interactive **Iterated Prisoner's Dilemma** & evolutionary tournament (pit Tit-for-Tat, Grim Trigger, Pavlov, Always Defect, and noisy communication against each other live in the browser).
  * **Pencilled-In Chemistry & Biology Simulator Backlog** *(concepts that are flat in textbooks but intuitive interactively)*:
    * **Buffer Solutions & Titration (`Henderson–Hasselbalch`)** — live `[HA]`/`[A⁻]` ratio + pH curve breaking at the equivalence point.
    * **Dynamic Equilibrium & Le Chatelier's Principle** — particle tank reacting live to pressure, temperature, and concentration shocks.
    * **Enzyme Kinetics (`Michaelis–Menten` + Inhibitors)** — live substrate/inhibitor binding generating $V_{\max}$ and $K_m$ curves.
    * **Neuron Action Potential** — voltage-gated Na⁺/K⁺ channel animation synced to the live membrane spike & refractory period.
    * **Genetic Drift & Population Bottlenecks** — allele fixation and bottleneck dynamics across generations.
* **Focus Micro-Tools (`/tools`):** Zero-login static focus timer & "2-minute starter" unblocker embedded in Astro (unlocking the `/tools` nav link).

### Phase 3 — Long-Term (Months 4–6): Flagship #3 — NZIHL & Ice Hockey Stats Explorer
* **Flagship #3 — NZIHL & Ice Hockey Analytics Explorer (New Sibling Repo + `hockey.roons.dev`):**
  * Deterministic Python ingestion pipeline parsing public NZIHL / IIHF box scores and tournament archives into a clean, queryable SQLite/JSON dataset with automated fixture tests.
  * Interactive visual stats explorer showcasing team eras, season trajectories, skater/goalie comparisons, and historical archives.
  * Publish a deep-dive write-up under `/projects/nzihl-stats-explorer` and a companion `Life & Sport` blog post.

### Phase 4 — Ambitious Stretch Goals (Months 6–12): Flagship #4 — Homelab & Game-Server Control Deck
* **Flagship #4 — Homelab & Game-Server Control Deck (New Sibling Repo):**
  * Lightweight Proxmox/Docker operations deck auditing Compose security hygiene (non-root checks, pinned tags, exposed ports), running automated **backup + restore-verification drills**, and surfacing `llama.cpp` / Jellyfin service health.
  * **On-Demand Game-Server Launcher:** Spin up, monitor, back up, and auto-sleep containerised dedicated game servers (Factorio, Valheim, etc.) on Proxmox when mates want to play—linked into `hub.ninjatv.stream`.
  * Publishes a sanitized JSON health summary powering the **live Homelab Status Pill** on `roons.dev` (*"Self-hosted on Proxmox · Services healthy · Last restore-verified backup: Xh ago"*).

---

## 5. Content, Editorial & Hygiene Guardrails

1. **Educate clearly ("Dad-test"):** Explain *why* a decision, tool, or procedure was chosen—not just an outline of commands. Define technical jargon in plain English on first use so a curious non-technical reader (like Dad) can follow along, while keeping depth for technical readers.
2. **Human-in-the-loop publishing:** Every AI-assisted blog post starts with `draft: true` and stays unpublished until Taylor has reviewed, rewritten it in his own voice, and explicitly approved flipping `draft: false`.
3. **Zero posting-schedule guilt:** Publish when a real milestone or thought lands (1 thoughtful post a month beats a burnt-out weekly streak).
4. **Strict public-repo & privacy hygiene:** Keep all private work logs, personal/living-family details, family media endpoints, private homelab IPs/secrets, and any non-public data completely outside public repositories—gate private family services behind Cloudflare Access and use synthetic datasets for public demos and screenshots.
5. **Domain portability:** Build with relative paths and environment-configured `site` URLs (`SITE_URL`) so `roons.dev` works cleanly and any future domain alias can be pointed at the exact same container with zero refactoring.
6. **Educational disclaimers on interactive physics/chemistry/science toys:** Keep a clear one-line disclaimer on standalone educational demos (such as `lev-sim.html` and `lspr-hamr-sim.html`) stating they are visualisations only, not engineering design tools.
7. **Show the journey, not just the finished toy (anti-AI-slop):** Keep the real build story front and centre on project and lab pages rather than presenting a black-box "made in one prompt" showcase. Document *why* the topic mattered, what fell short in existing tools or naive first drafts (keeping rough v1 prototypes visible where useful and calling out specifically what didn't pass the bar), what human judgment and concrete steps improved it, and what remains simplified.
