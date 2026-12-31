/**
 * Illustrative LSPR spectrum model — ported from the v1 demo
 * (`public/experiments/lspr-hamr-sim.html`, `computeLSPR`).
 *
 * This is an empirical Lorentzian + interband-background model, NOT a
 * Drude/Mie calculation. It is kept pure (no DOM) so it can be tested
 * from Node. Phase 2 replaces it with a validated sphere solver; until
 * then every surface that uses it must label it "illustrative".
 *
 * Milestone 1 additions: a driven, damped harmonic-oscillator response
 * (amplitude + phase vs. an *independent* probe wavelength and
 * polarisation angle) used to animate the electrons truthfully, plus a
 * plain-English interpretation generator.
 */

export type Metal = 'Au' | 'Ag';

export interface LsprSample {
  metal: Metal;
  /** Particle diameter, nm (10–120). */
  dia: number;
  /** Aspect ratio, 1 = sphere (1.0–3.4). */
  ar: number;
  /** Surrounding medium refractive index (1.00–1.75). */
  ri: number;
}

export interface LsprResult {
  /** Transverse (sphere) resonance, nm. */
  lambdaT: number;
  /** Illustrative Lorentzian half-width of the transverse peak, nm. */
  widthT: number;
  /** Longitudinal resonance, nm — rods only. */
  lambdaL: number | null;
  /** Illustrative half-width of the longitudinal peak, nm (0 for spheres). */
  widthL: number;
  isRod: boolean;
  /** Metal of the particle, for honest labels. */
  metal: Metal;
  /** Illustrative extinction (arbitrary units, ~0–1.45) at a vacuum wavelength, nm. */
  extinctionAt: (wavelengthNm: number) => number;
  /** Approximate transmitted colour of a backlit cuvette, 0–255 per channel. */
  rgb: [number, number, number];
}

export function computeLSPR(sample: LsprSample): LsprResult {
  const isAu = sample.metal === 'Au';
  // Base sphere resonance in water (n=1.33) at d=20nm: Au ~520nm, Ag ~400nm
  const baseLambda = isAu ? 520 : 400;
  const riSensitivity = isAu ? 135 : 165; // nm per RIU
  const sizeShift =
    (sample.dia - 20) * (isAu ? 0.58 : 0.72) +
    Math.pow(Math.max(0, sample.dia - 50), 1.4) * 0.09;
  const riShift = (sample.ri - 1.33) * riSensitivity;

  const lambdaT = Math.max(365, Math.min(680, baseLambda + sizeShift + riShift));
  const widthT = (isAu ? 34 : 26) + Math.max(0, sample.dia - 25) * 0.52;

  const isRod = sample.ar > 1.08;
  // Longitudinal mode shifts strongly with aspect ratio (Gans-theory-flavoured approximation)
  const arDelta = sample.ar - 1.0;
  const lambdaL = isRod
    ? Math.min(890, lambdaT + arDelta * (isAu ? 128 : 148) * (0.72 + 0.28 * sample.ri))
    : null;
  const widthL = isRod ? 32 + arDelta * 14 + Math.max(0, sample.dia - 30) * 0.35 : 0;

  // Interband absorption shoulder (Au absorbs below ~480nm strongly, Ag below ~360nm)
  const extinctionAt = (wl: number): number => {
    const interband = isAu
      ? 0.34 / (1 + Math.exp((wl - 468) / 22))
      : 0.14 / (1 + Math.exp((wl - 355) / 14));
    const lor = (center: number, w: number, amp: number) =>
      amp / (1 + Math.pow((wl - center) / w, 2));
    const ampT = isRod ? 0.42 : 1.0;
    let ext = interband + lor(lambdaT, widthT, ampT);
    if (isRod && lambdaL !== null) {
      ext += lor(lambdaL, widthL, 1.05);
    }
    // Subtle quadrupole shoulder for large spheres (>65nm)
    if (!isRod && sample.dia > 65) {
      const qAmp = ((sample.dia - 65) / 55) * 0.28;
      ext += lor(lambdaT - 55, 28, qAmp);
    }
    return Math.min(1.45, ext);
  };

  // Integrate transmitted light T(λ) = 10^(−c·ext(λ)) against approximate RGB weights.
  // Approximate on purpose: phase 2 replaces this with CIE 1931 integration.
  let rSum = 0, gSum = 0, bSum = 0;
  let rRef = 0, gRef = 0, bRef = 0;
  for (let wl = 390; wl <= 710; wl += 5) {
    const ext = extinctionAt(wl);
    const trans = Math.pow(10, -0.82 * ext);
    const wR =
      Math.exp(-0.5 * Math.pow((wl - 605) / 42, 2)) +
      0.18 * Math.exp(-0.5 * Math.pow((wl - 445) / 22, 2));
    const wG = Math.exp(-0.5 * Math.pow((wl - 545) / 38, 2));
    const wB = Math.exp(-0.5 * Math.pow((wl - 455) / 30, 2));
    rSum += trans * wR; gSum += trans * wG; bSum += trans * wB;
    rRef += wR; gRef += wG; bRef += wB;
  }

  // Normalise and boost vibrancy gently like a backlit cuvette
  let r = rSum / rRef, g = gSum / gRef, b = bSum / bRef;
  const maxC = Math.max(r, g, b, 0.001);
  const bright = Math.min(1, 0.42 + maxC * 0.65);
  r = Math.pow(Math.min(1, (r / maxC) * bright), 0.78);
  g = Math.pow(Math.min(1, (g / maxC) * bright), 0.78);
  b = Math.pow(Math.min(1, (b / maxC) * bright), 0.78);

  const rgb: [number, number, number] = [
    Math.round(r * 255),
    Math.round(g * 255),
    Math.round(b * 255),
  ];
  return { lambdaT, widthT, lambdaL, widthL, isRod, metal: sample.metal, extinctionAt, rgb };
}

