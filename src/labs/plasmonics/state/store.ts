/**
 * Single state owner for the Plasmonics Lab (Milestone 1, Part 1: LSPR).
 * Pure TypeScript — no DOM — so it is testable from Node.
 *
 * Rules:
 *  - Every numeric input is clamped to its documented range on write.
 *  - A pinned reference is a deep-frozen immutable snapshot; later state
 *    changes can never mutate it.
 */

import type { Metal } from '../physics/lspr.ts';

export interface LabState {
  metal: Metal;
  /** Aspect ratio 1.0 (sphere) – 3.4 (rod). */
  ar: number;
  /** Surrounding medium refractive index 1.00 – 1.75. */
  ri: number;
  /** Particle diameter, nm (10 – 120). */
  diaNm: number;
  /** Light polarisation vs. rod axis, degrees (0 – 90). */
  polarisationDeg: number;
  /** Independent probe wavelength, nm (350 – 1100). Never snapped to peak. */
  wavelengthNm: number;
  /** Explorer (false) vs. Advanced (true) control depth. */
  advanced: boolean;
  /** Simulation clock frozen (electrons + sweep). */
  paused: boolean;
}

export interface PinnedReference {
  version: 1;
  label: string;
  /** Deep-frozen copy of the state at pin time. */
  state: Readonly<LabState>;
}

export const LIMITS = {
  ar: { min: 1.0, max: 3.4 },
  ri: { min: 1.0, max: 1.75 },
  diaNm: { min: 10, max: 120 },
  polarisationDeg: { min: 0, max: 90 },
  wavelengthNm: { min: 350, max: 1100 },
} as const;

/** Gold sphere in water, probed with red light — deliberately off resonance. */
export const DEFAULT_STATE: LabState = {
  metal: 'Au',
  ar: 1.0,
  ri: 1.33,
  diaNm: 24,
  polarisationDeg: 0,
  wavelengthNm: 650,
  advanced: false,
  paused: false,
};

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function clampState(patch: Partial<LabState>): Partial<LabState> {
  const out: Partial<LabState> = {};
  if (patch.metal !== undefined) out.metal = patch.metal === 'Ag' ? 'Ag' : 'Au';
  if (patch.ar !== undefined) out.ar = clamp(patch.ar, LIMITS.ar.min, LIMITS.ar.max);
  if (patch.ri !== undefined) out.ri = clamp(patch.ri, LIMITS.ri.min, LIMITS.ri.max);
  if (patch.diaNm !== undefined) out.diaNm = clamp(patch.diaNm, LIMITS.diaNm.min, LIMITS.diaNm.max);
  if (patch.polarisationDeg !== undefined) {
    out.polarisationDeg = clamp(patch.polarisationDeg, LIMITS.polarisationDeg.min, LIMITS.polarisationDeg.max);
  }
  if (patch.wavelengthNm !== undefined) {
    out.wavelengthNm = clamp(patch.wavelengthNm, LIMITS.wavelengthNm.min, LIMITS.wavelengthNm.max);
  }
  if (patch.advanced !== undefined) out.advanced = Boolean(patch.advanced);
  if (patch.paused !== undefined) out.paused = Boolean(patch.paused);
  return out;
}

export type StateListener = (state: Readonly<LabState>) => void;

export interface LabStore {
  get(): Readonly<LabState>;
  set(patch: Partial<LabState>): void;
  reset(): void;
  subscribe(listener: StateListener): () => void;
  /** Freeze the current state as the comparison reference. */
  pin(label: string): PinnedReference;
  getPinned(): Readonly<PinnedReference> | null;
  clearPin(): void;
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value) as Array<keyof T>) {
      deepFreeze(value[key]);
    }
    Object.freeze(value);
  }
  return value;
}

function cloneState(state: LabState): LabState {
  return { ...state };
}

export function createStore(initial: Partial<LabState> = {}): LabStore {
  let state: LabState = { ...DEFAULT_STATE, ...clampState(initial) };
  let pinned: PinnedReference | null = null;
  const listeners = new Set<StateListener>();

  function notify(): void {
    const snapshot = state; // immutable-by-convention: listeners must not mutate
    for (const listener of listeners) listener(snapshot);
  }

  return {
    get(): Readonly<LabState> {
      return state;
    },
    set(patch: Partial<LabState>): void {
      const clamped = clampState(patch);
      let changed = false;
      for (const key of Object.keys(clamped) as Array<keyof LabState>) {
        if (state[key] !== clamped[key]) changed = true;
      }
      if (!changed) return;
      state = { ...state, ...clamped };
      notify();
    },
    reset(): void {
      state = { ...DEFAULT_STATE };
      pinned = null;
      notify();
    },
    subscribe(listener: StateListener): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    pin(label: string): PinnedReference {
      const frozen = deepFreeze(cloneState(state));
      pinned = { version: 1, label, state: frozen };
      notify();
      return pinned;
    },
    getPinned(): Readonly<PinnedReference> | null {
      return pinned;
    },
    clearPin(): void {
      pinned = null;
      notify();
    },
  };
}