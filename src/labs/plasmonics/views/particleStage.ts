/**
 * Canvas 2D "optical chamber" stage for Part 1 (LSPR).
 *
 * The chamber stays warm-dark in both site themes so light waves, glowing
 * electrons, and backlit glass read with jewel-like contrast while the
 * surrounding page stays pure Warm Workshop.
 *
 * Three render modes share this canvas:
 *  - 'shrink'   — Beat 1: a beveled solid gold ingot shrinking across everyday
 *                 scales into nanoparticles while a backlit glass vessel shifts
 *                 from metallic gold to deep ruby red.
 *  - 'particle' — Beat 2, Beat 4 & Full Lab: full-chamber EM wave sweeping
 *                 through a luminous metallic nanoparticle, sloshing electron
 *                 cloud, pulsing dipole field lines, and live resonance meter.
 *  - 'beam'     — Beat 3: daylight ribbon fan entering a glass cuvette, the
 *                 resonant band absorbed in sparkling bursts, and surviving
 *                 ribbons converging into the colour your eye sees.
 *
 * Pure rendering: observes state, never mutates it.
 */

import { bandName, spectralRegion, wavelengthToHex } from '../physics/lspr.ts';
import { sizeLabel } from '../state/story.ts';

export interface StageFrame {
  mode: 'particle';
  wavelengthNm: number;
  /** Normalised oscillator amplitude of the electron cloud (0 ≈ still, 1 ≈ peak). */
  amplitude: number;
  /** Phase lag of the cloud behind the field, radians. */
  phaseLag: number;
  /** Simulation clock, seconds (frozen when paused / reduced motion). */
  timeSec: number;
  isRod: boolean;
  /** Aspect ratio 1.0–3.4 (rod axis horizontal). */
  ar: number;
  /** Particle diameter in nm (10–120) — scales the drawn particle. */
  diaNm: number;
  metal: 'Au' | 'Ag';
  /** Polarisation angle vs. rod axis, degrees. */
  polarisationDeg: number;
  /** Approximate backlit cuvette colour, 0–255 per channel. */
  vialRgb: [number, number, number];
  vialName: string;
  /** Hide the mini liquid swatch during focused story beats that don't need it. */
  showVialSwatch?: boolean;
}

/** Beat 1: solid gold shrinking down to nanoparticles. */
export interface ShrinkStageFrame {
  mode: 'shrink';
  /** Current physical size of the gold, nm (1e7 → 24). */
  sizeNm: number;
  /** Simulation clock, seconds (frozen when paused / reduced motion). */
  timeSec: number;
}

/** Beat 3: white light in, stolen band, transmitted colour out. */
export interface BeamStageFrame {
  mode: 'beam';
  metal: 'Au' | 'Ag';
  /** Transverse resonance of the current metal — decides the stolen band. */
  lambdaT: number;
  /** Approximate transmitted colour, 0–255 per channel. */
  rgb: [number, number, number];
  /** Honest name of the transmitted colour (e.g. "Ruby Red"). */
  transmittedName: string;
  /** Simulation clock, seconds (frozen when paused / reduced motion). */
  timeSec: number;
}

export type AnyStageFrame = StageFrame | ShrinkStageFrame | BeamStageFrame;

export interface ParticleStage {
  render(frame: AnyStageFrame): void;
  /** Re-measure the canvas box (call on container resize). */
  resize(): void;
  dispose(): void;
}

const CHAMBER = {
  bgCenter: '#1E1A16',
  bgEdge: '#110F0C',
  gridDot: 'rgba(239, 234, 225, 0.045)',
  text: '#DDD4C7',
  textDim: '#8F8476',
  axis: 'rgba(239, 234, 225, 0.12)',
  invisible: 'rgba(205, 198, 188, 0.5)',
  electron: '#9DE2FF',
  chargePlus: '#FF9E7A',
  chargeMinus: '#8BB8FF',
  auBright: '#FFF1C2',
  auLight: '#F4C96B',
  auMid: '#C98F2C',
  auDark: '#69430F',
  agBright: '#FFFFFF',
  agLight: '#E8ECF4',
  agMid: '#9FA6B6',
  agDark: '#4D5363',
  // Beat 1 vessel colour morph: golden amber → glowing crimson → deep ruby red.
  glassStart: [218, 178, 76] as const,
  glassMid: [196, 78, 48] as const,
  glassEnd: [168, 18, 44] as const,
} as const;

/** Visual oscillation rate — real plasmons are ~10^15 Hz; this is slow motion. */
const VISUAL_HZ = 0.55;

/* ==========================================================================
   Pure geometry helpers (no DOM — unit-tested from Node)
   ========================================================================== */

/**
 * Map particle diameter (10–120 nm) to a visible size multiplier, so the
 * slider visibly scales the particle: 10 nm → 0.60×, 120 nm → 1.35×.
 */
export function diameterScale(diaNm: number): number {
  const t = Math.min(1, Math.max(0, (diaNm - 10) / 110));
  return 0.6 + 0.75 * t;
}

export interface ParticleRadii {
  rx: number;
  ry: number;
}

/**
 * Drawn radii for the particle: a smooth, continuous capsule.
 * At ar = 1 the capsule is a perfect circle (rx === ry); increasing the
 * aspect ratio thins it vertically while stretching it horizontally, so a
 * slider drag never jumps.
 */
export function particleRadii(ar: number, diaNm: number, baseR: number): ParticleRadii {
  const scale = diameterScale(diaNm);
  const ry = (baseR * scale) / Math.pow(Math.max(1, ar), 0.35);
  return { rx: ry * Math.max(1, ar), ry };
}

