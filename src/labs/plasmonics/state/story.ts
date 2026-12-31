/**
 * Guided-story state for Part 1 (Milestone 1 polish: the neal.fun-style hook).
 *
 * Pure TypeScript — no DOM — so every beat's completion rule is
 * deterministic and unit-tested from Node. The story and the full lab
 * share one store instance per field the visitor manipulates; this module
 * only owns mode, beat navigation and the Beat-1 shrink scale.
 *
 * The four beats:
 *   1 · The Paradox   — shrink 1 cm of gold down to 24 nm (≤ 50 nm solves)
 *   2 · Find the Rhythm — land the probe within ±18 nm of gold's peak
 *   3 · Why Red?      — swap gold for silver and watch the stolen band jump
 *   4 · Out of Sight  — stretch the sphere past visible red (longitudinal > 740 nm)
 */

import type { Metal } from '../physics/lspr.ts';

export type StoryMode = 'story' | 'lab';
export type BeatId = 1 | 2 | 3 | 4;

/* ==========================================================================
   Beat constants (the single source of truth for every discovery rule)
   ========================================================================== */

/** Beat 1 shrink slider ends: 1 cm of solid gold → one 24 nm particle. */
export const SHRINK_START_NM = 1e7; // 1 cm
export const SHRINK_END_NM = 24;
/** Beat 1 counts as solved at or below this particle size. */
export const BEAT1_SOLVE_NM = 50;
/** Beat 2 counts as solved within this many nm of gold's green peak. */
export const BEAT2_HIT_NM = 18;
/** Visible light ends here; a longitudinal peak past this is "out of sight". */
export const BEAT4_IR_NM = 740;
/** The HAMR write wavelength referenced by Beat 4's plot marker. */
export const BEAT4_REF_NM = 830;

/* ==========================================================================
   Beat 1 shrink scale — logarithmic, 1 cm → 24 nm, progress 0 → 1
   ========================================================================== */

const LOG_START = Math.log10(SHRINK_START_NM);
const LOG_END = Math.log10(SHRINK_END_NM);

/** Progress 0 (1 cm bar) → 1 (24 nm particle) on a log size scale. */
export function progressFromShrinkNm(nm: number): number {
  const clamped = Math.min(SHRINK_START_NM, Math.max(SHRINK_END_NM, nm));
  const t = (LOG_START - Math.log10(clamped)) / (LOG_START - LOG_END);
  return Math.min(1, Math.max(0, t));
}

/** Inverse of `progressFromShrinkNm`. */
export function shrinkNmFromProgress(progress: number): number {
  const t = Math.min(1, Math.max(0, progress));
  return 10 ** (LOG_START - t * (LOG_START - LOG_END));
}

/** Human-friendly size label: "1 cm", "0.1 mm", "240 µm", "24 nm". */
export function sizeLabel(nm: number): string {
  if (nm >= 1e7) return `${trim1(nm / 1e7)} cm`;
  if (nm >= 1e6) return `${trim1(nm / 1e6)} mm`;
  if (nm >= 1e3) return `${trim1(nm / 1e3)} µm`;
  return `${Math.round(nm)} nm`;
}

function trim1(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/** Live readout under the Beat-1 slider, e.g. "24 nm · 416,667× smaller". */
export function shrinkReadout(nm: number): string {
  const smaller = Math.round(SHRINK_START_NM / nm);
  return `${sizeLabel(nm)} · ${smaller.toLocaleString('en-US')}× smaller`;
}

/* ==========================================================================
   Pure discovery checks — deterministic, no UI state involved
   ========================================================================== */

export function isBeat1Solved(sizeNm: number): boolean {
  return sizeNm <= BEAT1_SOLVE_NM;
}

export function isBeat2Solved(probeNm: number, goldPeakNm: number): boolean {
  return Math.abs(probeNm - goldPeakNm) <= BEAT2_HIT_NM;
}

export function isBeat3Solved(metal: Metal): boolean {
  return metal === 'Ag';
}

export function isBeat4Solved(lambdaL: number | null): boolean {
  return lambdaL !== null && lambdaL > BEAT4_IR_NM;
}

/* ==========================================================================
   Story store — owns mode + beat navigation; the lab store owns physics
   ========================================================================== */

export interface StoryState {
  mode: StoryMode;
  beat: BeatId;
  /** Highest beat the visitor may navigate to (solving a beat unlocks the next). */
  unlocked: BeatId;
  /** Beat-1 shrink position, 0 (1 cm) → 1 (24 nm). */
  shrinkProgress: number;
}

export const DEFAULT_STORY_STATE: StoryState = {
  mode: 'story',
  beat: 1,
  unlocked: 1,
  shrinkProgress: 0,
};

export type StoryListener = (state: Readonly<StoryState>) => void;

export interface StoryStore {
  get(): Readonly<StoryState>;
  /** Patch mode / shrinkProgress / unlocked. `beat` moves only up to unlocked. */
  set(patch: Partial<Omit<StoryState, 'beat'>> & { beat?: BeatId }): void;
  /** Move to a beat (clamped to unlocked). */
  goto(beat: BeatId): void;
  /** Record that `beat` is solved; unlocks the next beat. True if first time. */
  solve(beat: BeatId): boolean;
  subscribe(listener: StoryListener): () => void;
}

export function createStoryStore(): StoryStore {
  let state: StoryState = { ...DEFAULT_STORY_STATE };
  const listeners = new Set<StoryListener>();

  function notify(): void {
    for (const listener of listeners) listener(state);
  }

  function clampBeat(beat: number): BeatId {
    return Math.min(4, Math.max(1, Math.round(beat))) as BeatId;
  }

  return {
    get(): Readonly<StoryState> {
      return state;
    },
    set(patch): void {
      let changed = false;
      const next: StoryState = { ...state };
      if (patch.mode !== undefined && patch.mode !== state.mode) {
        next.mode = patch.mode;
        changed = true;
      }
      if (patch.unlocked !== undefined) {
        const unlocked = clampBeat(patch.unlocked);
        if (unlocked > state.unlocked) {
          next.unlocked = unlocked;
          changed = true;
        }
      }
      if (patch.shrinkProgress !== undefined) {
        const p = Math.min(1, Math.max(0, patch.shrinkProgress));
        if (p !== state.shrinkProgress) {
          next.shrinkProgress = p;
          changed = true;
        }
      }
      if (patch.beat !== undefined) {
        const beat = clampBeat(Math.min(patch.beat, state.unlocked));
        if (beat !== state.beat) {
          next.beat = beat;
          changed = true;
        }
      }
      if (changed) {
        state = next;
        notify();
      }
    },
    goto(beat: BeatId): void {
      this.set({ beat });
    },
    solve(beat: BeatId): boolean {
      let changed = false;
      const unlocked = clampBeat(beat + 1);
      if (unlocked > state.unlocked) {
        state = { ...state, unlocked };
        changed = true;
      }
      if (changed) notify();
      return changed;
    },
    subscribe(listener: StoryListener): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}