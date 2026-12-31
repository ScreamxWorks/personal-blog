/**
 * Plasmonics Lab browser entry (Part 1: LSPR — Guided Story + Full Lab).
 * Mounts the optical-chamber stage + theme-aware SVG spectrum plot, binds
 * tactile controls, 4-beat guided discovery, sweep, save-to-compare, and
 * the Advanced drawer. Physics & state remain pure and unit-tested.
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
import {
  BEAT4_REF_NM,
  createStoryStore,
  isBeat1Solved,
  isBeat2Solved,
  isBeat3Solved,
  isBeat4Solved,
  shrinkNmFromProgress,
  shrinkReadout,
  type BeatId,
  type StoryState,
} from './state/story.ts';
import { createParticleStage, type AnyStageFrame } from './views/particleStage.ts';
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

const SWEEP_NM_PER_SEC = 140;
const LAB_WL_MIN = 350;
const LAB_WL_MAX = 1100;
const STORY_WL_MIN = 380;
const STORY_WL_MAX = 750;

const GOLD_TARGET_PEAK_NM = computeLSPR({
  metal: 'Au',
  dia: 24,
  ar: 1.0,
  ri: 1.33,
}).lambdaT;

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
    announce: 'Gold spheres in water, probed with red light.',
  },
  {
    id: 'silver',
    label: 'Yellow silver (water)',
    patch: { metal: 'Ag', ar: 1.0, ri: 1.33, diaNm: 20, wavelengthNm: 650 },
    announce: 'Silver spheres in water — compare where its peak sits.',
  },
  {
    id: 'rod',
    label: 'Gold nanorod (IR)',
    patch: { metal: 'Au', ar: 3.1, ri: 1.33, diaNm: 40, wavelengthNm: 650 },
    announce: 'Gold nanorod — a second, near-infrared peak appears.',
  },
  {
    id: 'hamr',
    label: '830 nm HAMR antenna',
    patch: { metal: 'Au', ar: 3.14, ri: 1.33, diaNm: 40, wavelengthNm: 830 },
    announce: 'A gold nanorod tuned near 830 nm — the HAMR hard-drive laser.',
  },
];

function init(): void {
  const store = createStore();
  const story = createStoryStore();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // ---- Core handles -------------------------------------------------------
  const lsprPanel = must('pl-panel-lspr');
  const stageCanvas = must<HTMLCanvasElement>('pl-stage-canvas');
  const plotContainer = must('pl-plot');
  const plotPanel = must('pl-plot-panel');
  const interpretEl = must('pl-interpret');
  const statusEl = must('pl-status');

  // Story chrome
  const storyNav = must('pl-story-nav');
  const storyHead = must('pl-story-head');
  const labHead = must('pl-lab-head');
  const storyControls = must('pl-story-controls');
  const controlsAside = must('pl-controls-aside');
  const storySkipBtn = must<HTMLButtonElement>('pl-story-skip');
  const storyDots = Array.from(document.querySelectorAll<HTMLButtonElement>('.story-dot[data-story-beat]'));
  const storyCopies = Array.from(document.querySelectorAll<HTMLElement>('.story-copy[data-story-beat]'));
  const storyPanels = Array.from(document.querySelectorAll<HTMLElement>('.story-ctl-panel[data-story-beat]'));
  const reactionBox = must('pl-story-reaction');
  const reactionText = must('pl-story-reaction-text');
  const reactionActions = must('pl-story-reaction-actions');

  const shrinkSlider = must<HTMLInputElement>('pl-story-shrink');
  const shrinkOut = must('pl-story-shrink-out');
  const storyWavelength = must<HTMLInputElement>('pl-story-wavelength');
  const storyWavelengthOut = must('pl-story-wavelength-out');
  const storySweepBtn = must<HTMLButtonElement>('pl-story-sweep');
  const storyMetalBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-story-metal]'));
  const storyShape = must<HTMLInputElement>('pl-story-shape');
  const storyShapeOut = must('pl-story-shape-out');

  // Lab controls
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

  let revealPeaks = false;
  let sweeping = false;
  let simTime = 0;
  let lastTick = performance.now();
  let dirty = true;
  let lastPinnedLabel = '';
  let lastMode = '';
  let renderedReactionBeat: BeatId | null = null;
  const solvedBeats = new Set<BeatId>();

  const plot = createSpectrumPlot({
    container: plotContainer,
    onProbeChange: (nm: number) => store.set({ wavelengthNm: nm }),
  });

  function announce(message: string): void {
    statusEl.textContent = message;
  }

  function applyBeatEntry(beat: BeatId): void {
    sweeping = false;
    if (beat === 1) {
      store.set({ metal: 'Au', ar: 1.0, diaNm: 24, ri: 1.33, wavelengthNm: 660 });
    } else if (beat === 2) {
      store.set({ metal: 'Au', ar: 1.0, diaNm: 24, ri: 1.33, wavelengthNm: 660 });
    } else if (beat === 3) {
      store.set({ metal: 'Au', ar: 1.0, diaNm: 24, ri: 1.33 });
    } else if (beat === 4) {
      store.set({ metal: 'Au', ar: 1.0, diaNm: 40, ri: 1.33, wavelengthNm: 650 });
    }
  }

  function gotoBeat(beat: BeatId): void {
    if (beat > story.get().unlocked) return;
    story.set({ beat });
    applyBeatEntry(beat);
    renderedReactionBeat = null;
    dirty = true;
  }

  const REACTION_NEXT: Record<BeatId, { text: string; button: string; run: () => void }> = {
    1: {
      text: 'Same gold. Totally different colour. Why?',
      button: 'Find out →',
      run: () => gotoBeat(2),
    },
    2: {
      text: 'Boom — ~522 nm green! You found gold’s secret rhythm.',
      button: 'Why does that make it RED? →',
      run: () => gotoBeat(3),
    },
    3: {
      text: 'Silver steals blue → leaves bright yellow. Stained-glass makers used this exact trick.',
      button: 'Now stretch it →',
      run: () => gotoBeat(4),
    },
    4: {
      text: 'Gone — invisible infrared (~830 nm). Modern 30 TB hard drives focus lasers with this exact gold antenna.',
      button: '',
      run: () => {},
    },
  };

  function populateReaction(beat: BeatId): void {
    if (renderedReactionBeat === beat) return;
    renderedReactionBeat = beat;
    const reaction = REACTION_NEXT[beat];
    reactionText.textContent = reaction.text;
    reactionActions.replaceChildren();
    if (beat === 4) {
      const labBtn = document.createElement('button');
      labBtn.type = 'button';
      labBtn.className = 'btn btn-primary';
      labBtn.textContent = 'Open Full Lab';
      labBtn.addEventListener('click', () => {
        story.set({ mode: 'lab' });
        dirty = true;
      });
      const hamrBtn = document.createElement('button');
      hamrBtn.type = 'button';
      hamrBtn.className = 'btn';
      hamrBtn.textContent = 'Part 2 Preview →';
      hamrBtn.addEventListener('click', () => selectChapter('hamr'));
      reactionActions.append(labBtn, hamrBtn);
    } else {
      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'btn btn-primary';
      nextBtn.textContent = reaction.button;
      nextBtn.addEventListener('click', reaction.run);
      reactionActions.append(nextBtn);
    }
  }

  function markSolved(beat: BeatId): void {
    if (solvedBeats.has(beat)) return;
    solvedBeats.add(beat);
    story.solve(beat);
    if (beat === 2 && sweeping) sweeping = false;
    renderedReactionBeat = null;
    announce(REACTION_NEXT[beat].text);
    dirty = true;
  }

  function checkSolves(state: Readonly<LabState>): void {
    const s = story.get();
    if (s.mode !== 'story') return;
    if (s.beat === 1 && isBeat1Solved(shrinkNmFromProgress(s.shrinkProgress))) {
      markSolved(1);
    } else if (s.beat === 2 && isBeat2Solved(state.wavelengthNm, GOLD_TARGET_PEAK_NM)) {
      markSolved(2);
    } else if (s.beat === 3 && isBeat3Solved(state.metal)) {
      markSolved(3);
    } else if (s.beat === 4) {
      const result = spectrumFor(state);
      if (isBeat4Solved(result.lambdaL)) markSolved(4);
    }
  }

  function syncStoryChrome(): void {
    const s = story.get();
    const inStory = s.mode === 'story';

    lsprPanel.dataset.mode = s.mode;
    storyHead.hidden = !inStory;
    storyControls.hidden = !inStory;
    labHead.hidden = inStory;
    controlsAside.hidden = inStory;
    plotPanel.hidden = inStory && s.beat !== 4;

    storySkipBtn.textContent = inStory ? 'Full Lab' : '← Guided Story';

    if (lastMode !== s.mode) {
      lastMode = s.mode;
      requestAnimationFrame(() => stage.resize());
    }

    for (let i = 0; i < storyDots.length; i++) {
      const dot = storyDots[i];
      const beat = (i + 1) as BeatId;
      const locked = beat > s.unlocked;
      dot.disabled = locked;
      dot.classList.toggle('is-current', inStory && s.beat === beat);
      dot.classList.toggle('is-done', solvedBeats.has(beat));
      dot.setAttribute('aria-current', inStory && s.beat === beat ? 'step' : 'false');
    }

    for (const copy of storyCopies) {
      copy.hidden = !inStory || Number(copy.dataset.storyBeat) !== s.beat;
    }
    for (const panel of storyPanels) {
      panel.hidden = !inStory || Number(panel.dataset.storyBeat) !== s.beat;
    }

    const showReaction = inStory && solvedBeats.has(s.beat);
    if (showReaction) {
      populateReaction(s.beat);
    }
    reactionBox.dataset.visible = String(showReaction);
  }

  function storyFrame(state: Readonly<LabState>, s: Readonly<StoryState>): AnyStageFrame {
    const result = spectrumFor(state);
    const timeSec = reducedMotion.matches ? 0 : simTime;

    if (s.beat === 1) {
      return { mode: 'shrink', sizeNm: shrinkNmFromProgress(s.shrinkProgress), timeSec };
    }
    if (s.beat === 3) {
      return {
        mode: 'beam',
        metal: state.metal,
        lambdaT: result.lambdaT,
        rgb: result.rgb,
        transmittedName: describeVialColor(result.rgb),
        timeSec,
      };
    }
    const modes = sampleModes(sampleOf(state), state.polarisationDeg);
    const response = modeFieldResponse(modes, state.wavelengthNm);
    return {
      mode: 'particle',
      wavelengthNm: state.wavelengthNm,
      amplitude: Math.min(1.4, response.amplitude),
      phaseLag: response.phaseLag,
      timeSec,
      isRod: result.isRod,
      ar: state.ar,
      diaNm: state.diaNm,
      metal: state.metal,
      polarisationDeg: state.polarisationDeg,
      vialRgb: result.rgb,
      vialName: describeVialColor(result.rgb),
      showVialSwatch: s.beat !== 2,
    };
  }

  function render(): void {
    const state = store.get();
    const s = story.get();
    const inStory = s.mode === 'story';
    const result = spectrumFor(state);
    const pinned = store.getPinned();
    const pinnedResult = pinned ? spectrumFor(pinned.state) : null;
    const vialName = describeVialColor(result.rgb);
    const modes = sampleModes(sampleOf(state), state.polarisationDeg);
    const response = modeFieldResponse(modes, state.wavelengthNm);
    const region = spectralRegion(state.wavelengthNm);
    const band = bandName(state.wavelengthNm);

    checkSolves(state);
    syncStoryChrome();

    const showPlot = !inStory || s.beat === 4;
    if (showPlot) {
      plot.update({
        sampleSignature: signatureOf(state),
        extinctionAt: result.extinctionAt,
        pinned: pinnedResult
          ? { label: pinned?.label ?? 'Reference', extinctionAt: pinnedResult.extinctionAt }
          : null,
        probeNm: state.wavelengthNm,
        showPeaks: inStory ? true : revealPeaks,
        peaks: {
          lambdaT: result.lambdaT,
          widthT: result.widthT,
          lambdaL: result.lambdaL,
          widthL: result.widthL,
        },
        marker:
          inStory && s.beat === 4
            ? { nm: BEAT4_REF_NM, label: `HAMR laser · ${BEAT4_REF_NM} nm` }
            : null,
        ariaSummary:
          `Illustrative extinction spectrum from 350 to 1100 nanometres. ` +
          `Probe at ${Math.round(state.wavelengthNm)} nanometres. ` +
          (result.lambdaL !== null
            ? `Peaks near ${Math.round(result.lambdaT)} and ${Math.round(result.lambdaL)} nanometres.`
            : `Peak near ${Math.round(result.lambdaT)} nanometres.`),
      });
    }

    interpretEl.textContent = interpretProbe(result, state.wavelengthNm);
    stage.render(
      inStory
        ? storyFrame(state, s)
        : {
            mode: 'particle',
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
            showVialSwatch: true,
          },
    );

    const wlRounded = Math.round(state.wavelengthNm);
    if (wavelengthSlider.value !== String(wlRounded)) wavelengthSlider.value = String(wlRounded);
    if (document.activeElement !== wavelengthNum) wavelengthNum.value = String(wlRounded);
    const invisible = region !== 'visible';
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

    roPeak.textContent = `${Math.round(result.lambdaT)} nm`;
    roPeak2.textContent = result.lambdaL !== null ? `${Math.round(result.lambdaL)} nm` : '—';
    roFwhm.textContent =
      result.lambdaL !== null
        ? `T ${Math.round(2 * result.widthT)} · L ${Math.round(2 * result.widthL)} nm`
        : `${Math.round(2 * result.widthT)} nm`;
    roAmp.textContent = `${Math.round(Math.min(1, response.amplitude) * 100)}%`;
    roPhase.textContent = `${Math.round((response.phaseLag * 180) / Math.PI)}°`;

    if (pinned) {
      pinBtn.textContent = 'Remove saved';
      if (pinned.label !== lastPinnedLabel && pinnedResult) {
        const delta = Math.round(result.lambdaT - pinnedResult.lambdaT);
        announce(`Comparing with ${pinned.label}: peak shifted ${delta >= 0 ? '+' : ''}${delta} nm.`);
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
    sweepBtn.textContent = sweeping ? 'Stop' : 'Sweep';
    sweepBtn.setAttribute('aria-pressed', String(sweeping));

    if (inStory) {
      const shrinkPct = Math.round(s.shrinkProgress * 1000);
      if (shrinkSlider.value !== String(shrinkPct)) shrinkSlider.value = String(shrinkPct);
      shrinkOut.textContent = shrinkReadout(shrinkNmFromProgress(s.shrinkProgress));

      const clampedStoryWl = Math.min(STORY_WL_MAX, Math.max(STORY_WL_MIN, wlRounded));
      if (storyWavelength.value !== String(clampedStoryWl)) {
        storyWavelength.value = String(clampedStoryWl);
      }
      storyWavelengthOut.textContent = `${wlRounded} nm · ${band}`;
      storySweepBtn.textContent = sweeping ? 'Stop' : 'Auto-sweep';
      storySweepBtn.setAttribute('aria-pressed', String(sweeping));

      for (const btn of storyMetalBtns) {
        btn.setAttribute('aria-pressed', String(btn.dataset.storyMetal === state.metal));
      }

      if (storyShape.value !== String(state.ar)) storyShape.value = String(state.ar);
      storyShapeOut.textContent =
        state.ar <= 1.05 ? 'Sphere (1.0×)' : `Nanorod (${state.ar.toFixed(2)}×)`;
    }
  }

  store.subscribe(() => {
    dirty = true;
  });
  story.subscribe(() => {
    dirty = true;
  });

  // ---- Story bindings -----------------------------------------------------
  shrinkSlider.addEventListener('input', () => {
    story.set({ shrinkProgress: Number(shrinkSlider.value) / 1000 });
  });

  storyWavelength.addEventListener('input', () => {
    sweeping = false;
    store.set({ wavelengthNm: Number(storyWavelength.value) });
  });

  storySweepBtn.addEventListener('click', () => {
    sweeping = !sweeping;
    if (sweeping) {
      const cur = store.get().wavelengthNm;
      if (cur >= STORY_WL_MAX - 2 || cur < STORY_WL_MIN) {
        store.set({ wavelengthNm: STORY_WL_MIN });
      }
    }
    dirty = true;
  });

  for (const btn of storyMetalBtns) {
    btn.addEventListener('click', () => {
      store.set({ metal: btn.dataset.storyMetal === 'Ag' ? 'Ag' : 'Au' });
    });
  }

  storyShape.addEventListener('input', () => {
    const ar = Number(storyShape.value);
    const nextRes = computeLSPR({ ...sampleOf(store.get()), ar });
    // In Beat 4, track the stretched peak gently with the probe so the particle stays visibly alive
    store.set({ ar, wavelengthNm: Math.round(nextRes.lambdaL ?? nextRes.lambdaT) });
  });

  storySkipBtn.addEventListener('click', () => {
    sweeping = false;
    story.set({ mode: story.get().mode === 'story' ? 'lab' : 'story' });
    dirty = true;
  });

  for (const dot of storyDots) {
    dot.addEventListener('click', () => {
      const beat = Number(dot.dataset.storyBeat) as BeatId;
      story.set({ mode: 'story' });
      gotoBeat(beat);
    });
  }

  // ---- Lab bindings -------------------------------------------------------
  wavelengthSlider.addEventListener('input', () => {
    sweeping = false;
    store.set({ wavelengthNm: Number(wavelengthSlider.value) });
  });
  wavelengthNum.addEventListener('change', () => {
    sweeping = false;
    store.set({ wavelengthNm: Number(wavelengthNum.value) });
  });

  sweepBtn.addEventListener('click', () => {
    sweeping = !sweeping;
    if (sweeping && store.get().wavelengthNm >= LAB_WL_MAX - 1) {
      store.set({ wavelengthNm: LAB_WL_MIN });
    }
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
      const ref = store.pin(`${state.metal === 'Au' ? 'Gold' : 'Silver'} ${shape} in ${medium}`);
      announce(`Saved: ${ref.label}.`);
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
    announce('Reset to gold sphere in water.');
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

  // ---- Chapter switcher ---------------------------------------------------
  const chapterBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-chapter]'));
  const panels: Record<string, HTMLElement> = {
    lsp: lsprPanel,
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
    storyNav.hidden = id !== 'lsp';
    if (id === 'lsp') requestAnimationFrame(() => stage.resize());
  }
  for (const btn of chapterBtns) {
    btn.addEventListener('click', () => selectChapter(btn.dataset.chapter ?? 'lsp'));
  }
  selectChapter('lsp');

  // ---- Animation clock ----------------------------------------------------
  function tick(now: number): void {
    const dt = Math.min(0.1, (now - lastTick) / 1000);
    lastTick = now;
    const state = store.get();
    const s = story.get();

    if (!document.hidden) {
      if (sweeping) {
        const minWl = s.mode === 'story' ? STORY_WL_MIN : LAB_WL_MIN;
        const maxWl = s.mode === 'story' ? STORY_WL_MAX : LAB_WL_MAX;
        const next = state.wavelengthNm + SWEEP_NM_PER_SEC * dt;
        if (next >= maxWl) {
          store.set({ wavelengthNm: maxWl });
          sweeping = false;
        } else {
          store.set({ wavelengthNm: Math.max(minWl, next) });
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

  applyBeatEntry(1);
  render();
  requestAnimationFrame(tick);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