/**
 * `count` points evenly spaced by arc length around a capsule (stadium)
 * centred at (cx, cy) with half-width rx ≥ ry.
 */
export function capsulePoints(
  count: number,
  rx: number,
  ry: number,
  cx: number,
  cy: number,
): Array<{ x: number; y: number }> {
  const straight = Math.max(0, rx - ry);
  const perimeter = 4 * straight + 2 * Math.PI * ry;
  const points: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < count; i++) {
    let s = (i / count) * perimeter;
    let x: number;
    let y: number;
    if (s < 2 * straight) {
      x = cx - straight + s;
      y = cy - ry;
    } else if ((s -= 2 * straight) < 2 * straight) {
      x = cx + straight - s;
      y = cy + ry;
    } else {
      s -= 2 * straight;
      const rightCap = Math.PI * ry;
      if (s < rightCap) {
        const a = -Math.PI / 2 + (s / rightCap) * Math.PI;
        x = cx + straight + ry * Math.cos(a);
        y = cy + ry * Math.sin(a);
      } else {
        const a = Math.PI / 2 + ((s - rightCap) / rightCap) * Math.PI;
        x = cx - straight + ry * Math.cos(a);
        y = cy + ry * Math.sin(a);
      }
    }
    points.push({ x, y });
  }
  return points;
}

/* ==========================================================================
   Beat 3 beam bands — pure, unit-tested helpers
   ========================================================================== */

export interface BeamBand {
  /** Short label used in the "X stolen" callout. */
  short: string;
  from: number;
  to: number;
  /** Ray colour (drawn on the dark chamber). */
  color: string;
}

/** Four honest colour bands across the visible range (380–750 nm). */
export const BEAM_BANDS: readonly BeamBand[] = [
  { short: 'Blue', from: 380, to: 495, color: '#6E95FF' },
  { short: 'Green', from: 495, to: 565, color: '#5AE388' },
  { short: 'Yellow', from: 565, to: 630, color: '#F7C957' },
  { short: 'Red', from: 630, to: 750, color: '#FF6B5E' },
];

/** Which visible band a resonance sits in (clamped — off-scale peaks pick an end). */
export function absorbedBand(lambdaT: number): BeamBand {
  for (const band of BEAM_BANDS) {
    if (lambdaT < band.to) return band;
  }
  return BEAM_BANDS[BEAM_BANDS.length - 1];
}

