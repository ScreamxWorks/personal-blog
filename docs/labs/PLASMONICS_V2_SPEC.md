# Plasmonics Lab v2 — Locked Design & Implementation Spec

**Branch:** `feat/plasmonics-lab-overhaul`  
**Owner:** Local Qwen4-35B-A3B thread (`opencode` → `local_qwen4/qwen4-35b-a3b`)  
**Parent Plan:** [PLASMONICS_LAB.md](./PLASMONICS_LAB.md)  
**Target Route:** `/experiments/plasmonics/` (`src/pages/experiments/plasmonics.astro`)

---

## 1. Product Goal & Design Principles

- **Primary job:** Interactive explainer (**"Dad-test" plain-English clarity first**) + visual showcase prioritizing crisp storytelling, immediate interactivity, and clean, truthful illustrative models.
- **Progressive depth:** Default **Explorer** view is calm, approachable, and self-explanatory in under 30 seconds. An optional **Advanced** toggle reveals equations, units, extra physical parameters, phase/FWHM readouts, and model assumptions while preserving live state.
- **Visual identity:** Native to `roons.dev`'s **Warm Workshop** design system (`src/styles/global.css` + `src/layouts/BaseLayout.astro`):
  - Full Light mode (warm linen `#FAF7F2` / `#F3EDE3`) and Dark mode (warm charcoal-espresso `#191714` / `#211E1A`) via the site's existing `[data-theme]` toggle.
  - Self-hosted typography (`Plus Jakarta Sans`, `DM Sans`, `IBM Plex Mono`), terracotta accent (`--accent`), hairline borders, zero neon/glassmorphism slop.
  - **Optical-chamber inset:** Only the live optical/laser stage viewport uses a subtle dark chamber background where light beams, glowing electron clouds, and laser spots need visual contrast. All surrounding chrome, cards, controls, cuvette notes, and SVG plots follow the active Light/Dark Warm Workshop theme.
- **Desktop width & responsiveness:** Wide workbench breakout (`~1120px` max-width inside `BaseLayout.astro`) so stage + controls sit comfortably side-by-side on desktop, stacking cleanly down to 360px mobile viewports. Respect `prefers-reduced-motion`.

---

## 2. Site Integration & Local-LLM Showcase Story

- **Astro page:** `src/pages/experiments/plasmonics.astro` importing `BaseLayout.astro`, scoped CSS using site tokens, and modular browser TypeScript in `src/labs/plasmonics/`.
- **Architecture:**
  ```text
  src/pages/experiments/plasmonics.astro
  src/labs/plasmonics/
    physics/
      lspr.ts            # Pure illustrative LSPR spectrum, damped oscillator, honest colour/names
      hamr.ts            # Pure fixed-timestep antenna coupling, thermal & "HELLO" track write/readback (M2)
    state/
      store.ts           # Single state owner, Explorer/Advanced mode, immutable reference pin
    views/
      particleStage.ts   # Canvas 2D dark optical-chamber stage (light wave, electron cloud, callouts)
      spectrumPlot.ts    # Responsive theme-aware SVG plot (extinction curve, pinned ref, cursor)
      hamrStage.ts       # Canvas 2D head + spinning tracks + sent vs. readback diff (M2)
    main.ts              # Mount, bind accessible controls, reduced-motion, cleanup
  tests/plasmonics/
    lspr.test.ts         # Node deterministic tests (node --test)
    hamr.test.ts         # M2 deterministic recording/bleed tests
  ```
- **v1 Archive & Colophon (shipped in Milestone 2):**
  - Archive the original single-prompt HTML file at `public/experiments/lspr-hamr-sim-v1.html` so visitors can compare **"Before (1-prompt local LLM)"** vs. the iterative rebuild.
  - Replace `public/experiments/lspr-hamr-sim.html` with a lightweight redirect stub to `/experiments/plasmonics/` (preserving query/hash + non-JS fallback link).
  - Update `src/content/projects/lspr-hamr-simulator.mdx` `demoUrl` to `/experiments/plasmonics/`, add a link to the archived v1 comparison, and include a tasteful colophon noting it was built iteratively on the local Proxmox Qwen 4 setup.

---

## 3. Visitor Experience & Controls

