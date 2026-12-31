/**
 * Canvas 2D "optical chamber" stage for Part 1 (LSPR).
 *
 * The chamber is deliberately dark in *both* site themes: light waves and
 * glowing electrons need contrast (locked spec decision). Everything
 * outside this canvas follows the Warm Workshop theme.
 *
 * Three render modes share this one canvas:
 *  - 'particle' — the classic wave-in → particle view (Beat 2, Beat 4, Full Lab)
 *  - 'shrink'   — Beat 1: a solid gold bar shrinking into nanoparticles
 *                 while the glass turns from metallic yellow to deep ruby red
 *  - 'beam'     — Beat 3: daylight in → stolen band → transmitted colour out
 *
 * Geometry is continuous: dragging the shape slider stretches the particle
 * smoothly from a perfect circle into a capsule nanorod — no jumps. All
 * labels sit at fixed Y coordinates so text never bounces around.
 *
 * Pure rendering: it observes state, it never changes it.
 */

import { bandName, spectralRegion, wavelengthToHex } from '../physics/lspr.ts';
import { sizeLabel } from '../state/story.ts';

export interface StageFrame {
  mode: 'particle';
  wavelengthNm: number;
  /** Normalised oscillator amplitude of the electron cloud (0 ≈ still). */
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
  bgTop: '#191714',
  bgBottom: '#131109',
  text: '#B2A799',
  textDim: '#7E7568',
  axis: '#3A342C',
  invisible: 'rgba(196, 190, 180, 0.55)',
  electron: '#9EDCFF',
  chargePlus: '#FF9E7A',
  chargeMinus: '#8FB8FF',
  auLight: '#F2C879',
  auMid: '#C89338',
  auDark: '#6E4A14',
  agLight: '#EDEFF4',
  agMid: '#A9ADBB',
  agDark: '#565B6B',
  // Beat 1 endpoints of the glass colour morph (metallic yellow → deep ruby).
  glassStart: [214, 182, 96] as const,
  glassEnd: [148, 20, 44] as const,
} as const;

/** Visual oscillation rate — real plasmons are ~10^15 Hz; this is slow motion. */
const VISUAL_HZ = 0.45;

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
 * slider drag never jumps. The exponent 0.35 keeps ry well-behaved and rx
 * proportional (rx = ry · ar exactly — the capsule stays parallel-sided).
 */
export function particleRadii(ar: number, diaNm: number, baseR: number): ParticleRadii {
  const scale = diameterScale(diaNm);
  const ry = baseR * scale / Math.pow(Math.max(1, ar), 0.35);
  return { rx: ry * Math.max(1, ar), ry };
}

/**
 * `count` points evenly spaced by arc length around a capsule (stadium)
 * centred at (cx, cy) with half-width rx ≥ ry: two straight runs of length
 * 2(rx − ry) plus two semicircular endcaps of radius ry. For a circle
 * (rx === ry) this reduces to evenly spaced points on the circle.
 */