function scaleComparison(nm: number): string {
  if (nm >= 4e6) return 'About the width of a fingernail';
  if (nm >= 4e5) return 'About a grain of sand';
  if (nm >= 4e4) return 'Width of a human hair';
  if (nm >= 3e3) return 'Size of a red blood cell';
  if (nm >= 450) return 'Size of a bacterium';
  if (nm >= 120) return 'Smaller than a single wave of light!';
  return '400,000× smaller — welcome to the nanoscale';
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/* ==========================================================================
   Stage view
   ========================================================================== */

export function createParticleStage(canvas: HTMLCanvasElement): ParticleStage {
  const maybeCtx = canvas.getContext('2d');
  if (!maybeCtx) throw new Error('Canvas 2D context unavailable');
  const ctx: CanvasRenderingContext2D = maybeCtx;

  let cssWidth = 0;
  let cssHeight = 0;
  let lastFrame: AnyStageFrame | null = null;
  let disposed = false;

  function measure(): void {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cssWidth = Math.max(280, rect.width);
    const idealH = cssWidth < 540 ? Math.round(cssWidth * 0.78) : Math.round(cssWidth * 0.44);
    cssHeight = Math.max(270, Math.min(430, idealH));
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function label(
    text: string,
    x: number,
    y: number,
    opts: {
      align?: CanvasTextAlign;
      color?: string;
      size?: number;
      bold?: boolean;
      sans?: boolean;
    } = {},
  ): void {
    const family = opts.sans
      ? '"DM Sans Variable", "DM Sans", system-ui, sans-serif'
      : '"IBM Plex Mono", ui-monospace, monospace';
    ctx.font = `${opts.bold ? '600 ' : ''}${opts.size ?? 12}px ${family}`;
    ctx.textAlign = opts.align ?? 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = opts.color ?? CHAMBER.text;
    ctx.fillText(text, x, y);
  }

  function pill(
    text: string,
    cx: number,
    cy: number,
    opts: { bg: string; border: string; color: string; size?: number },
  ): void {
    const size = opts.size ?? 12;
    ctx.font = `600 ${size}px "DM Sans Variable", "DM Sans", system-ui, sans-serif`;
    const w = ctx.measureText(text).width + 20;
    const h = size + 12;
    ctx.fillStyle = opts.bg;
    ctx.strokeStyle = opts.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, cy - h / 2, w, h, h / 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = opts.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, cy + 0.5);
  }

  function chamberBackground(): void {
    const W = cssWidth;
    const H = cssHeight;
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.45, 20, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
    bg.addColorStop(0, CHAMBER.bgCenter);
    bg.addColorStop(1, CHAMBER.bgEdge);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle optical-bench dot grid for tactile depth
    ctx.fillStyle = CHAMBER.gridDot;
    const step = 28;
    for (let x = step; x < W; x += step) {
      for (let y = step; y < H; y += step) {
        ctx.fillRect(x, y, 1.2, 1.2);
      }
    }
  }

  /** Deterministic golden-angle particle scatter. */
  function scatter(count: number, cx: number, cy: number, spreadX: number, spreadY = spreadX): Array<{ x: number; y: number; r: number; seed: number }> {
    const pts: Array<{ x: number; y: number; r: number; seed: number }> = [];
    for (let i = 0; i < count; i++) {
      const a = i * 2.399963;
      const frac = Math.sqrt((i + 0.5) / count);
      pts.push({
        x: cx + spreadX * frac * Math.cos(a),
        y: cy + spreadY * frac * Math.sin(a),
        r: 2.0 + (i % 3) * 0.85,
        seed: i * 1.7,
      });
    }
    return pts;
  }

  /** Draw a crafted laboratory glass vessel filled with backlit liquid. */
  function drawGlassVial(
    cx: number,
    cy: number,
    w: number,
    h: number,
    rgb: [number, number, number],
    opts: { glowAlpha: number; motes?: number; moteColor?: string; timeSec: number; labelText?: string },
  ): void {
    const [r, g, b] = rgb;
    const top = cy - h / 2;
    const left = cx - w / 2;
    const liquidTop = top + h * 0.22;
    const liquidH = h * 0.78;

    // Backlit bench caustic glow underneath & behind the glass
    const backGlow = ctx.createRadialGradient(cx, cy + h * 0.08, w * 0.15, cx, cy + h * 0.08, Math.max(w, h) * 1.05);
    backGlow.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${0.42 * opts.glowAlpha})`);
    backGlow.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, ${0.14 * opts.glowAlpha})`);
    backGlow.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = backGlow;
    ctx.beginPath();
    ctx.arc(cx, cy + h * 0.08, Math.max(w, h) * 1.05, 0, Math.PI * 2);
    ctx.fill();

    // Soft bench shadow / caustic pool beneath the base
    const pool = ctx.createRadialGradient(cx, top + h + 10, 2, cx, top + h + 10, w * 0.85);
    pool.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${0.45 * opts.glowAlpha})`);
    pool.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.ellipse(cx, top + h + 8, w * 0.78, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Liquid body with depth gradient (bright backlit core, richer edges)
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(left + 2, liquidTop, w - 4, liquidH - 2, [2, 2, 14, 14]);
    ctx.clip();

    const liqGrad = ctx.createRadialGradient(cx, liquidTop + liquidH * 0.45, 4, cx, liquidTop + liquidH * 0.5, w * 0.9);
    liqGrad.addColorStop(0, `rgb(${Math.min(255, r + 42)}, ${Math.min(255, g + 28)}, ${Math.min(255, b + 28)})`);
    liqGrad.addColorStop(0.65, `rgb(${r}, ${g}, ${b})`);
    liqGrad.addColorStop(1, `rgb(${Math.round(r * 0.58)}, ${Math.round(g * 0.58)}, ${Math.round(b * 0.58)})`);
    ctx.fillStyle = liqGrad;
    ctx.fillRect(left, liquidTop, w, liquidH);

    // Gently drifting suspended motes
    if (opts.motes && opts.motes > 0) {
      const pts = scatter(opts.motes, cx, liquidTop + liquidH * 0.52, w * 0.34, liquidH * 0.34);
      ctx.fillStyle = opts.moteColor ?? 'rgba(255, 240, 210, 0.45)';
      for (const p of pts) {
        const dy = Math.sin(opts.timeSec * 1.1 + p.seed) * 3;
        const dx = Math.cos(opts.timeSec * 0.8 + p.seed) * 2;
        ctx.beginPath();
        ctx.arc(p.x + dx, p.y + dy, p.r * 0.72, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Liquid surface meniscus ellipse
    ctx.fillStyle = `rgba(${Math.min(255, r + 70)}, ${Math.min(255, g + 60)}, ${Math.min(255, b + 60)}, 0.55)`;
    ctx.beginPath();
    ctx.ellipse(cx, liquidTop, (w - 4) / 2, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glass wall specular reflection streak on left
    const spec = ctx.createLinearGradient(left + 7, top, left + 16, top);
    spec.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
    spec.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = spec;
    ctx.beginPath();
    ctx.roundRect(left + 7, top + 8, 9, h - 18, 4);
    ctx.fill();

    // Right edge subtle rim highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(left + w - 6, top + 12);
    ctx.lineTo(left + w - 6, top + h - 16);
    ctx.stroke();

    // Outer glass silhouette + top rim
    ctx.strokeStyle = 'rgba(235, 226, 212, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(left, top, w, h, [5, 5, 16, 16]);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 250, 240, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(cx, top, w / 2 + 2, 4.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  /* ========================================================================
     Mode: 'shrink' (Beat 1 — The Paradox)
     ======================================================================== */
  function drawShrink(frame: ShrinkStageFrame): void {
    const W = cssWidth;
    const H = cssHeight;

    // Log progress 0 (1 cm ingot) → 1 (24 nm nanoparticles)
    const t = Math.min(
      1,
      Math.max(0, (Math.log10(1e7) - Math.log10(Math.max(24, frame.sizeNm))) / (Math.log10(1e7) - Math.log10(24))),
    );

    const leftX = Math.round(W * 0.28);
    const rightX = Math.round(W * 0.72);
    const centerY = Math.round(H * 0.48);
    const unit = Math.min(W, H);

    // ---- Top scale strip & everyday reference ------------------------------
    label(sizeLabel(frame.sizeNm), leftX, 26, { align: 'center', color: CHAMBER.auLight, size: 15, bold: true });
    label(scaleComparison(frame.sizeNm), leftX, 46, { align: 'center', color: CHAMBER.textDim, size: 12, sans: true });

    // Subtle divider arrow between gold sample and glass result
    const arrowAlpha = 0.28 + 0.45 * smoothstep(0.35, 0.9, t);
    ctx.strokeStyle = `rgba(221, 212, 199, ${arrowAlpha})`;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(W * 0.46, centerY);
    ctx.lineTo(W * 0.55, centerY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = `rgba(221, 212, 199, ${arrowAlpha})`;
    ctx.beginPath();
    ctx.moveTo(W * 0.56, centerY);
    ctx.lineTo(W * 0.54, centerY - 5);
    ctx.lineTo(W * 0.54, centerY + 5);
    ctx.closePath();
    ctx.fill();

    // ---- Light wave overlay once gold approaches the wavelength of light! --
    const waveReveal = smoothstep(0.52, 0.86, t);
    if (waveReveal > 0.01) {
      ctx.save();
      ctx.globalAlpha = waveReveal * 0.42;
      ctx.strokeStyle = '#6BE38E';
      ctx.lineWidth = 2;
      const phase = frame.timeSec * 3.2;
      ctx.beginPath();
      const span = unit * 0.44;
      for (let x = leftX - span / 2; x <= leftX + span / 2; x += 2) {
        const y = centerY + Math.sin((x - leftX) * 0.065 - phase) * 26;
        if (x === leftX - span / 2) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
      label('Green light wave (~520 nm)', leftX, centerY + unit * 0.27, {
        align: 'center',
        color: `rgba(107, 227, 142, ${waveReveal * 0.85})`,
        size: 11,
      });
    }

    // ---- Left: Beveled 3D gold ingot shrinking → breaking into nanoparticles
    const barFade = 1 - smoothstep(0.45, 0.72, t);
    const barScale = Math.pow(1 - t * 0.78, 1.35);
    const barW = Math.max(8, unit * 0.52 * barScale);
    const barH = Math.max(5, unit * 0.24 * barScale);
    if (barFade > 0.02) {
      ctx.save();
      ctx.globalAlpha = barFade;

      // Soft warm ground shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.beginPath();
      ctx.ellipse(leftX, centerY + barH * 0.62, barW * 0.54, Math.max(3, barH * 0.16), 0, 0, Math.PI * 2);
      ctx.fill();

      // Trapezoid ingot front & top bevel
      const inset = barW * 0.12;
      const bodyGrad = ctx.createLinearGradient(leftX - barW / 2, centerY - barH / 2, leftX + barW / 2, centerY + barH / 2);
      bodyGrad.addColorStop(0, CHAMBER.auLight);
      bodyGrad.addColorStop(0.45, CHAMBER.auMid);
      bodyGrad.addColorStop(1, CHAMBER.auDark);
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.moveTo(leftX - barW / 2 + inset, centerY - barH / 2);
      ctx.lineTo(leftX + barW / 2 - inset, centerY - barH / 2);
      ctx.lineTo(leftX + barW / 2, centerY + barH / 2);
      ctx.lineTo(leftX - barW / 2, centerY + barH / 2);
      ctx.closePath();
      ctx.fill();

      // Top bright face
      const topGrad = ctx.createLinearGradient(leftX - barW / 2, centerY - barH / 2, leftX + barW / 2, centerY - barH * 0.1);
      topGrad.addColorStop(0, CHAMBER.auBright);
      topGrad.addColorStop(0.55, CHAMBER.auLight);
      topGrad.addColorStop(1, CHAMBER.auMid);
      ctx.fillStyle = topGrad;
      ctx.beginPath();
      ctx.moveTo(leftX - barW / 2 + inset, centerY - barH / 2);
      ctx.lineTo(leftX + barW / 2 - inset, centerY - barH / 2);
      ctx.lineTo(leftX + barW / 2 - inset * 0.55, centerY - barH * 0.16);
      ctx.lineTo(leftX - barW / 2 + inset * 0.55, centerY - barH * 0.16);
      ctx.closePath();
      ctx.fill();

      // Animated metallic gleam sweep
      const sweep = ((frame.timeSec * 0.45) % 1.6) - 0.3;
      const gx = leftX - barW / 2 + sweep * barW;
      ctx.strokeStyle = 'rgba(255, 250, 225, 0.45)';
      ctx.lineWidth = Math.max(1, barH * 0.06);
      ctx.beginPath();
      ctx.moveTo(gx, centerY - barH * 0.45);
      ctx.lineTo(gx - barH * 0.3, centerY + barH * 0.45);
      ctx.stroke();

      ctx.restore();
    }

    // ---- Nanoparticle constellation emerging as bar shrinks past micron ----
    const cloudT = smoothstep(0.38, 0.82, t);
    if (cloudT > 0.01) {
      const pts = scatter(18, leftX, centerY, unit * (0.08 + 0.13 * cloudT), unit * (0.07 + 0.11 * cloudT));
      ctx.save();
      ctx.globalAlpha = cloudT;
      for (const p of pts) {
        const floatY = Math.sin(frame.timeSec * 1.4 + p.seed) * 3;
        const floatX = Math.cos(frame.timeSec * 1.0 + p.seed) * 2;
        const px = p.x + floatX;
        const py = p.y + floatY;
        const pr = p.r * (1.25 - 0.35 * cloudT);

        // Warm halo shifts subtle ruby-gold at nanoscale
        const halo = ctx.createRadialGradient(px, py, 0.5, px, py, pr * 4);
        halo.addColorStop(0, `rgba(244, 201, 107, ${0.55 * cloudT})`);
        halo.addColorStop(0.5, `rgba(220, 72, 82, ${0.22 * smoothstep(0.65, 1, t)})`);
        halo.addColorStop(1, 'rgba(244, 201, 107, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(px, py, pr * 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = CHAMBER.auLight;
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // ---- Right: Crafted backlit glass vessel transforming smoothly! --------
    // Colour begins warming noticeably right from t = 0.25 so the slider feels alive!
    const c1 = smoothstep(0.22, 0.65, t);
    const c2 = smoothstep(0.58, 0.96, t);
    const rr = Math.round(lerp(lerp(CHAMBER.glassStart[0], CHAMBER.glassMid[0], c1), CHAMBER.glassEnd[0], c2));
    const gg = Math.round(lerp(lerp(CHAMBER.glassStart[1], CHAMBER.glassMid[1], c1), CHAMBER.glassEnd[1], c2));
    const bb = Math.round(lerp(lerp(CHAMBER.glassStart[2], CHAMBER.glassMid[2], c1), CHAMBER.glassEnd[2], c2));

    const vialW = Math.min(110, unit * 0.27);
    const vialH = Math.min(185, unit * 0.48);
    drawGlassVial(rightX, centerY, vialW, vialH, [rr, gg, bb], {
      glowAlpha: 0.45 + 0.75 * smoothstep(0.3, 1.0, t),
      motes: Math.round(4 + 14 * cloudT),
      moteColor: c2 > 0.5 ? 'rgba(255, 195, 200, 0.45)' : 'rgba(255, 232, 160, 0.5)',
      timeSec: frame.timeSec,
    });

    const colorStatus =
      c2 > 0.85 ? 'Deep Ruby Red' : c2 > 0.25 ? 'Turning Crimson…' : c1 > 0.35 ? 'Warming Amber…' : 'Metallic Yellow';
    pill(colorStatus, rightX, H - 28, {
      bg: c2 > 0.6 ? 'rgba(168, 18, 44, 0.28)' : 'rgba(255, 255, 255, 0.06)',
      border: c2 > 0.6 ? 'rgba(240, 110, 128, 0.65)' : 'rgba(221, 212, 199, 0.22)',
      color: c2 > 0.6 ? '#FFB8C0' : CHAMBER.text,
      size: 12,
    });
  }

  /* ========================================================================
     Mode: 'particle' (Beat 2, Beat 4, Full Lab)
     ======================================================================== */
  function drawParticle(frame: StageFrame): void {
    const W = cssWidth;
    const H = cssHeight;

    const showSwatch = frame.showVialSwatch !== false;
    const axisY = Math.round(showSwatch ? H * 0.47 : H * 0.51);
    const particleX = Math.round(W * 0.58);
    const baseR = Math.min(W, H) * 0.165;
    const TOP_Y = 22;

    const { rx, ry } = particleRadii(frame.ar, frame.diaNm, baseR);
    const ampNorm = Math.min(1, Math.max(0, frame.amplitude));
    const resonanceHeat = smoothstep(0.32, 0.92, ampNorm);

    // Subtle horizontal optical axis
    ctx.strokeStyle = CHAMBER.axis;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(16, axisY + 0.5);
    ctx.lineTo(W - 16, axisY + 0.5);
    ctx.stroke();

    // ---- Sweeping Electromagnetic Wave (passes right across the particle!) -
    const visible = wavelengthToHex(frame.wavelengthNm);
    const region = spectralRegion(frame.wavelengthNm);
    const waveColor = visible ?? CHAMBER.invisible;
    const waveLeft = 18;
    const waveRight = W - 18;
    const periodPx = Math.max(22, frame.wavelengthNm * 0.115);
    const waveAmp = Math.min(34, H * 0.105);
    const phase = 2 * Math.PI * VISUAL_HZ * frame.timeSec;

    // Translucent wave ribbon fill before particle, attenuated slightly after if resonating
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(waveLeft, axisY);
    for (let x = waveLeft; x <= waveRight; x += 3) {
      const afterParticle = smoothstep(particleX - rx * 0.4, particleX + rx * 1.4, x);
      const damp = 1 - afterParticle * resonanceHeat * 0.55;
      const y = axisY + waveAmp * damp * Math.sin(((x - waveLeft) / periodPx) * 2 * Math.PI - phase);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(waveRight, axisY);
    ctx.closePath();
    ctx.fillStyle = waveColor;
    ctx.globalAlpha = visible ? 0.11 : 0.06;
    ctx.fill();

    // Main glowing wave line
    ctx.beginPath();
    for (let x = waveLeft; x <= waveRight; x += 2) {
      const afterParticle = smoothstep(particleX - rx * 0.4, particleX + rx * 1.4, x);
      const damp = 1 - afterParticle * resonanceHeat * 0.55;
      const y = axisY + waveAmp * damp * Math.sin(((x - waveLeft) / periodPx) * 2 * Math.PI - phase);
      if (x === waveLeft) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = waveColor;
    ctx.lineWidth = visible ? 2.6 : 1.8;
    ctx.globalAlpha = visible ? 0.9 : 0.65;
    ctx.setLineDash(visible ? [] : [6, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // ---- Pulsing Resonance Halo & Radiating Dipole Field Rings -------------
    const theta = (frame.polarisationDeg * Math.PI) / 180;
    const osc = Math.cos(2 * Math.PI * VISUAL_HZ * frame.timeSec - frame.phaseLag);
    const maxDisp = Math.min(W, H) * 0.115;
    const dispPx = ampNorm * maxDisp * osc;
    const dx = dispPx * Math.cos(theta);
    const dy = -dispPx * Math.sin(theta);

    if (resonanceHeat > 0.02) {
      const maxDim = Math.max(rx, ry);
      const bloomR = maxDim * (2.2 + 0.65 * Math.abs(osc) * resonanceHeat);
      const bloom = ctx.createRadialGradient(particleX, axisY, ry * 0.3, particleX, axisY, bloomR);
      const bloomRgb = frame.metal === 'Au' ? '248, 206, 112' : '212, 224, 248';
      bloom.addColorStop(0, `rgba(${bloomRgb}, ${0.42 * resonanceHeat})`);
      bloom.addColorStop(0.5, `rgba(${bloomRgb}, ${0.15 * resonanceHeat})`);
      bloom.addColorStop(1, `rgba(${bloomRgb}, 0)`);
      ctx.fillStyle = bloom;
      ctx.beginPath();
      ctx.arc(particleX, axisY, bloomR, 0, Math.PI * 2);
      ctx.fill();

      // Expanding dipole ripple rings on strong resonance
      for (let k = 0; k < 2; k++) {
        const ringPhase = (frame.timeSec * 0.85 + k * 0.5) % 1;
        const ringR = maxDim * (1.08 + ringPhase * 1.35);
        ctx.strokeStyle = visible ?? '#F4C96B';
        ctx.globalAlpha = (1 - ringPhase) * 0.35 * resonanceHeat;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(particleX, axisY, ringR, ringR * (ry / Math.max(rx, 1) * 0.4 + 0.6), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // ---- Sloshing Electron Cloud Aura (moves dramatically vs. core!) -------
    const cloudX = particleX + dx;
    const cloudY = axisY + dy;
    const cloudGlow = ctx.createRadialGradient(cloudX, cloudY, ry * 0.15, cloudX, cloudY, Math.max(rx, ry) * 1.38);
    cloudGlow.addColorStop(0, `rgba(130, 218, 255, ${0.22 + 0.34 * ampNorm})`);
    cloudGlow.addColorStop(0.7, `rgba(110, 195, 255, ${0.12 + 0.2 * ampNorm})`);
    cloudGlow.addColorStop(1, 'rgba(110, 195, 255, 0)');
    ctx.fillStyle = cloudGlow;
    ctx.beginPath();
    ctx.roundRect(
      cloudX - rx * 1.24,
      cloudY - ry * 1.24,
      rx * 2.48,
      ry * 2.48,
      ry * 1.24,
    );
    ctx.fill();

    // ---- Luminous Metallic Nanoparticle Core (smooth capsule / circle) -----
    const metalBright = frame.metal === 'Au' ? CHAMBER.auBright : CHAMBER.agBright;
    const metalLight = frame.metal === 'Au' ? CHAMBER.auLight : CHAMBER.agLight;
    const metalMid = frame.metal === 'Au' ? CHAMBER.auMid : CHAMBER.agMid;
    const metalDark = frame.metal === 'Au' ? CHAMBER.auDark : CHAMBER.agDark;

    const bodyGrad = ctx.createRadialGradient(
      particleX - rx * 0.28,
      axisY - ry * 0.32,
      ry * 0.1,
      particleX,
      axisY,
      Math.max(rx, ry) * 1.18,
    );
    bodyGrad.addColorStop(0, metalBright);
    bodyGrad.addColorStop(0.28, metalLight);
    bodyGrad.addColorStop(0.68, metalMid);
    bodyGrad.addColorStop(1, metalDark);

    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.roundRect(particleX - rx, axisY - ry, rx * 2, ry * 2, ry);
    ctx.fill();

    // Crisp rim sheen
    ctx.strokeStyle = `rgba(255, 248, 230, ${0.26 + 0.32 * resonanceHeat})`;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // ---- Conduction Electrons (bright glowing motes riding the sloshing cloud)
    const rimPoints = capsulePoints(20, rx * 0.96, ry * 0.96, particleX, axisY);
    for (let i = 0; i < rimPoints.length; i++) {
      const p = rimPoints[i];
      const ex = p.x + dx;
      const ey = p.y + dy;
      const rDot = 2.4 + 1.2 * resonanceHeat;

      ctx.fillStyle = 'rgba(157, 226, 255, 0.32)';
      ctx.beginPath();
      ctx.arc(ex, ey, rDot * 2.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#DCF5FF';
      ctx.beginPath();
      ctx.arc(ex, ey, rDot, 0, Math.PI * 2);
      ctx.fill();
    }

    // Surface charge poles (+ / −) cleanly pulsing at ends of displacement
    const chargeMag = Math.min(1, Math.abs(dispPx) / (maxDisp * 0.38));
    if (chargeMag > 0.12) {
      const ux = Math.cos(theta);
      const uy = -Math.sin(theta);
      const sign = dispPx >= 0 ? 1 : -1;
      const reachX = rx + 20 + Math.abs(dx) * 0.35;
      const reachY = ry + 18 + Math.abs(dy) * 0.35;
      ctx.save();
      ctx.globalAlpha = chargeMag;
      ctx.font = '700 18px "IBM Plex Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = CHAMBER.chargeMinus;
      ctx.fillText('−', particleX + ux * reachX * sign, axisY + uy * reachY * sign);
      ctx.fillStyle = CHAMBER.chargePlus;
      ctx.fillText('+', particleX - ux * reachX * sign, axisY - uy * reachY * sign);
      ctx.restore();
    }

    // ---- Fixed Top Captions (never jump) -----------------------------------
    const band = bandName(frame.wavelengthNm);
    const invisibleNote = region === 'visible' ? '' : ' · invisible';
    label(
      `${Math.round(frame.wavelengthNm)} nm · ${band}${invisibleNote}`,
      18,
      TOP_Y,
      { color: visible ?? CHAMBER.text, bold: true, size: 12.5 },
    );

    const metalName = frame.metal === 'Au' ? 'Gold' : 'Silver';
    const shapeNote = frame.isRod
      ? `${metalName} nanorod · ${frame.ar.toFixed(2)}×`
      : `${metalName} sphere`;
    label(`${shapeNote} · ${Math.round(frame.diaNm)} nm`, W - 18, TOP_Y, {
      align: 'right',
      color: CHAMBER.textDim,
      size: 12,
    });

    // ---- Live "Resonance" Gauge (top-left under wavelength, visceral feedback!)
    const meterX = 18;
    const meterY = 46;
    const meterW = Math.min(168, W * 0.34);
    const meterH = 8;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.beginPath();
    ctx.roundRect(meterX, meterY, meterW, meterH, 4);
    ctx.fill();

    const fillW = Math.max(4, meterW * ampNorm);
    const fillColor = resonanceHeat > 0.75 ? '#6CE892' : resonanceHeat > 0.3 ? '#F4C96B' : '#968B7D';
    ctx.fillStyle = fillColor;
    ctx.beginPath();
    ctx.roundRect(meterX, meterY, fillW, meterH, 4);
    ctx.fill();

    const meterTag =
      resonanceHeat > 0.78 ? 'RESONANCE!' : resonanceHeat > 0.35 ? 'Getting warmer…' : 'Electrons calm';
    label(meterTag, meterX, meterY + 20, {
      color: resonanceHeat > 0.78 ? '#7CF09F' : CHAMBER.textDim,
      size: 11.5,
      bold: resonanceHeat > 0.78,
      sans: true,
    });

    // ---- Optional Backlit Cuvette Strip (Full Lab & Beat 4) ----------------
    if (showSwatch) {
      const swatchW = 46;
      const swatchH = 26;
      const swatchX = 18;
      const swatchY = H - 40;
      const [r, g, b] = frame.vialRgb;

      // Subtle glow behind mini vial
      const miniGlow = ctx.createRadialGradient(
        swatchX + swatchW / 2,
        swatchY + swatchH / 2,
        2,
        swatchX + swatchW / 2,
        swatchY + swatchH / 2,
        34,
      );
      miniGlow.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.5)`);
      miniGlow.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      ctx.fillStyle = miniGlow;
      ctx.fillRect(swatchX - 14, swatchY - 12, swatchW + 28, swatchH + 24);

      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.beginPath();
      ctx.roundRect(swatchX, swatchY, swatchW, swatchH, 6);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();

      label(`Backlit glass: ${frame.vialName}`, swatchX + swatchW + 12, swatchY + swatchH / 2, {
        color: CHAMBER.text,
        size: 12.5,
        sans: true,
      });
    }
  }

  /* ========================================================================
     Mode: 'beam' (Beat 3 — Why Red? White light minus stolen colour)
     ======================================================================== */
  function drawBeam(frame: BeamStageFrame): void {
    const W = cssWidth;
    const H = cssHeight;

    const axisY = Math.round(H * 0.5);
    const srcX = Math.round(W * 0.11);
    const vialX = Math.round(W * 0.5);
    const outX = Math.round(W * 0.87);
    const vialW = Math.min(104, W * 0.18);
    const vialH = Math.min(196, H * 0.54);
    const vialTop = axisY - vialH / 2;

    const stolen = absorbedBand(frame.lambdaT);
    const pulse = 0.88 + 0.12 * Math.sin(2 * Math.PI * VISUAL_HZ * frame.timeSec);
    const [tr, tg, tb] = frame.rgb;

    // ---- 1. Daylight Sun / White Emitter on Left ---------------------------
    const sunHalo = ctx.createRadialGradient(srcX, axisY, 4, srcX, axisY, 44);
    sunHalo.addColorStop(0, 'rgba(255, 250, 236, 0.92)');
    sunHalo.addColorStop(0.35, 'rgba(255, 244, 214, 0.32)');
    sunHalo.addColorStop(1, 'rgba(255, 244, 214, 0)');
    ctx.fillStyle = sunHalo;
    ctx.beginPath();
    ctx.arc(srcX, axisY, 44, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFDF5';
    ctx.beginPath();
    ctx.arc(srcX, axisY, 11, 0, Math.PI * 2);
    ctx.fill();
    label('White daylight', srcX, axisY + 34, { align: 'center', color: CHAMBER.text, size: 12, sans: true });

    // ---- 2. Colour Ribbons Entering & Exiting the Vial ---------------------
    const n = BEAM_BANDS.length;
    for (let i = 0; i < n; i++) {
      const band = BEAM_BANDS[i];
      const inY = vialTop + vialH * 0.28 + ((vialH * 0.62) * (i + 0.5)) / n;
      const isStolen = band === stolen;

      // Wide glowing incoming ribbon (Daylight → Vial left wall)
      drawRibbon(srcX + 12, axisY + (i - 1.5) * 4, vialX - vialW / 2 + 4, inY, band.color, 0.82 * pulse, frame.timeSec + i * 0.22);

      if (isStolen) {
        // Stolen band enters halfway and bursts into absorption sparks!
        drawRibbon(vialX - vialW / 2 + 4, inY, vialX, inY, band.color, 0.55 * pulse, frame.timeSec + 0.4, true);
        const burst = ctx.createRadialGradient(vialX, inY, 2, vialX, inY, 32);
        burst.addColorStop(0, band.color);
        burst.addColorStop(0.5, `${band.color}66`);
        burst.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.save();
        ctx.globalAlpha = 0.85 * pulse;
        ctx.fillStyle = burst;
        ctx.beginPath();
        ctx.arc(vialX, inY, 32, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        // Surviving bands stream cleanly through to the backlit spotlight!
        drawRibbon(vialX + vialW / 2 - 4, inY, outX - 30, axisY + (i - 1.5) * 5, band.color, 0.88 * pulse, frame.timeSec + i * 0.22 + 0.35);
      }
    }

    // ---- 3. Center Glass Vial with Nanoparticles ---------------------------
    drawGlassVial(vialX, axisY, vialW, vialH, [tr, tg, tb], {
      glowAlpha: 0.72,
      motes: 14,
      moteColor: frame.metal === 'Au' ? 'rgba(255, 224, 150, 0.75)' : 'rgba(235, 240, 252, 0.8)',
      timeSec: frame.timeSec,
    });

    // Crisp floating pill announcing which colour got stolen!
    pill(`${stolen.short} stolen!`, vialX, vialTop - 22, {
      bg: 'rgba(20, 18, 15, 0.88)',
      border: stolen.color,
      color: stolen.color,
      size: 12,
    });

    label(frame.metal === 'Au' ? 'Gold specks in water' : 'Silver specks in water', vialX, vialTop + vialH + 24, {
      align: 'center',
      color: CHAMBER.textDim,
      size: 12,
      sans: true,
    });

    // ---- 4. Luminous Transmitted Colour Gem on Right (What Hits Your Eye) --
    const gemR = Math.min(34, W * 0.055);
    const outHalo = ctx.createRadialGradient(outX, axisY, 4, outX, axisY, gemR * 2.4);
    outHalo.addColorStop(0, `rgba(${tr}, ${tg}, ${tb}, ${0.88 * pulse})`);
    outHalo.addColorStop(0.5, `rgba(${tr}, ${tg}, ${tb}, ${0.28 * pulse})`);
    outHalo.addColorStop(1, `rgba(${tr}, ${tg}, ${tb}, 0)`);
    ctx.fillStyle = outHalo;
    ctx.beginPath();
    ctx.arc(outX, axisY, gemR * 2.4, 0, Math.PI * 2);
    ctx.fill();

    const gemFill = ctx.createRadialGradient(outX - gemR * 0.3, axisY - gemR * 0.3, 2, outX, axisY, gemR);
    gemFill.addColorStop(0, `rgb(${Math.min(255, tr + 65)}, ${Math.min(255, tg + 65)}, ${Math.min(255, tb + 65)})`);
    gemFill.addColorStop(0.7, `rgb(${tr}, ${tg}, ${tb})`);
    gemFill.addColorStop(1, `rgb(${Math.round(tr * 0.6)}, ${Math.round(tg * 0.6)}, ${Math.round(tb * 0.6)})`);
    ctx.fillStyle = gemFill;
    ctx.beginPath();
    ctx.arc(outX, axisY, gemR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    label('What you see', outX, axisY - gemR - 18, { align: 'center', color: CHAMBER.textDim, size: 11.5, sans: true });
    pill(frame.transmittedName, outX, axisY + gemR + 24, {
      bg: `rgba(${tr}, ${tg}, ${tb}, 0.22)`,
      border: `rgba(${Math.min(255, tr + 50)}, ${Math.min(255, tg + 50)}, ${Math.min(255, tb + 50)}, 0.7)`,
      color: '#FAF7F2',
      size: 12,
    });
  }

  function drawRibbon(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
    alpha: number,
    tSec: number,
    fadeOut = false,
  ): void {
    ctx.save();
    const grad = ctx.createLinearGradient(x1, y1, x2, y2);
    grad.addColorStop(0, color);
    grad.addColorStop(1, fadeOut ? 'rgba(0,0,0,0)' : color);

    // Wide soft outer beam
    ctx.strokeStyle = grad;
    ctx.globalAlpha = alpha * 0.26;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Crisp bright core
    ctx.globalAlpha = alpha * 0.92;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Animated light pulse streaming along the ribbon
    if (!fadeOut) {
      const p = (tSec * 0.7) % 1;
      const px = lerp(x1, x2, p);
      const py = lerp(y1, y2, p);
      ctx.fillStyle = '#FFFFFF';
      ctx.globalAlpha = alpha * 0.85 * Math.sin(p * Math.PI);
      ctx.beginPath();
      ctx.arc(px, py, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function draw(frame: AnyStageFrame): void {
    chamberBackground();
    if (frame.mode === 'particle') drawParticle(frame);
    else if (frame.mode === 'shrink') drawShrink(frame);
    else drawBeam(frame);
  }

  function handleResize(): void {
    measure();
    if (lastFrame && !disposed) draw(lastFrame);
  }

  const observer = new ResizeObserver(handleResize);
  observer.observe(canvas);

  measure();

  return {
    render(frame: AnyStageFrame): void {
      if (disposed) return;
      lastFrame = frame;
      draw(frame);
    },
    resize(): void {
      handleResize();
    },
    dispose(): void {
      disposed = true;
      observer.disconnect();
    },
  };
}