### Chapter Switcher (Top of Workbench)
- Two clear chapters:
  1. **Part 1: Ruby Gold (LSPR)** — Why nanoscale gold turns glass ruby red and responds sharply to one colour of light.
  2. **Part 2: Hard Drive Laser (HAMR)** — How a nanoscale gold antenna focuses laser heat to write tiny magnetic bits.
- **Bridge button (M2):** `"Carry this gold antenna into HAMR →"` passes your tuned particle/resonance directly into the HAMR antenna scenario so tuning in Part 1 visibly changes heating and write quality in Part 2.

### First 30 Seconds (Part 1: LSPR)
- Loads immediately on a **Gold sphere in water** illuminated by an **independent red probe (~650 nm)** — off resonance on purpose so the visitor can discover resonance.
- **1-sentence plain-English prompt** at the top of the stage:
  > *"Drag the light colour toward green — watch the gold electrons resonate."*
- **Clickable "Try this" scenario pills (3–4):**
  1. `Ruby Glass (Gold in water)`
  2. `Yellow Silver Sol`
  3. `Near-IR Gold Nanorod`
  4. `830 nm HAMR Antenna` *(highlights near-IR resonance for Part 2)*
- **On-diagram plain-English callouts** directly on/around the visual:
  - *Incoming light (probe wavelength)*
  - *Sloshing conduction electrons*
  - *Backlit liquid colour (what passes through)*
- **Dynamic 1-sentence interpretation** directly below the spectrum plot explaining in plain English what is happening at the current probe wavelength (e.g., off-resonance vs. near peak, what colour is depleted, why the liquid looks ruby red or yellow).

### Default Controls vs. Advanced Toggle (Part 1)
- **Visible by default (Explorer):**
  - **Light Wavelength:** `350–1100 nm` slider + numeric input + keyboard steps + **Sweep / Stop** button (explicitly flags UV `<380 nm` and Near-IR `>740 nm` without faking visible colours).
  - **Metal:** `Gold (Au)` / `Silver (Ag)` segmented toggle.
  - **Shape:** `Sphere → Nanorod` slider (`1.0–3.4` aspect ratio).
  - **Surrounding Medium:** `Air (1.00)` / `Water (1.33)` / `Glass (1.52)` presets.
  - **Compare & Playback:** **Pin Reference** (freezes an immutable dashed overlay on the spectrum + shows delta when you switch metal/shape/medium), **Pause / Play**, **Reset**.
- **Inside `Advanced` toggle (preserves live state):**
  - **Particle Diameter (`10–120 nm`)**
  - **Light Polarisation (`0°–90°`)** — rotates field between longitudinal and transverse rod axes (sphere stays invariant; rod switches between peaks!).
  - **Exact Refractive Index (`1.00–1.75`)** fine slider.
  - **Technical readouts:** Peak wavelength(s), FWHM, oscillator amplitude & phase lag (passing through `90°` at resonance), and a **"How this is calculated"** disclosure stating the illustrative model assumptions clearly.

