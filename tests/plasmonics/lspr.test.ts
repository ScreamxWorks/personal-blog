/**
 * Milestone 1 tests for the Plasmonics Lab physics + state.
 * Run with: npm run test:plasmonics
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_DAMPING_RATIO,
  bandName,
  computeLSPR,
  describeVialColor,
  interpretProbe,
  modeFieldResponse,
  oscillatorResponse,
  sampleModes,
  spectralRegion,
  wavelengthToHex,
  type LsprSample,
} from '../../src/labs/plasmonics/physics/lspr.ts';
import { createStore, DEFAULT_STATE } from '../../src/labs/plasmonics/state/store.ts';
import {
  capsulePoints,
  diameterScale,
  particleRadii,
} from '../../src/labs/plasmonics/views/particleStage.ts';

const GOLD_WATER: LsprSample = { metal: 'Au', dia: 24, ar: 1.0, ri: 1.33 };
const SILVER_WATER: LsprSample = { metal: 'Ag', dia: 20, ar: 1.0, ri: 1.33 };
const GOLD_ROD: LsprSample = { metal: 'Au', dia: 40, ar: 3.1, ri: 1.33 };

/* --------------------------------------------------------------------------
 * Driven damped oscillator
 * ------------------------------------------------------------------------ */

test('oscillator: amplitude is normalised to 1 exactly at resonance', () => {
  const { amplitude } = oscillatorResponse(520, 520);
  assert.ok(Math.abs(amplitude - 1) < 1e-9, `expected amplitude 1, got ${amplitude}`);
});

test('oscillator: phase lag passes through 90° at resonance', () => {
  const { phaseLag } = oscillatorResponse(520, 520);
  const expected = Math.PI / 2;
  assert.ok(
    Math.abs(phaseLag - expected) < 1e-9,
    `expected π/2 at resonance, got ${phaseLag}`,
  );
});

test('oscillator: phase runs 0° below resonance to 180° above it', () => {
  const below = oscillatorResponse(1000, 520); // 1000 nm is lower frequency
  const atRes = oscillatorResponse(520, 520);
  const above = oscillatorResponse(400, 520); // 400 nm is higher frequency
  assert.ok(below.phaseLag < 0.2, `below resonance should lag ~0, got ${below.phaseLag}`);
  // Finite damping keeps the high-frequency lag short of exactly π, but it
  // must sit between resonance (π/2) and π, and phase must be monotonic.
  assert.ok(above.phaseLag > Math.PI / 2, `above resonance must exceed 90°, got ${above.phaseLag}`);
  assert.ok(above.phaseLag < Math.PI + 1e-12, 'phaseLag must stay within [0, π]');
  assert.ok(below.phaseLag < atRes.phaseLag && atRes.phaseLag < above.phaseLag);
});

test('oscillator: amplitude falls away from resonance', () => {
  const onRes = oscillatorResponse(520, 520).amplitude;
  const offRes = oscillatorResponse(650, 520).amplitude;
  assert.ok(offRes < onRes, 'off-resonance amplitude must be below 1');
});

test('modeFieldResponse: a single mode driven at its resonance returns amplitude 1', () => {
  const modes = sampleModes(GOLD_WATER, 0);
  const response = modeFieldResponse(modes, modes[0].lambda0);
  assert.ok(Math.abs(response.amplitude - 1) < 1e-9);
  assert.ok(Math.abs(response.phaseLag - Math.PI / 2) < 1e-9);
});

/* --------------------------------------------------------------------------
 * Sphere vs rod polarisation behaviour
 * ------------------------------------------------------------------------ */

test('sphere: exactly one transverse mode, invariant under polarisation', () => {
  const at0 = sampleModes(GOLD_WATER, 0);
  const at45 = sampleModes(GOLD_WATER, 45);
  const at90 = sampleModes(GOLD_WATER, 90);
  assert.equal(at0.length, 1);
  assert.equal(at0[0].axis, 'transverse');
  assert.equal(at0[0].weight, 1);
  assert.deepEqual(at45[0], at0[0]);
  assert.deepEqual(at90[0], at0[0]);
  // The combined field response is identical at every angle:
  const probe = at0[0].lambda0 + 30;
  assert.deepEqual(
    modeFieldResponse(at0, probe),
    modeFieldResponse(at90, probe),
  );
});

test('rod: 0° drives only the longitudinal mode, 90° only the transverse mode', () => {
  const along = sampleModes(GOLD_ROD, 0);
  const across = sampleModes(GOLD_ROD, 90);
  assert.deepEqual(along.map((m) => m.axis), ['longitudinal']);
  assert.deepEqual(across.map((m) => m.axis), ['transverse']);
  assert.ok(along[0].weight > 0.999);
  assert.ok(across[0].weight > 0.999);
});

test('rod: at 45° both modes share equal cos²/sin² weights (0.5 each)', () => {
  const modes = sampleModes(GOLD_ROD, 45);
  assert.equal(modes.length, 2);
  for (const m of modes) {
    assert.ok(Math.abs(m.weight - 0.5) < 1e-9, `${m.axis} weight ${m.weight}`);
  }
  assert.ok(modes[0].lambda0 !== modes[1].lambda0, 'rod modes must sit at different wavelengths');
});

