/**
 * Plasmonics Lab browser entry (Milestone 1, Part 1: LSPR).
 * Mounts the stage + spectrum plot, binds accessible controls,
 * scenario pills, sweep, pin/reference, pause/reset and the
 * Advanced drawer. State lives in `state/store.ts`; physics is pure.
 */

import type { LsprResult, LsprSample } from './physics/lspr.ts';
import {
  bandName,
  computeLSPR,
  describeVialColor,
  interpretProbe,
  modeFieldResponse,
  sampleModes,
  spectralRegion,
} from './physics/lspr.ts';
import { createStore, type LabState } from './state/store.ts';
import { createParticleStage } from './views/particleStage.ts';
import { createSpectrumPlot } from './views/spectrumPlot.ts';

function must<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
}

function sampleOf(state: Readonly<LabState>): LsprSample {
  return { metal: state.metal, dia: state.diaNm, ar: state.ar, ri: state.ri };
}

function signatureOf(state: Readonly<LabState>): string {
  return `${state.metal}|${state.diaNm}|${state.ar.toFixed(2)}|${state.ri.toFixed(2)}`;
}

/** Spectrum cache keyed by physical inputs — moving the probe reuses it. */
const spectrumCache = new Map<string, LsprResult>();
function spectrumFor(state: Readonly<LabState>): LsprResult {
  const key = signatureOf(state);
  let result = spectrumCache.get(key);
  if (!result) {
    result = computeLSPR(sampleOf(state));
    spectrumCache.set(key, result);
  }
  return result;
}

const SWEEP_NM_PER_SEC = 170;
const WAVELENGTH_MIN = 350;
const WAVELENGTH_MAX = 1100;

interface Scenario {
  id: string;
  label: string;
  patch: Partial<LabState>;
  announce: string;
}

const SCENARIOS: Scenario[] = [
  {
    id: 'ruby',
    label: 'Ruby gold (water)',
    patch: { metal: 'Au', ar: 1.0, ri: 1.33, diaNm: 24, wavelengthNm: 650 },
    announce: 'Gold in water, red light.',
  },
  {
    id: 'silver',
    label: 'Yellow silver (water)',
    patch: { metal: 'Ag', ar: 1.0, ri: 1.33, diaNm: 20, wavelengthNm: 650 },
    announce: 'Silver in water — see where its sweet spot sits.',
  },
  {
    id: 'rod',
    label: 'Gold nanorod (infrared)',
    patch: { metal: 'Au', ar: 3.1, ri: 1.33, diaNm: 40, wavelengthNm: 650 },
    announce: 'A gold rod — a second sweet spot appears in the infrared.',
  },
  {
    id: 'hamr',
    label: 'Hard-drive antenna (830 nm)',
    patch: { metal: 'Au', ar: 3.14, ri: 1.33, diaNm: 40, wavelengthNm: 830 },
    announce: 'A rod tuned to 830 nm — the light hard drives write with.',
  },
];

