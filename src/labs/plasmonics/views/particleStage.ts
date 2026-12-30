/**
 * Canvas 2D "optical chamber" stage for Part 1 (LSPR).
 *
 * The chamber is deliberately dark in *both* site themes: light waves and
 * glowing electrons need contrast (locked spec decision). Everything
 * outside this canvas follows the Warm Workshop theme.
 *
 * Geometry is continuous: dragging the shape slider stretches the particle
 * smoothly from a perfect circle into a capsule nanorod — no jumps. All
 * labels sit at fixed Y coordinates so text never bounces around.
 *
 * Pure rendering: it observes state, it never changes it.
 */

import { bandName, spectralRegion, wavelengthToHex } from '../physics/lspr.ts';

export interface StageFrame {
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

export interface ParticleStage {
  render(frame: StageFrame): void;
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
   Stage view
   ========================================================================== */

export function createParticleStage(canvas: HTMLCanvasElement): ParticleStage {
  const maybeCtx = canvas.getContext('2d');
  if (!maybeCtx) throw new Error('Canvas 2D context unavailable');
  const ctx: CanvasRenderingContext2D = maybeCtx;

  let cssWidth = 0;
  let cssHeight = 0;
  let lastFrame: StageFrame | null = null;
  let disposed = false;

  function measure(): void {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cssWidth = Math.max(280, rect.width);
    cssHeight = Math.max(220, Math.min(400, Math.round(cssWidth * 0.55)));
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function label(
    text: string,
    x: number,
    y: number,
    opts: { align?: CanvasTextAlign; color?: string; size?: number } = {},
  ): void {
    ctx.font = `${opts.size ?? 12}px "IBM Plex Mono", ui-monospace, monospace`;
    ctx.textAlign = opts.align ?? 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = opts.color ?? CHAMBER.text;
    ctx.fillText(text, x, y);
  }

  function draw(frame: StageFrame): void {
    const W = cssWidth;
    const H = cssHeight;

    // Chamber background
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, CHAMBER.bgTop);
    bg.addColorStop(1, CHAMBER.bgBottom);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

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

  function handleResize(): void {
    measure();
    if (lastFrame && !disposed) draw(lastFrame);
  }

  const observer = new ResizeObserver(handleResize);
  observer.observe(canvas);

  measure();

  return {
    render(frame: StageFrame): void {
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