test('rod: longitudinal resonance is red-shifted past the transverse one', () => {
  const spectrum = computeLSPR(GOLD_ROD);
  assert.equal(spectrum.isRod, true);
  assert.ok(spectrum.lambdaL !== null);
  assert.ok(spectrum.lambdaL > spectrum.lambdaT);
});

/* --------------------------------------------------------------------------
 * UV / IR honesty — invisible light is never given a visible colour
 * ------------------------------------------------------------------------ */

test('wavelengthToHex returns a colour only inside the visible band', () => {
  assert.notEqual(wavelengthToHex(550), null);
  assert.notEqual(wavelengthToHex(400), null);
  assert.notEqual(wavelengthToHex(740), null);
  assert.equal(wavelengthToHex(379), null); // ultraviolet
  assert.equal(wavelengthToHex(300), null);
  assert.equal(wavelengthToHex(751), null); // near-infrared
  assert.equal(wavelengthToHex(1100), null);
});

test('spectralRegion labels UV and near-IR honestly', () => {
  assert.equal(spectralRegion(300), 'ultraviolet');
  assert.equal(spectralRegion(650), 'visible');
  assert.equal(spectralRegion(900), 'near-infrared');
  assert.equal(bandName(300), 'Ultraviolet');
  assert.equal(bandName(900), 'Near-IR');
});

/* --------------------------------------------------------------------------
 * Colour naming — no "Warm Rose" catch-all
 * ------------------------------------------------------------------------ */

test('describeVialColor: distinct names for gold-water vs silver-water', () => {
  const goldName = describeVialColor(computeLSPR(GOLD_WATER).rgb);
  const silverName = describeVialColor(computeLSPR(SILVER_WATER).rgb);
  assert.notEqual(goldName, silverName, 'gold and silver sols must not share a colour name');
});

test('describeVialColor: no misleading catch-all appears anywhere', () => {
  const cases: Array<[number, number, number]> = [
    computeLSPR(GOLD_WATER).rgb,
    computeLSPR(SILVER_WATER).rgb,
    computeLSPR(GOLD_ROD).rgb,
    computeLSPR({ metal: 'Au', dia: 80, ar: 1.0, ri: 1.52 }).rgb,
    [128, 128, 128],
    [255, 255, 255],
    [20, 20, 30],
    [250, 250, 10],
  ];
  for (const rgb of cases) {
    const name = describeVialColor(rgb);
    assert.ok(name.length > 0);
    assert.doesNotMatch(name, /Warm Rose/i, 'the v1 "Warm Rose" catch-all must never return');
  }
});

test('computeLSPR: peak wavelengths land where the scenarios claim', () => {
  const gold = computeLSPR(GOLD_WATER);
  assert.ok(
    Math.abs(gold.lambdaT - 520) < 25,
    `gold sphere in water should peak near 520 nm, got ${gold.lambdaT}`,
  );
  const silver = computeLSPR(SILVER_WATER);
  assert.ok(
    Math.abs(silver.lambdaT - 400) < 25,
    `silver sphere in water should peak near 400 nm, got ${silver.lambdaT}`,
  );
});

/* --------------------------------------------------------------------------
 * Interpretation text
 * ------------------------------------------------------------------------ */

test('interpretProbe: punchy plain-English sentences, no lecture', () => {
  const spectrum = computeLSPR(GOLD_WATER);
  for (const wl of [350, 520, 650, 900, 1100]) {
    const sentence = interpretProbe(spectrum, wl);
    assert.ok(sentence.length > 20, `expected a real sentence at ${wl} nm`);
    assert.ok(
      sentence.split(/\s+/).length <= 30,
      `sentence at ${wl} nm should stay short: "${sentence}"`,
    );
    // Lecturer vocabulary must not leak into the Explorer sentence.
    assert.doesNotMatch(sentence, /transverse|longitudinal|FWHM|phase lag|Lorentzian|extinction|resonance/i);
  }
});

test('interpretProbe: a direct hit is celebrated; a miss explains the look', () => {
  const spectrum = computeLSPR(GOLD_WATER);
  const hit = interpretProbe(spectrum, Math.round(spectrum.lambdaT));
  assert.match(hit, /direct hit/i);
  const miss = interpretProbe(spectrum, 1100);
  assert.match(miss, /invisible/i);
});

/* --------------------------------------------------------------------------
 * Stage geometry helpers (smooth capsule nanorod, diameter scaling)
 * ------------------------------------------------------------------------ */

test('diameterScale: maps 10–120 nm to 0.60×–1.35× and clamps', () => {
  assert.ok(Math.abs(diameterScale(10) - 0.6) < 1e-9);
  assert.ok(Math.abs(diameterScale(120) - 1.35) < 1e-9);
  assert.ok(diameterScale(-50) >= 0.6);
  assert.ok(diameterScale(9999) <= 1.35);
  // Monotonically growing
  assert.ok(diameterScale(24) < diameterScale(60));
});