function init(): void {
  const store = createStore();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // ---- Element handles ----------------------------------------------------
  const stageCanvas = must<HTMLCanvasElement>('pl-stage-canvas');
  const plotContainer = must('pl-plot');
  const interpretEl = must('pl-interpret');
  const statusEl = must('pl-status');
  const wavelengthSlider = must<HTMLInputElement>('pl-wavelength');
  const wavelengthNum = must<HTMLInputElement>('pl-wavelength-num');
  const wavelengthOut = must('pl-wavelength-out');
  const sweepBtn = must<HTMLButtonElement>('pl-sweep');
  const metalAu = must<HTMLButtonElement>('pl-metal-au');
  const metalAg = must<HTMLButtonElement>('pl-metal-ag');
  const shapeSlider = must<HTMLInputElement>('pl-shape');
  const shapeOut = must('pl-shape-out');
  const mediumBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-medium-ri]'));
  const pinBtn = must<HTMLButtonElement>('pl-pin');
  const peaksBtn = must<HTMLButtonElement>('pl-peaks-toggle');
  const pauseBtn = must<HTMLButtonElement>('pl-pause');
  const resetBtn = must<HTMLButtonElement>('pl-reset');
  const advancedToggle = must<HTMLButtonElement>('pl-advanced-toggle');
  const advancedDrawer = must('pl-advanced');
  const diaSlider = must<HTMLInputElement>('pl-dia');
  const diaOut = must('pl-dia-out');
  const polSlider = must<HTMLInputElement>('pl-pol');
  const polOut = must('pl-pol-out');
  const riSlider = must<HTMLInputElement>('pl-ri');
  const riOut = must('pl-ri-out');
  const roPeak = must('pl-ro-peak');
  const roPeak2 = must('pl-ro-peak2');
  const roFwhm = must('pl-ro-fwhm');
  const roAmp = must('pl-ro-amp');
  const roPhase = must('pl-ro-phase');

  const stage = createParticleStage(stageCanvas);

  // ---- UI-only flags --------------------------------------------------------
  let revealPeaks = false;
  let sweeping = false;
  let simTime = 0;
  let lastTick = performance.now();
  let dirty = true;
  let lastPinnedLabel = '';

  const plot = createSpectrumPlot({
    container: plotContainer,
    onProbeChange: (nm: number) => store.set({ wavelengthNm: nm }),
  });

  function announce(message: string): void {
    statusEl.textContent = message;
  }

  // ---- Render ----------------------------------------------------------------
  function render(): void {
    const state = store.get();
    const result = spectrumFor(state);
    const pinned = store.getPinned();
    const pinnedResult = pinned ? spectrumFor(pinned.state) : null;
    const vialName = describeVialColor(result.rgb);
    const modes = sampleModes(sampleOf(state), state.polarisationDeg);
    const response = modeFieldResponse(modes, state.wavelengthNm);
    const region = spectralRegion(state.wavelengthNm);
    const band = bandName(state.wavelengthNm);

    // Spectrum plot
    plot.update({
      sampleSignature: signatureOf(state),
      extinctionAt: result.extinctionAt,
      pinned: pinnedResult
        ? { label: pinned?.label ?? 'Reference', extinctionAt: pinnedResult.extinctionAt }
        : null,
      probeNm: state.wavelengthNm,
      showPeaks: revealPeaks,
      peaks: {
        lambdaT: result.lambdaT,
        widthT: result.widthT,
        lambdaL: result.lambdaL,
        widthL: result.widthL,
      },
      ariaSummary:
        `Illustrative extinction spectrum from 350 to 1100 nanometres. ` +
        `Probe at ${Math.round(state.wavelengthNm)} nanometres. ` +
        (result.lambdaL !== null
          ? `Peaks near ${Math.round(result.lambdaT)} and ${Math.round(result.lambdaL)} nanometres.`
          : `Peak near ${Math.round(result.lambdaT)} nanometres.`) +
        (pinnedResult ? ` Pinned reference peak near ${Math.round(pinnedResult.lambdaT)} nanometres.` : ''),
    });

    // Interpretation + stage
    interpretEl.textContent = interpretProbe(result, state.wavelengthNm);
    stage.render({
      wavelengthNm: state.wavelengthNm,
      amplitude: Math.min(1.4, response.amplitude),
      phaseLag: response.phaseLag,
      timeSec: reducedMotion.matches ? 0 : simTime,
      isRod: result.isRod,
      ar: state.ar,
      diaNm: state.diaNm,
      metal: state.metal,
      polarisationDeg: state.polarisationDeg,
      vialRgb: result.rgb,
      vialName,
    });

    // Controls (two-way sync)
    const wlRounded = Math.round(state.wavelengthNm);
    if (wavelengthSlider.value !== String(wlRounded)) wavelengthSlider.value = String(wlRounded);
    if (document.activeElement !== wavelengthNum) wavelengthNum.value = String(wlRounded);
    const invisible = region !== 'visible';
    // Colour-band pill only — the nm value lives in the number input, no duplicates.
    wavelengthOut.textContent = `${band}${invisible ? ' · invisible' : ''}`;
    wavelengthOut.dataset.region = region;

    if (shapeSlider.value !== String(state.ar)) shapeSlider.value = String(state.ar);
    shapeOut.textContent = state.ar <= 1.05 ? 'Sphere' : `${state.ar.toFixed(2)}× rod`;
    metalAu.setAttribute('aria-pressed', String(state.metal === 'Au'));
    metalAg.setAttribute('aria-pressed', String(state.metal === 'Ag'));
    for (const btn of mediumBtns) {
      const ri = Number(btn.dataset.mediumRi);
      btn.setAttribute('aria-pressed', String(Math.abs(ri - state.ri) < 0.005));
    }

    if (diaSlider.value !== String(state.diaNm)) diaSlider.value = String(state.diaNm);
    diaOut.textContent = `${state.diaNm} nm`;
    if (polSlider.value !== String(state.polarisationDeg)) polSlider.value = String(state.polarisationDeg);
    polOut.textContent = `${Math.round(state.polarisationDeg)}°`;
    if (riSlider.value !== state.ri.toFixed(2)) riSlider.value = state.ri.toFixed(2);
    riOut.textContent = state.ri.toFixed(2);
    advancedDrawer.hidden = !state.advanced;
    advancedToggle.setAttribute('aria-expanded', String(state.advanced));

    // Readouts
    roPeak.textContent = `${Math.round(result.lambdaT)} nm`;
    roPeak2.textContent = result.lambdaL !== null ? `${Math.round(result.lambdaL)} nm` : '—';
    roFwhm.textContent =
      result.lambdaL !== null
        ? `T ${Math.round(2 * result.widthT)} · L ${Math.round(2 * result.widthL)} nm`
        : `${Math.round(2 * result.widthT)} nm`;
    roAmp.textContent = `${Math.round(Math.min(1, response.amplitude) * 100)}%`;
    roPhase.textContent = `${Math.round((response.phaseLag * 180) / Math.PI)}°`;

    // Pin button + delta (announced once per pin, not every frame)
    if (pinned) {
      pinBtn.textContent = 'Remove saved';
      if (pinned.label !== lastPinnedLabel && pinnedResult) {
        const delta = Math.round(result.lambdaT - pinnedResult.lambdaT);
        announce(
          `Comparing with ${pinned.label}: this one peaks ${delta >= 0 ? '+' : ''}${delta} nm from the saved sample.`,
        );
        lastPinnedLabel = pinned.label;
      }
    } else {
      pinBtn.textContent = 'Save to compare';
      lastPinnedLabel = '';
    }
    peaksBtn.textContent = revealPeaks ? 'Hide peak' : 'Show peak';
    peaksBtn.setAttribute('aria-pressed', String(revealPeaks));
    pauseBtn.textContent = state.paused ? 'Play' : 'Pause';
    pauseBtn.setAttribute('aria-pressed', String(state.paused));
    sweepBtn.textContent = sweeping ? 'Stop sweep' : 'Sweep';
    sweepBtn.setAttribute('aria-pressed', String(sweeping));
  }

  store.subscribe(() => {
    dirty = true;
  });

  // ---- Control binding --------------------------------------------------------
  wavelengthSlider.addEventListener('input', () => {
    store.set({ wavelengthNm: Number(wavelengthSlider.value) });
  });
  wavelengthNum.addEventListener('change', () => {
    store.set({ wavelengthNm: Number(wavelengthNum.value) });
  });

  sweepBtn.addEventListener('click', () => {
    sweeping = !sweeping;
    if (sweeping && store.get().wavelengthNm >= WAVELENGTH_MAX - 1) {
      store.set({ wavelengthNm: WAVELENGTH_MIN });
    }
    announce(sweeping ? 'Sweeping through the colours…' : 'Sweep stopped.');
    dirty = true;
  });

  metalAu.addEventListener('click', () => store.set({ metal: 'Au' }));
  metalAg.addEventListener('click', () => store.set({ metal: 'Ag' }));

  shapeSlider.addEventListener('input', () => {
    store.set({ ar: Number(shapeSlider.value) });
  });

  for (const btn of mediumBtns) {
    btn.addEventListener('click', () => {
      store.set({ ri: Number(btn.dataset.mediumRi) });
    });
  }

  pinBtn.addEventListener('click', () => {
    if (store.getPinned()) {
      store.clearPin();
      announce('Saved reference removed.');
    } else {
      const state = store.get();
      const shape = state.ar <= 1.05 ? 'sphere' : 'nanorod';
      const medium = state.ri <= 1.05 ? 'air' : state.ri <= 1.42 ? 'water' : 'glass';
      const ref = store.pin(
        `${state.metal === 'Au' ? 'Gold' : 'Silver'} ${shape} in ${medium}`,
      );
      announce(`Saved: ${ref.label}. Now change the metal, shape or liquid to compare.`);
    }
  });

  peaksBtn.addEventListener('click', () => {
    revealPeaks = !revealPeaks;
    dirty = true;
  });

  pauseBtn.addEventListener('click', () => {
    store.set({ paused: !store.get().paused });
  });

  resetBtn.addEventListener('click', () => {
    sweeping = false;
    revealPeaks = false;
    store.reset();
    announce('Back to the start: a gold sphere in water.');
  });

  advancedToggle.addEventListener('click', () => {
    store.set({ advanced: !store.get().advanced });
  });

  diaSlider.addEventListener('input', () => store.set({ diaNm: Number(diaSlider.value) }));
  polSlider.addEventListener('input', () => store.set({ polarisationDeg: Number(polSlider.value) }));
  riSlider.addEventListener('input', () => store.set({ ri: Number(riSlider.value) }));

  for (const pill of document.querySelectorAll<HTMLButtonElement>('.pl-pill')) {
    pill.addEventListener('click', () => {
      const scenario = SCENARIOS.find((s) => s.id === pill.dataset.scenario);
      if (!scenario) return;
      store.set(scenario.patch);
      announce(scenario.announce);
    });
  }

  // ---- Chapter switcher ---------------------------------------------------------
  const chapterBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[data-chapter]'),
  );
  const panels: Record<string, HTMLElement> = {
    lsp: must('pl-panel-lspr'),
    hamr: must('pl-panel-hamr'),
  };
  function selectChapter(id: string): void {
    for (const btn of chapterBtns) {
      const selected = btn.dataset.chapter === id;
      btn.setAttribute('aria-selected', String(selected));
      btn.classList.toggle('is-active', selected);
    }
    panels.lsp.hidden = id !== 'lsp';
    panels.hamr.hidden = id !== 'hamr';
  }
  for (const btn of chapterBtns) {
    btn.addEventListener('click', () => selectChapter(btn.dataset.chapter ?? 'lsp'));
  }
  selectChapter('lsp');

  // ---- Animation clock -------------------------------------------------------------
  function tick(now: number): void {
    const dt = Math.min(0.1, (now - lastTick) / 1000);
    lastTick = now;
    const state = store.get();

    if (!document.hidden) {
      if (sweeping) {
        const next = state.wavelengthNm + SWEEP_NM_PER_SEC * dt;
        if (next >= WAVELENGTH_MAX) {
          store.set({ wavelengthNm: WAVELENGTH_MAX });
          sweeping = false;
          announce('Sweep finished at 1100 nm.');
        } else {
          store.set({ wavelengthNm: next });
        }
      }
      if (!state.paused && !reducedMotion.matches) {
        simTime += dt;
        dirty = true;
      }
      if (dirty || (!state.paused && !reducedMotion.matches)) {
        render();
        dirty = false;
      }
    }
    requestAnimationFrame(tick);
  }

  window.addEventListener('resize', () => stage.resize());
  document.addEventListener('visibilitychange', () => {
    lastTick = performance.now();
    dirty = true;
  });

  render();
  requestAnimationFrame(tick);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}