/**
 * Story-feature tests (Milestone 1 polish: the guided 4-beat hook).
 * Run with: npm run test:plasmonics
 *
 * Everything here is pure and deterministic — no DOM involved.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BEAT1_SOLVE_NM,
  BEAT2_HIT_NM,
  BEAT4_IR_NM,
  BEAT4_REF_NM,
  SHRINK_END_NM,
  SHRINK_START_NM,
  createStoryStore,
  isBeat1Solved,
  isBeat2Solved,
  isBeat3Solved,
  isBeat4Solved,
  progressFromShrinkNm,
  shrinkNmFromProgress,
  shrinkReadout,
  sizeLabel,
} from '../../src/labs/plasmonics/state/story.ts';
import {
  BEAM_BANDS,
  absorbedBand,
} from '../../src/labs/plasmonics/views/particleStage.ts';

/* --------------------------------------------------------------------------
 * Beat 1 shrink scale (log, 1 cm → 24 nm)
 * ------------------------------------------------------------------------ */

test('shrink scale spans 1 cm → 24 nm', () => {
  assert.equal(SHRINK_START_NM, 1e7);
  assert.equal(SHRINK_END_NM, 24);
  assert.equal(progressFromShrinkNm(SHRINK_START_NM), 0);
  assert.equal(progressFromShrinkNm(SHRINK_END_NM), 1);
});

test('progress is monotonic and clamped at both ends', () => {
  assert.equal(progressFromShrinkNm(2e7), 0); // above 1 cm clamps to start
  assert.equal(progressFromShrinkNm(1), 1); // below 24 nm clamps to end
  let prev = -1;
  for (let nm = 1e7; nm >= 24; nm *= 0.9) {
    const p = progressFromShrinkNm(nm);
    assert.ok(p >= prev, 'progress must never decrease as size shrinks');
    prev = p;
  }
});

test('shrinkNmFromProgress inverts progressFromShrinkNm', () => {
  for (const p of [0, 0.13, 0.25, 0.5, 0.77, 0.9, 1]) {
    const nm = shrinkNmFromProgress(p);
    const back = progressFromShrinkNm(nm);
    assert.ok(Math.abs(back - p) < 1e-9, `round trip failed at p=${p}`);
  }
  // Out-of-range progress clamps (float-exact comparison via tolerance).
  assert.ok(Math.abs(shrinkNmFromProgress(-1) - SHRINK_START_NM) < 1e-6);
  assert.ok(Math.abs(shrinkNmFromProgress(2) - SHRINK_END_NM) < 1e-9);
});

test('sizeLabel picks honest units', () => {
  assert.equal(sizeLabel(1e7), '1 cm');
  assert.equal(sizeLabel(2e6), '2 mm');
  assert.equal(sizeLabel(2.4e5), '240 µm');
  assert.equal(sizeLabel(24), '24 nm');
});

test('shrinkReadout shows size and ×-smaller factor', () => {
  const out = shrinkReadout(24);
  assert.match(out, /^24 nm · /);
  assert.match(out, /× smaller$/);
  assert.ok(out.includes(Math.round(1e7 / 24).toLocaleString('en-US')));
});

/* --------------------------------------------------------------------------
 * Pure discovery checks
 * ------------------------------------------------------------------------ */

test('beat 1 solves at or below 50 nm', () => {
  assert.equal(BEAT1_SOLVE_NM, 50);
  assert.equal(isBeat1Solved(50), true);
  assert.equal(isBeat1Solved(51), false);
  assert.equal(isBeat1Solved(24), true);
});

test('beat 2 solves within ±18 nm of the gold peak', () => {
  assert.equal(BEAT2_HIT_NM, 18);
  const peak = 522.3;
  assert.equal(isBeat2Solved(peak, peak), true);
  assert.equal(isBeat2Solved(peak + 18, peak), true);
  assert.equal(isBeat2Solved(peak - 18, peak), true);
  assert.equal(isBeat2Solved(peak + 19, peak), false);
  assert.equal(isBeat2Solved(peak - 19, peak), false);
});