test('particleRadii: ar = 1 is a perfect circle; stretching is smooth and monotonic', () => {
  const baseR = 50;
  const sphere = particleRadii(1.0, 24, baseR);
  assert.equal(sphere.rx, sphere.ry, 'a sphere must be a perfect circle');

  let prevRx = -Infinity;
  let prevRy = Infinity;
  for (let ar = 1.0; ar <= 3.4 + 1e-9; ar += 0.05) {
    const { rx, ry } = particleRadii(ar, 24, baseR);
    assert.ok(rx >= prevRx - 1e-9, 'rx must grow monotonically with ar');
    assert.ok(ry <= prevRy + 1e-9, 'ry must thin monotonically with ar');
    assert.ok(Math.abs(rx / ry - ar) < 1e-9, 'capsule stays parallel-sided: rx = ry·ar');
    prevRx = rx;
    prevRy = ry;
  }
  // No jump between consecutive slider ticks (step 0.05):
  const a = particleRadii(2.0, 24, baseR);
  const b = particleRadii(2.05, 24, baseR);
  assert.ok(Math.abs(b.rx - a.rx) < baseR * 0.05, 'geometry must change smoothly, never jump');
});

test('particleRadii: larger diameter draws a clearly larger particle', () => {
  const small = particleRadii(1.0, 10, 50);
  const large = particleRadii(1.0, 120, 50);
  assert.ok(large.ry > small.ry * 2);
});

test('capsulePoints: circle case sits exactly on the circle', () => {
  const pts = capsulePoints(16, 40, 40, 100, 60);
  for (const p of pts) {
    const d = Math.hypot(p.x - 100, p.y - 60);
    assert.ok(Math.abs(d - 40) < 1e-9, `point off circle: ${d}`);
  }
});

test('capsulePoints: capsule points stay inside the stadium outline and spread evenly', () => {
  const rx = 90;
  const ry = 30;
  const pts = capsulePoints(14, rx, ry, 100, 60);
  for (const p of pts) {
    assert.ok(Math.abs(p.x - 100) <= rx + 1e-9, 'x within capsule width');
    assert.ok(Math.abs(p.y - 60) <= ry + 1e-9, 'y within capsule height');
  }
  // Arc-length spacing: consecutive points along the outline are close.
  let minGap = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    minGap = Math.min(minGap, Math.hypot(p.x - q.x, p.y - q.y));
  }
  assert.ok(minGap > 3, `electrons should not clump, min gap was ${minGap}`);
});

/* --------------------------------------------------------------------------
 * Store: clamping + immutable pinned references
 * ------------------------------------------------------------------------ */

test('store: set clamps every numeric input to its documented range', () => {
  const store = createStore();
  store.set({ wavelengthNm: 99999, diaNm: -5, ar: 0.1, ri: 3, polarisationDeg: 180 });
  const s = store.get();
  assert.equal(s.wavelengthNm, 1100);
  assert.equal(s.diaNm, 10);
  assert.equal(s.ar, 1.0);
  assert.equal(s.ri, 1.75);
  assert.equal(s.polarisationDeg, 90);
});

test('store: pinned reference is deep-frozen and immune to later state changes', () => {
  const store = createStore();
  store.set({ metal: 'Au', wavelengthNm: 700 });
  const pinned = store.pin('gold probe');
  assert.equal(pinned.state.metal, 'Au');
  assert.equal(pinned.state.wavelengthNm, 700);

  // Mutating the frozen snapshot throws in strict mode (ESM is always strict).
  assert.throws(() => {
    (pinned.state as { metal: string }).metal = 'Ag';
  }, TypeError);

  // Later store activity cannot change it either.
  store.set({ metal: 'Ag', wavelengthNm: 400, diaNm: 60 });
  assert.equal(store.getPinned()?.state.metal, 'Au');
  assert.equal(store.getPinned()?.state.wavelengthNm, 700);
  assert.equal(store.getPinned()?.state.diaNm, DEFAULT_STATE.diaNm);
});

test('store: reset restores defaults and clears the pin', () => {
  const store = createStore();
  store.set({ metal: 'Ag', wavelengthNm: 900 });
  store.pin('something');
  store.reset();
  assert.deepEqual(store.get(), DEFAULT_STATE);
  assert.equal(store.getPinned(), null);
});

test('store: clearPin removes the reference', () => {
  const store = createStore();
  store.pin('x');
  assert.notEqual(store.getPinned(), null);
  store.clearPin();
  assert.equal(store.getPinned(), null);
});

test('store: subscribers are notified on change and can unsubscribe', () => {
  const store = createStore();
  let calls = 0;
  const unsubscribe = store.subscribe(() => {
    calls += 1;
  });
  store.set({ wavelengthNm: 600 });
  store.set({ wavelengthNm: 600 }); // no change → no notify
  assert.equal(calls, 1);
  unsubscribe();
  store.set({ wavelengthNm: 500 });
  assert.equal(calls, 1);
});

test('physics default damping stays positive and sub-critical', () => {
  assert.ok(DEFAULT_DAMPING_RATIO > 0 && DEFAULT_DAMPING_RATIO < 0.5);
});