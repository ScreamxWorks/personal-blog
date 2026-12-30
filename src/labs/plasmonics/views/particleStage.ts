/**
 * Canvas 2D "optical chamber" stage for Part 1 (LSPR).
 *
 * The chamber is deliberately dark in *both* site themes: light waves and
 * glowing electrons need contrast (locked spec decision). Everything
 * outside this canvas follows the Warm Workshop theme.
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

    const axisY = Math.round(H * 0.42);
    const particleX = Math.round(W * 0.62);
    const baseR = Math.min(W, H) * 0.14;
    const rx = frame.isRod ? baseR * (0.55 + 0.42 * frame.ar) : baseR;
    const ry = frame.isRod ? baseR * 0.52 : baseR;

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
    const waveAmp = Math.min(16, H * 0.06);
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

    const band = bandName(frame.wavelengthNm);
    const invisibleNote = region === 'visible' ? '' : ' (invisible)';
    label(
      `Incoming light · ${Math.round(frame.wavelengthNm)} nm ${band.toLowerCase()}${invisibleNote}`,
      waveLeft,
      axisY - waveAmp - 18,
    );

    // ---- Particle glow when resonating ---------------------------------
    const glow = Math.min(1, Math.max(0, frame.amplitude - 0.25) / 0.75);
    if (glow > 0.02) {
      const glowGrad = ctx.createRadialGradient(particleX, axisY, ry * 0.4, particleX, axisY, rx * 2.6);
      const glowColor = frame.metal === 'Au' ? '242, 200, 121' : '220, 226, 240';
      glowGrad.addColorStop(0, `rgba(${glowColor}, ${0.28 * glow})`);
      glowGrad.addColorStop(1, `rgba(${glowColor}, 0)`);
      ctx.fillStyle = glowGrad;
      ctx.fillRect(particleX - rx * 2.6, axisY - rx * 2.6, rx * 5.2, rx * 5.2);
    }

    // ---- Electron cloud displacement ------------------------------------
    // Displacement exaggerated and slowed for visibility (labelled below).
    const theta = (frame.polarisationDeg * Math.PI) / 180;
    // Field component along the rod's long axis drives the longitudinal mode.
    const dispPx =
      Math.min(1, frame.amplitude) * Math.min(W, H) * 0.075 *
      Math.cos(2 * Math.PI * VISUAL_HZ * frame.timeSec - frame.phaseLag);
    const dx = dispPx * Math.cos(theta);
    const dy = -dispPx * Math.sin(theta);

    // ---- Particle body ---------------------------------------------------
    const metalLight = frame.metal === 'Au' ? CHAMBER.auLight : CHAMBER.agLight;
    const metalMid = frame.metal === 'Au' ? CHAMBER.auMid : CHAMBER.agMid;
    const metalDark = frame.metal === 'Au' ? CHAMBER.auDark : CHAMBER.agDark;
    const body = ctx.createRadialGradient(
      particleX - rx * 0.35 + dx * 0.4,
      axisY - ry * 0.35 + dy * 0.4,
      ry * 0.15,
      particleX + dx * 0.4,
      axisY + dy * 0.4,
      Math.max(rx, ry) * 1.15,
    );
    body.addColorStop(0, metalLight);
    body.addColorStop(0.55, metalMid);
    body.addColorStop(1, metalDark);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(particleX + dx * 0.4, axisY + dy * 0.4, rx, ry, 0, 0, 2 * Math.PI);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Electrons riding the rim, cloud shifted by the displacement
    const electronCount = 14;
    ctx.fillStyle = CHAMBER.electron;
    for (let i = 0; i < electronCount; i++) {
      const a = (i / electronCount) * 2 * Math.PI + 0.21;
      const ex = particleX + Math.cos(a) * rx * 0.82 + dx;
      const ey = axisY + Math.sin(a) * ry * 0.82 + dy;
      ctx.beginPath();
      ctx.arc(ex, ey, 2.2, 0, 2 * Math.PI);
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
      ctx.fillStyle = CHAMBER.chargePlus;
      ctx.globalAlpha = chargeMag;
      ctx.fillText('+', particleX + axisUnitX * (rx + 16) * sign, axisY + axisUnitY * (ry + 14) * sign);
      ctx.fillStyle = CHAMBER.chargeMinus;
      ctx.fillText('−', particleX - axisUnitX * (rx + 16) * sign, axisY - axisUnitY * (ry + 14) * sign);
      ctx.globalAlpha = 1;
    }

    // ---- Callouts ----------------------------------------------------------
    label('Sloshing conduction electrons', particleX, axisY + Math.max(rx, ry) + 26, {
      align: 'center',
    });
    label(
      frame.isRod ? `Nanorod · ${frame.ar.toFixed(2)}× · field at ${Math.round(frame.polarisationDeg)}°` : 'Sphere',
      particleX,
      axisY - Math.max(rx, ry) - 14,
      { align: 'center', color: CHAMBER.textDim },
    );
    label('Schematic geometry · electron motion slowed & exaggerated', 14, H - 58, {
      color: CHAMBER.textDim,
      size: 11,
    });

    // ---- Backlit cuvette strip ---------------------------------------------
    const swatchW = Math.min(240, W * 0.42);
    const swatchH = 26;
    const swatchX = 14;
    const swatchY = H - 42;
    const [r, g, b] = frame.vialRgb;
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    ctx.beginPath();
    ctx.roundRect(swatchX, swatchY, swatchW, swatchH, 4);
    ctx.fill();
    ctx.strokeStyle = CHAMBER.axis;
    ctx.stroke();
    label(`Backlit liquid · ${frame.vialName} (approximate)`, swatchX + swatchW + 12, swatchY + swatchH / 2, {
      color: CHAMBER.text,
    });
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