/* ==========================================================================
   Driven, damped harmonic oscillator (Milestone 1)

   Steady-state response of the conduction-electron cloud to a monochromatic
   probe field under the exp(−iωt) convention:

       X(ω) ∝ 1 / (ω₀² − ω² − iγω)

   Amplitude is normalised so a single mode driven exactly at its resonance
   responds with amplitude 1. Phase lag runs from 0° well below resonance,
   through exactly 90° at ω = ω₀, to 180° well above it.
   ========================================================================== */

/** Default damping ratio γ/ω₀ — broadens the response like a real nanoparticle. */
export const DEFAULT_DAMPING_RATIO = 0.12;

export interface OscillatorResponse {
  /** Relative displacement amplitude, 1 = driven at a mode's resonance. */
  amplitude: number;
  /** Phase lag of the displacement behind the driving field, radians in [0, π]. */
  phaseLag: number;
}

/** Angular frequency (rad/ns equivalent) of a vacuum wavelength in nm. */
export function omegaOf(wavelengthNm: number): number {
  return (2 * Math.PI) / wavelengthNm;
}

/**
 * Driven, damped oscillator response at `wavelengthNm` for a mode with
 * resonance `lambda0Nm`. Pure ratio maths — no units leak into the UI.
 */
export function oscillatorResponse(
  wavelengthNm: number,
  lambda0Nm: number,
  dampingRatio: number = DEFAULT_DAMPING_RATIO,
): OscillatorResponse {
  const omega0 = omegaOf(lambda0Nm);
  const omega = omegaOf(wavelengthNm);
  const gamma = dampingRatio * omega0;
  const re = omega0 * omega0 - omega * omega;
  const im = gamma * omega;
  // |X|·(γω₀) normalises amplitude to 1 at resonance (|D| = γω₀ there).
  const amplitude = (gamma * omega0) / Math.hypot(re, im);
  const phaseLag = Math.atan2(im, re);
  return { amplitude, phaseLag };
}

export type ModeAxis = 'transverse' | 'longitudinal';

export interface PlasmonMode {
  axis: ModeAxis;
  /** Mode resonance, nm. */
  lambda0: number;
  dampingRatio: number;
  /** Excitation weight 0–1 from the polarisation projection. */
  weight: number;
}

/**
 * Active plasmon modes for a sample. A sphere has one (transverse) mode and
 * is invariant to polarisation angle. A rod splits into longitudinal (field
 * along the rod axis, 0°) and transverse (90°) modes with cos²/sin² weights.
 */