### Part 2: HAMR Hard Drive Write Head (Milestone 2)
- **Core "Aha" Interaction:** Write a short word (default **`HELLO`**, editable 4–6 ASCII chars) onto spinning magnetic tracks (target track + upper/lower neighbour tracks holding existing bits).
- **Controls:** Laser Power, Platter Speed, Antenna Tuning / Detuning (pre-filled via the Part 1 bridge or resettable to an 830 nm example), **Write / Replay**, **Pause**, **Reset**.
- **Visual proof:**
  - Dark optical-chamber cutaway showing laser → gold Near-Field Transducer (NFT) → heated spot → downstream magnetic write pole → 3 spinning grain tracks.
  - Live **Sent vs. Read-Back text diff** plus **Neighbour Track Integrity** counter:
    - *Too cold (< Curie threshold):* fails to overwrite existing bits → garbled/unchanged readback.
    - *Sweet spot:* writes **`HELLO`** cleanly with `0` neighbour bits damaged.
    - *Too hot (thermal bleed):* target track may still read **`HELLO`**, while neighbour tracks visibly flip and trigger **observed** neighbour-corruption counters (fixing v1's false-warning bug where warnings claimed data loss without actual bit changes).
- Deterministic fixed-timestep simulation decoupled from render frame rate.

---

## 4. Truthful Model & Regression Requirements (Fixing v1 Bugs)

1. **Independent tunable probe:** Incoming wavelength is controlled by the visitor (`350–1100 nm`), NOT locked to peak resonance. Electron oscillation amplitude and phase derive from a driven, damped harmonic oscillator response (`1 / (ω₀² − ω² − iγω)`).
2. **No fake UV/IR colours:** Wavelengths `<380 nm` and `>740 nm` are labelled clearly as UV / Near-IR with neutral/hatched visual indicators rather than misleading violet/red swatches.
3. **Distinct, accurate colour names:** Replace v1's catch-all `"Warm Rose"` bug so Gold in water (ruby/crimson), Silver in water (amber/yellow), and Gold nanorods return accurate, visibly distinct colour descriptions and transmitted swatches.
4. **Honest labels everywhere:** Label the curve **Illustrative Extinction** (absorption + scattering), never "Absorbed Band", and never claim Drude/Mie accuracy while using the illustrative model. Keep a visible one-line educational disclaimer on the page.
5. **Truthful HAMR bleed (M2):** Separate *predicted thermal risk* from *measured neighbour bit flips*.

---

## 5. Two-Milestone Delivery Plan

### Milestone 1 — Warm Workshop Shell + Part 1 (LSPR Complete)
1. Build `src/pages/experiments/plasmonics.astro` with Warm Workshop Light/Dark styling, ~`1120px` desktop workbench breakout, chapter switcher (Part 1 active; Part 2 clean "Coming in Milestone 2" preview + link to v1 HAMR), and educational disclaimer.
2. Extend `src/labs/plasmonics/physics/lspr.ts` with:
   - Driven damped-oscillator amplitude & phase response vs. independent probe wavelength and polarisation angle (longitudinal + transverse projection for rods, invariant for spheres).
   - Distinct, accurate cuvette colour descriptions (fixing `"Warm Rose"`).
   - Plain-English dynamic interpretation generator.
3. Build modular `state/store.ts`, `views/particleStage.ts` (dark optical-chamber Canvas 2D with clear callouts, reduced-motion support), and `views/spectrumPlot.ts` (theme-aware responsive SVG plot with live probe cursor, immutable pinned reference overlay, UV/IR bands, accessible text summary).
4. Wire Explorer controls + Advanced drawer + 4 scenario pills + Pin Reference + Sweep/Stop + Pause/Reset.
5. Add `npm run test:plasmonics` (`node --test tests/plasmonics/*.test.ts`) covering oscillator resonance/phase, rod polarisation vs. sphere invariance, UV/IR honesty, distinct preset colour names, and immutable pinned snapshots.
6. Verify with `npm run test:plasmonics`, `npm run check`, and `npm run build`. Keep `src/content/projects/lspr-hamr-simulator.mdx` pointing to v1 until Milestone 2 is ready (reviewable at `/experiments/plasmonics/`).
7. Commit cleanly on `feat/plasmonics-lab-overhaul` and report back for review before starting Milestone 2.

### Milestone 2 — Part 2 (HAMR "HELLO" Lab) + Bridge + v1 Archive & Launch
1. Build pure `src/labs/plasmonics/physics/hamr.ts` (deterministic fixed-timestep antenna coupling, thermal profile, 3-track grain switching, UTF-8/ASCII `"HELLO"` encoding + majority-vote readback, observed neighbour-flip counter) + `tests/plasmonics/hamr.test.ts`.
2. Build `views/hamrStage.ts` + wire Part 2 tab + `"Carry this gold antenna into HAMR →"` bridge from Part 1.
3. Archive `public/experiments/lspr-hamr-sim.html` → `public/experiments/lspr-hamr-sim-v1.html`, turn `public/experiments/lspr-hamr-sim.html` into a redirect stub to `/experiments/plasmonics/`.
4. Update `src/content/projects/lspr-hamr-simulator.mdx` (`demoUrl: "/experiments/plasmonics/"`, "Before (v1)" comparison link, tasteful local Qwen 4 iterative-build colophon).
5. Verify with `npm run test:plasmonics`, `npm run check`, and `npm run build`, commit on `feat/plasmonics-lab-overhaul`, and hand off to Site Manager for merge & deploy to `roons.dev`.