test('beat 3 solves on silver only', () => {
  assert.equal(isBeat3Solved('Ag'), true);
  assert.equal(isBeat3Solved('Au'), false);
});

test('beat 4 solves when the longitudinal peak passes visible red', () => {
  assert.equal(BEAT4_IR_NM, 740);
  assert.equal(BEAT4_REF_NM, 830);
  assert.equal(isBeat4Solved(null), false);
  assert.equal(isBeat4Solved(740), false);
  assert.equal(isBeat4Solved(741), true);
  assert.equal(isBeat4Solved(863), true);
});

/* --------------------------------------------------------------------------
 * Story store — navigation + unlock rules
 * ------------------------------------------------------------------------ */

test('story store starts at beat 1 in story mode', () => {
  const story = createStoryStore();
  const s = story.get();
  assert.equal(s.mode, 'story');
  assert.equal(s.beat, 1);
  assert.equal(s.unlocked, 1);
  assert.equal(s.shrinkProgress, 0);
});

test('goto is clamped to the unlocked beat', () => {
  const story = createStoryStore();
  story.goto(3);
  assert.equal(story.get().beat, 1); // still locked
  story.solve(1);
  story.goto(3);
  assert.equal(story.get().beat, 2); // unlocked is 2, not 3
  story.solve(2);
  story.goto(3);
  assert.equal(story.get().beat, 3);
});

test('solve unlocks the next beat and reports first-time only', () => {
  const story = createStoryStore();
  assert.equal(story.solve(1), true);
  assert.equal(story.get().unlocked, 2);
  assert.equal(story.solve(1), false); // already unlocked
  assert.equal(story.get().unlocked, 2);
  story.solve(4); // solving the last beat clamps at 4
  assert.equal(story.get().unlocked, 4);
});

test('shrinkProgress is clamped to [0, 1]', () => {
  const story = createStoryStore();
  story.set({ shrinkProgress: 5 });
  assert.equal(story.get().shrinkProgress, 1);
  story.set({ shrinkProgress: -2 });
  assert.equal(story.get().shrinkProgress, 0);
  story.set({ shrinkProgress: 0.42 });
  assert.equal(story.get().shrinkProgress, 0.42);
});

test('mode flips without touching beat or progress', () => {
  const story = createStoryStore();
  story.set({ shrinkProgress: 0.5 });
  story.set({ mode: 'lab' });
  assert.equal(story.get().mode, 'lab');
  assert.equal(story.get().shrinkProgress, 0.5);
  story.set({ mode: 'story' });
  assert.equal(story.get().mode, 'story');
});

test('subscribe fires on changes, not on no-op sets', () => {
  const story = createStoryStore();
  let calls = 0;
  story.subscribe(() => {
    calls++;
  });
  story.set({ shrinkProgress: 0 }); // no change
  assert.equal(calls, 0);
  story.set({ shrinkProgress: 0.1 });
  assert.equal(calls, 1);
  story.set({ mode: 'lab' });
  assert.equal(calls, 2);
});

/* --------------------------------------------------------------------------
 * Beat 3 beam bands
 * ------------------------------------------------------------------------ */

test('beam bands tile the visible range without gaps', () => {
  assert.equal(BEAM_BANDS[0].from, 380);
  assert.equal(BEAM_BANDS[BEAM_BANDS.length - 1].to, 750);
  for (let i = 1; i < BEAM_BANDS.length; i++) {
    assert.equal(BEAM_BANDS[i].from, BEAM_BANDS[i - 1].to);
  }
});

test('absorbedBand maps resonances to honest bands', () => {
  assert.equal(absorbedBand(420).short, 'Blue'); // silver ~405 nm
  assert.equal(absorbedBand(522).short, 'Green'); // gold ~522 nm
  assert.equal(absorbedBand(600).short, 'Yellow');
  assert.equal(absorbedBand(700).short, 'Red');
  // Off-scale peaks clamp to the nearest end band — never a fake colour.
  assert.equal(absorbedBand(300).short, 'Blue');
  assert.equal(absorbedBand(900).short, 'Red');
});