export function sampleModes(
  sample: LsprSample,
  polarisationDeg = 0,
): PlasmonMode[] {
  const spectrum = computeLSPR(sample);
  const damping = DEFAULT_DAMPING_RATIO;
  if (!spectrum.isRod || spectrum.lambdaL === null) {
    // Sphere: single transverse mode, identical at every polarisation angle.
    return [{ axis: 'transverse', lambda0: spectrum.lambdaT, dampingRatio: damping, weight: 1 }];
  }
  const theta = (polarisationDeg * Math.PI) / 180;
  const wLong = Math.cos(theta) ** 2;
  const wTrans = Math.sin(theta) ** 2;
  const modes: PlasmonMode[] = [];
  if (wLong > 1e-6) {
    modes.push({ axis: 'longitudinal', lambda0: spectrum.lambdaL, dampingRatio: 0.14, weight: wLong });
  }
  if (wTrans > 1e-6) {
    modes.push({ axis: 'transverse', lambda0: spectrum.lambdaT, dampingRatio: damping, weight: wTrans });
  }
  return modes;
}

/**
 * Combined complex response of all active modes at one probe wavelength.
 * Equivalent to x(t) = |S|·cos(ωt − arg S); used to animate the electron
 * cloud with a single amplitude and phase. A single mode on resonance
 * returns amplitude 1.
 */
export function modeFieldResponse(
  modes: PlasmonMode[],
  wavelengthNm: number,
): OscillatorResponse {
  let reSum = 0;
  let imSum = 0;
  for (const mode of modes) {
    const { amplitude, phaseLag } = oscillatorResponse(
      wavelengthNm,
      mode.lambda0,
      mode.dampingRatio,
    );
    const a = mode.weight * amplitude;
    reSum += a * Math.cos(phaseLag);
    imSum += a * Math.sin(phaseLag);
  }
  const magnitude = Math.hypot(reSum, imSum);
  const phaseLag = magnitude > 1e-12 ? Math.atan2(imSum, reSum) : 0;
  return { amplitude: magnitude, phaseLag };
}

/* ==========================================================================
   Colour helpers
   ========================================================================== */

/**
 * Wavelength → CSS colour for *visible* light only.
 * Ultraviolet and near-infrared return `null`: invisible light must never
 * be drawn as if it were a visible colour. Callers render a neutral
 * dashed style plus a region label instead.
 */
export function wavelengthToHex(wl: number): string | null {
  if (wl < 380 || wl > 750) return null;
  let r = 0, g = 0, b = 0;
  if (wl < 440) { r = -(wl - 440) / 60; b = 1; }
  else if (wl < 490) { g = (wl - 440) / 50; b = 1; }
  else if (wl < 510) { g = 1; b = -(wl - 510) / 20; }
  else if (wl < 580) { r = (wl - 510) / 70; g = 1; }
  else if (wl < 645) { r = 1; g = -(wl - 645) / 65; }
  else { r = 1; }
  const fade =
    wl > 700 ? 0.35 + (0.65 * (750 - wl)) / 50
    : wl < 420 ? 0.35 + (0.65 * (wl - 380)) / 40
    : 1;
  return `rgb(${Math.round(r * fade * 255)},${Math.round(g * fade * 255)},${Math.round(b * fade * 255)})`;
}

export function bandName(wl: number): string {
  if (wl < 380) return 'Ultraviolet';
  if (wl < 430) return 'Violet';
  if (wl < 485) return 'Blue';
  if (wl < 505) return 'Cyan';
  if (wl < 565) return 'Green';
  if (wl < 595) return 'Yellow';
  if (wl < 630) return 'Orange';
  if (wl <= 750) return 'Red';
  return 'Near-IR';
}

/** 'ultraviolet' | 'visible' | 'near-infrared' */
export function spectralRegion(wl: number): 'ultraviolet' | 'visible' | 'near-infrared' {
  if (wl < 380) return 'ultraviolet';
  if (wl > 750) return 'near-infrared';
  return 'visible';
}

/**
 * Honest descriptive name for an approximate transmitted colour.
 *
 * Regression note: the v1 demo used a threshold cascade that ended in a
 * catch-all "Warm Rose", so the default gold sample, medieval ruby glass,
 * the silver sol and the gold nanorod all returned the *same* name despite
 * visibly different RGB values. This hue/saturation version distinguishes
 * them and never uses a misleading catch-all. Full CIE-based naming with a
 * checked description arrives with phase 2.
 */