export function capsulePoints(
  count: number,
  rx: number,
  ry: number,
  cx: number,
  cy: number,
): Array<{ x: number; y: number }> {
  const straight = Math.max(0, rx - ry); // half-length of each straight run
  const perimeter = 4 * straight + 2 * Math.PI * ry;
  const points: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < count; i++) {
    let s = (i / count) * perimeter;
    let x: number;
    let y: number;
    if (s < 2 * straight) {
      // Top edge, left → right
      x = cx - straight + s;
      y = cy - ry;
    } else if ((s -= 2 * straight) < 2 * straight) {
      // Bottom edge, right → left
      x = cx + straight - s;
      y = cy + ry;
    } else {
      // Endcaps: first the right cap (−90° → +90°), then the left cap.
      (s -= 2 * straight);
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
  { short: 'Blue', from: 380, to: 495, color: '#8FA6FF' },
  { short: 'Green', from: 495, to: 565, color: '#7FE08A' },
  { short: 'Yellow', from: 565, to: 630, color: '#F2C879' },
  { short: 'Red', from: 630, to: 750, color: '#FF8A7A' },
];

/** Which visible band a resonance sits in (clamped — off-scale peaks pick an end). */
export function absorbedBand(lambdaT: number): BeamBand {
  for (const band of BEAM_BANDS) {
    if (lambdaT < band.to) return band;
  }
  return BEAM_BANDS[BEAM_BANDS.length - 1];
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
    cssHeight = Math.max(220, Math.min(400, Math.round(cssWidth * 0.55)) || 300);
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function label(
    text: string,
    x: number,
    y: number,
    opts: { align?: CanvasTextAlign; color?: string; size?: number; bold?: boolean } = {},
  ): void {
    ctx.font = `${opts.bold ? 'bold ' : ''}${opts.size ?? 12}px "IBM Plex Mono", ui-monospace, monospace`;
    ctx.textAlign = opts.align ?? 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = opts.color ?? CHAMBER.text;
    ctx.fillText(text, x, y);
  }

  function chamberBackground(): void {
    const bg = ctx.createLinearGradient(0, 0, 0, cssHeight);
    bg.addColorStop(0, CHAMBER.bgTop);
    bg.addColorStop(1, CHAMBER.bgBottom);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cssWidth, cssHeight);
  }

  /** Small deterministic particle scatter (no RNG — stable across frames). */
  function scatter(count: number, cx: number, cy: number, spread: number): Array<{ x: number; y: number; r: number }> {
    const pts: Array<{ x: number; y: number; r: number }> = [];
    for (let i = 0; i < count; i++) {
      // Golden-angle spiral for even, organic spread.
      const a = i * 2.399963;
      const rad = spread * Math.sqrt((i + 0.5) / count);
      pts.push({ x: cx + rad * Math.cos(a), y: cy + rad * Math.sin(a), r: 2.2 + (i % 3) * 0.9 });
    }
    return pts;
  }

  /* ---- Mode: 'particle' (Beat 2, Beat 4, Full Lab) ---------------------- */
  function drawParticle(frame: StageFrame): void {
    const W = cssWidth;
    const H = cssHeight;

    // ---- Fixed layout coordinates (labels never move) --------------------
    const axisY = Math.round(H * 0.46);
    const particleX = Math.round(W * 0.62);
    const baseR = Math.min(W, H) * 0.13;
    const TOP_Y = 16; // incoming-light + particle captions
    const BOTTOM_CAPTION_Y = H - 64; // "Electrons moving"
    const SWATCH_Y = H - 42;
    const SWATCH_H = 26;

    const { rx, ry } = particleRadii(frame.ar, frame.diaNm, baseR);

    // Optical axis (hairline)
    ctx.strokeStyle = CHAMBER.axis;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(12, axisY + 0.5);
    ctx.lineTo(W - 12, axisY + 0.5);
    ctx.stroke();

    // ---- Incoming light wave ------------------------------------------
    const visible = wavelengthToHex(frame.wavelengthNm);
    const region = spectralRegion(frame.wavelengthNm);
    const waveColor = visible ?? CHAMBER.invisible;
    const waveLeft = 16;
    const waveRight = particleX - rx - 14;
    const periodPx = Math.max(14, frame.wavelengthNm * 0.075);
    const waveAmp = Math.min(14, H * 0.05);
    const phase = 2 * Math.PI * VISUAL_HZ * frame.timeSec;

    ctx.strokeStyle = waveColor;
    ctx.lineWidth = visible ? 2 : 1.5;
    ctx.setLineDash(visible ? [] : [5, 4]);
    ctx.beginPath();
    for (let x = waveLeft; x <= waveRight; x += 2) {
      const y = axisY + waveAmp * Math.sin(((x - waveLeft) / periodPx) * 2 * Math.PI - phase);
      if (x === waveLeft) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Direction arrow
    ctx.fillStyle = waveColor;
    ctx.beginPath();
    ctx.moveTo(waveRight + 10, axisY);
    ctx.lineTo(waveRight - 2, axisY - 5);
    ctx.lineTo(waveRight - 2, axisY + 5);
    ctx.closePath();
    ctx.fill();

    // ---- Fixed-position captions ------------------------------------------
    const band = bandName(frame.wavelengthNm);
    const invisibleNote = region === 'visible' ? '' : ' · invisible';
    label(
      `Light · ${Math.round(frame.wavelengthNm)} nm ${band.toLowerCase()}${invisibleNote}`,
      waveLeft,
      TOP_Y,
    );
    const metalName = frame.metal === 'Au' ? 'Gold' : 'Silver';
    const shapeNote = frame.isRod
      ? `${metalName} rod ${frame.ar.toFixed(2)}× · light at ${Math.round(frame.polarisationDeg)}°`
      : `${metalName} sphere`;
    label(`${shapeNote} · ${Math.round(frame.diaNm)} nm`, W - 14, TOP_Y, { align: 'right' });
    label('Electrons moving', particleX, BOTTOM_CAPTION_Y, { align: 'center', color: CHAMBER.textDim });

    // ---- Particle glow when resonating ---------------------------------
    const glow = Math.min(1, Math.max(0, frame.amplitude - 0.25) / 0.75);
    if (glow > 0.02) {
      const glowGrad = ctx.createRadialGradient(particleX, axisY, ry * 0.4, particleX, axisY, Math.max(rx, ry) * 2.4);
      const glowColor = frame.metal === 'Au' ? '242, 200, 121' : '220, 226, 240';
      glowGrad.addColorStop(0, `rgba(${glowColor}, ${0.28 * glow})`);
      glowGrad.addColorStop(1, `rgba(${glowColor}, 0)`);
      ctx.fillStyle = glowGrad;
      ctx.fillRect(
        particleX - Math.max(rx, ry) * 2.4,
        axisY - Math.max(rx, ry) * 2.4,
        Math.max(rx, ry) * 4.8,
        Math.max(rx, ry) * 4.8,
      );
    }

    // ---- Electron cloud displacement ------------------------------------
    // Displacement exaggerated and slowed for visibility (captioned below).
    const theta = (frame.polarisationDeg * Math.PI) / 180;
    const dispPx =
      Math.min(1, frame.amplitude) * Math.min(W, H) * 0.075 *
      Math.cos(2 * Math.PI * VISUAL_HZ * frame.timeSec - frame.phaseLag);
    const dx = dispPx * Math.cos(theta);
    const dy = -dispPx * Math.sin(theta);

    // ---- Particle body: capsule (stadium) — circle at ar = 1 --------------
    const metalLight = frame.metal === 'Au' ? CHAMBER.auLight : CHAMBER.agLight;
    const metalMid = frame.metal === 'Au' ? CHAMBER.auMid : CHAMBER.agMid;
    const metalDark = frame.metal === 'Au' ? CHAMBER.auDark : CHAMBER.agDark;
    const bodyX = particleX + dx * 0.4;
    const bodyY = axisY + dy * 0.4;
    const body = ctx.createRadialGradient(
      bodyX - rx * 0.35,
      bodyY - ry * 0.35,
      ry * 0.15,
      bodyX,
      bodyY,
      Math.max(rx, ry) * 1.15,
    );
    body.addColorStop(0, metalLight);
    body.addColorStop(0.55, metalMid);
    body.addColorStop(1, metalDark);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.roundRect(bodyX - rx, bodyY - ry, rx * 2, ry * 2, ry);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Electrons riding the rim, evenly spaced around the capsule perimeter
    const rimPoints = capsulePoints(14, rx * 0.88, ry * 0.88, particleX, axisY);
    ctx.fillStyle = CHAMBER.electron;
    for (const p of rimPoints) {
      ctx.beginPath();
      ctx.arc(p.x + dx, p.y + dy, 2.2, 0, 2 * Math.PI);
      ctx.fill();
    }

    // Surface charge separation labels (+ / −) at the displacement ends
    const chargeMag = Math.min(1, Math.abs(dispPx) / (Math.min(W, H) * 0.05));
    if (chargeMag > 0.08) {
      const axisUnitX = Math.cos(theta);
      const axisUnitY = -Math.sin(theta);
      const sign = dispPx >= 0 ? 1 : -1;
      ctx.font = 'bold 15px "IBM Plex Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha = chargeMag;
      ctx.fillStyle = CHAMBER.chargePlus;
      ctx.fillText('+', particleX + axisUnitX * (rx + 16) * sign, axisY + axisUnitY * (ry + 14) * sign);
      ctx.fillStyle = CHAMBER.chargeMinus;
      ctx.fillText('−', particleX - axisUnitX * (rx + 16) * sign, axisY - axisUnitY * (ry + 14) * sign);
      ctx.globalAlpha = 1;
    }

    // ---- Backlit cuvette strip (fixed bottom row) --------------------------
    const swatchW = Math.min(220, W * 0.38);
    const swatchX = 14;
    const [r, g, b] = frame.vialRgb;
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    ctx.beginPath();
    ctx.roundRect(swatchX, SWATCH_Y, swatchW, SWATCH_H, 4);
    ctx.fill();
    ctx.strokeStyle = CHAMBER.axis;
    ctx.stroke();
    label(`Liquid colour · ${frame.vialName}`, swatchX + swatchW + 12, SWATCH_Y + SWATCH_H / 2);
  }

  /* ---- Mode: 'shrink' (Beat 1 — the Paradox) ---------------------------- */
  function drawShrink(frame: ShrinkStageFrame): void {
    const W = cssWidth;
    const H = cssHeight;
    const TOP_Y = 16;

    // Log progress 0 (1 cm bar) → 1 (24 nm particle).
    const t = Math.min(1, Math.max(0, (Math.log10(1e7) - Math.log10(Math.max(24, frame.sizeNm))) / (Math.log10(1e7) - Math.log10(24))));

    const barX = Math.round(W * 0.26);
    const vialX = Math.round(W * 0.68);
    const axisY = Math.round(H * 0.5);
    const unit = Math.min(W, H);

    // ---- Gold bar → nanoparticle cloud ----------------------------------
    // Bar shrinks over the first 70% of the drag; the cloud takes over after.
    const barFade = 1 - Math.min(1, Math.max(0, (t - 0.62) / 0.2));
    const barH = unit * (0.34 - 0.3 * t);
    if (barFade > 0.02 && barH > 2) {
      const barW = barH * 1.7;
      ctx.globalAlpha = barFade;
      const grad = ctx.createLinearGradient(barX, axisY - barH / 2, barX, axisY + barH / 2);
      grad.addColorStop(0, CHAMBER.auLight);
      grad.addColorStop(0.5, CHAMBER.auMid);
      grad.addColorStop(1, CHAMBER.auDark);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(barX - barW / 2, axisY - barH / 2, barW, barH, Math.min(6, barH * 0.2));
      ctx.fill();
      // Gleam
      ctx.strokeStyle = 'rgba(255, 240, 200, 0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(barX - barW * 0.36, axisY - barH * 0.28);
      ctx.lineTo(barX + barW * 0.3, axisY - barH * 0.28);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Nanoparticle cloud appears as the bar breaks apart.
    const cloudT = Math.min(1, Math.max(0, (t - 0.62) / 0.25));
    if (cloudT > 0.02) {
      const pts = scatter(Math.round(4 + 10 * cloudT), barX, axisY, unit * 0.14);
      ctx.globalAlpha = cloudT;
      for (const p of pts) {
        const g = ctx.createRadialGradient(p.x, p.y, 0.4, p.x, p.y, p.r * 3.2);
        g.addColorStop(0, 'rgba(242, 200, 121, 0.5)');
        g.addColorStop(1, 'rgba(242, 200, 121, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 3.2, 0, 2 * Math.PI);
        ctx.fill();
        ctx.fillStyle = CHAMBER.auMid;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, 2 * Math.PI);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // ---- Glass vial: metallic yellow → deep ruby red ----------------------
    const glassT = Math.min(1, Math.max(0, (t - 0.7) / 0.3));
    const [r0, g0, b0] = CHAMBER.glassStart;
    const [r1, g1, b1] = CHAMBER.glassEnd;
    const rr = Math.round(r0 + (r1 - r0) * glassT);
    const gg = Math.round(g0 + (g1 - g0) * glassT);
    const bb = Math.round(b0 + (b1 - b0) * glassT);
    const vialW = unit * 0.2;
    const vialH = unit * 0.42;
    const vialTop = axisY - vialH / 2;
    // Liquid
    ctx.fillStyle = `rgb(${rr}, ${gg}, ${bb})`;
    ctx.beginPath();
    ctx.roundRect(vialX - vialW / 2, vialTop + vialH * 0.18, vialW, vialH * 0.82, 6);
    ctx.fill();
    // Suspended nanoparticles inside the vial once the cloud forms
    if (cloudT > 0.02) {
      ctx.globalAlpha = cloudT * 0.85;
      for (const p of scatter(7, vialX, axisY + vialH * 0.12, vialW * 0.3)) {
        ctx.fillStyle = 'rgba(30, 8, 12, 0.55)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.6, 0, 2 * Math.PI);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // Glass outline + rim
    ctx.strokeStyle = 'rgba(178, 167, 153, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(vialX - vialW / 2, vialTop, vialW, vialH, 8);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(vialX - vialW / 2, vialTop + vialH * 0.18);
    ctx.lineTo(vialX + vialW / 2, vialTop + vialH * 0.18);
    ctx.stroke();

    // ---- Captions (fixed positions) ----------------------------------------
    label(`Solid gold · ${sizeLabel(frame.sizeNm)}`, 14, TOP_Y);
    label(glassT >= 0.99 ? 'Deep ruby red' : glassT > 0.05 ? '…turning red' : 'Metallic yellow', vialX, H - 20, {
      align: 'center',
      color: glassT >= 0.99 ? '#E8A0A8' : CHAMBER.textDim,
    });
  }

  /* ---- Mode: 'beam' (Beat 3 — Why Red?) ---------------------------------- */
  function drawBeam(frame: BeamStageFrame): void {
    const W = cssWidth;
    const H = cssHeight;
    const TOP_Y = 16;

    const axisY = Math.round(H * 0.5);
    const srcX = Math.round(W * 0.1);
    const vialX = Math.round(W * 0.5);
    const vialW = Math.min(W * 0.16, 90);
    const vialH = Math.min(H * 0.52, 170);
    const vialTop = axisY - vialH / 2;
    const eyeX = Math.round(W * 0.88);

    const stolen = absorbedBand(frame.lambdaT);
    const shimmer = 0.85 + 0.15 * Math.sin(2 * Math.PI * VISUAL_HZ * frame.timeSec);

    // ---- Daylight source ---------------------------------------------------
    const srcGlow = ctx.createRadialGradient(srcX, axisY, 1, srcX, axisY, 26);
    srcGlow.addColorStop(0, 'rgba(255, 252, 240, 0.9)');
    srcGlow.addColorStop(1, 'rgba(255, 252, 240, 0)');
    ctx.fillStyle = srcGlow;
    ctx.beginPath();
    ctx.arc(srcX, axisY, 26, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = '#FFF8E8';
    ctx.beginPath();
    ctx.arc(srcX, axisY, 7, 0, 2 * Math.PI);
    ctx.fill();
    label('Daylight', srcX, TOP_Y, { align: 'center' });

    // ---- Vial with nanoparticles ------------------------------------------
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.beginPath();
    ctx.roundRect(vialX - vialW / 2, vialTop, vialW, vialH, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(178, 167, 153, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(vialX - vialW / 2, vialTop, vialW, vialH, 8);
    ctx.stroke();
    const metalMid = frame.metal === 'Au' ? CHAMBER.auMid : CHAMBER.agMid;
    ctx.globalAlpha = 0.9;
    for (const p of scatter(8, vialX, axisY, vialW * 0.28)) {
      ctx.fillStyle = metalMid;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.4, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // ---- Rays in, stolen band, rays out ------------------------------------
    const n = BEAM_BANDS.length;
    for (let i = 0; i < n; i++) {
      const band = BEAM_BANDS[i];
      const inY = vialTop + (vialH * (i + 0.5)) / n;
      const isStolen = band === stolen;

      // Incoming ray (source → vial), fan spread from the source.
      rayGradient(srcX, axisY, vialX - vialW / 2, inY, band.color, shimmer, isStolen ? 0.35 : 0.85);
      // Inside the vial: stolen rays fade out onto a glowing particle.
      if (isStolen) {
        const glowX = vialX;
        const g = ctx.createRadialGradient(glowX, inY, 1, glowX, inY, 18);
        g.addColorStop(0, band.color);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = 0.7 * shimmer;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(glowX, inY, 18, 0, 2 * Math.PI);
        ctx.fill();
        ctx.globalAlpha = 1;
        label(`${band.short} stolen`, vialX, vialTop - 12, { align: 'center', color: band.color, bold: true });
      } else {
        rayGradient(vialX + vialW / 2, inY, eyeX - 16, axisY, band.color, shimmer, 0.85);
      }
    }

    // ---- Transmitted colour + eye ------------------------------------------
    const [tr, tg, tb] = frame.rgb;
    const outGlow = ctx.createRadialGradient(eyeX - 26, axisY, 2, eyeX - 26, axisY, 30);
    outGlow.addColorStop(0, `rgba(${tr}, ${tg}, ${tb}, ${0.85 * shimmer})`);
    outGlow.addColorStop(1, `rgba(${tr}, ${tg}, ${tb}, 0)`);
    ctx.fillStyle = outGlow;
    ctx.beginPath();
    ctx.arc(eyeX - 26, axisY, 30, 0, 2 * Math.PI);
    ctx.fill();

    // Simple eye: outline + pupil, facing the beam.
    ctx.strokeStyle = CHAMBER.text;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(eyeX, axisY, 13, 8, 0, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = `rgb(${tr}, ${tg}, ${tb})`;
    ctx.beginPath();
    ctx.arc(eyeX - 4, axisY, 3.4, 0, 2 * Math.PI);
    ctx.fill();
    label('you', eyeX, axisY + 22, { align: 'center', color: CHAMBER.textDim });
    label(frame.transmittedName, eyeX - 26, axisY + 34, { align: 'center', color: `rgb(${tr}, ${tg}, ${tb})`, bold: true });

    label(frame.metal === 'Au' ? 'Gold nanoparticles' : 'Silver nanoparticles', 14, H - 20);
  }

  function rayGradient(
    x1: number, y1: number, x2: number, y2: number,
    color: string, alpha: number, coreAlpha: number,
  ): void {
    const grad = ctx.createLinearGradient(x1, y1, x2, y2);
    grad.addColorStop(0, color);
    grad.addColorStop(1, color);
    ctx.globalAlpha = alpha * coreAlpha;
    ctx.strokeStyle = grad;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.globalAlpha = 1;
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