export function describeVialColor(rgb: [number, number, number]): string {
  const [r, g, b] = rgb;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d < 25) return 'Near-neutral tint';

  const l = (max + min) / 510; // 0..1
  const s = d / 255 / (1 - Math.abs(2 * l - 1)); // HSL saturation approximation

  let h: number;
  if (max === r) h = 60 * ((((g - b) / d) % 6) + 6) % 360;
  else if (max === g) h = 60 * (((b - r) / d) + 2);
  else h = 60 * (((r - g) / d) + 4);

  let name: string;
  if (h < 15 || h >= 345) name = s >= 0.45 ? 'Ruby Red' : 'Rosy Red';
  else if (h < 40) name = s >= 0.45 ? 'Amber' : 'Peach';
  else if (h < 65) name = s >= 0.6 ? 'Bright Yellow' : 'Yellow';
  else if (h < 160) name = s >= 0.35 ? 'Green' : 'Sage';
  else if (h < 250) name = s >= 0.35 ? 'Blue' : 'Slate Blue';
  else if (h < 300) name = 'Violet';
  else name = s >= 0.45 ? 'Wine Purple' : 'Orchid';

  const qualifier = l > 0.78 ? 'Pale ' : l < 0.35 ? 'Deep ' : '';
  return qualifier + name;
}

/**
 * Argmax of an extinction curve on a fixed grid. Used for snap-to-peak and
 * for the guided "find the resonance" check. Resolution 1 nm matches the
 * probe slider step, so a sweep + snap locates the maximum within one
 * sample step of the curve's peak.
 */
export function peakWavelength(
  extinctionAt: (wl: number) => number,
  from = 350,
  to = 1100,
  step = 1,
): { lambda: number; value: number } {
  let best = from;
  let bestValue = -Infinity;
  for (let wl = from; wl <= to; wl += step) {
    const v = extinctionAt(wl);
    if (v > bestValue) {
      bestValue = v;
      best = wl;
    }
  }
  return { lambda: best, value: bestValue };
}

/* ==========================================================================
   Plain-English interpretation (Milestone 1)
   ========================================================================== */

/**
 * One or two short, punchy sentences about what just happened at the probe
 * wavelength — plain English, no lecture. Technical terms (transverse,
 * longitudinal, FWHM, phase lag) live strictly in the Advanced panel; this
 * is what the Explorer prints under the plot. Pure — the UI just prints it.
 */
export function interpretProbe(
  result: LsprResult,
  wavelengthNm: number,
): string {
  const region = spectralRegion(wavelengthNm);
  const band = bandName(wavelengthNm);
  const metal = result.metal === 'Au' ? 'gold' : 'silver';
  const particle = result.isRod ? `${metal} rod` : `${metal} particle`;
  const lambda0 = result.lambdaL !== null &&
    Math.abs(wavelengthNm - result.lambdaL) < Math.abs(wavelengthNm - result.lambdaT)
    ? result.lambdaL
    : result.lambdaT;
  const width = lambda0 === result.lambdaL ? result.widthL : result.widthT;
  const distance = Math.abs(wavelengthNm - lambda0);
  const hit = distance <= width * 0.75;
  const near = !hit && distance <= width * 2.5;

  if (region !== 'visible') {
    if (hit) {
      return `That ${Math.round(wavelengthNm)} nm light is invisible — but it lands right on ${particle}'s sweet spot, and the electrons swing hard.`;
    }
    return `That ${Math.round(wavelengthNm)} nm light is invisible to your eyes, and the electrons barely feel it.`;
  }

  const colour = band.toLowerCase();
  if (hit) {
    return `Direct hit! ${capitalise(colour)} light matches ${particle}'s rhythm, so the electrons swing hard and soak up the ${colour}.`;
  }
  if (near) {
    return `Almost! ${capitalise(colour)} light is close to ${particle}'s sweet spot near ${Math.round(lambda0)} nm — nudge the slider to land it.`;
  }
  const vialName = describeVialColor(result.rgb).toLowerCase();
  return `${capitalise(colour)} light misses ${particle}'s sweet spot — the electrons barely move, so it passes straight through and the liquid looks ${vialName}.`;
}

function capitalise(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}