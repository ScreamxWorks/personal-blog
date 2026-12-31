/**
 * Responsive, theme-aware SVG extinction plot (Milestone 1).
 *
 * - Curve styling comes from CSS custom properties (Warm Workshop tokens),
 *   so light/dark switch for free.
 * - Includes an accurate visible-spectrum rainbow strip along the X-axis
 *   (380–750 nm) so non-specialists immediately connect wavelength numbers
 *   to colours, while UV (<380 nm) and Near-IR (>750 nm) stay neutrally shaded.
 * - Subtle translucent area fill under the active curve for editorial clarity.
 */

import { wavelengthToHex } from '../physics/lspr.ts';

const SVG_NS = 'http://www.w3.org/2000/svg';

export const PLOT_X_MIN = 350;
export const PLOT_X_MAX = 1100;
const PLOT_Y_MAX = 1.5;

export interface PinnedCurve {
  label: string;
  extinctionAt: (wl: number) => number;
}

export interface SpectrumPlotData {
  /** Signature of the sample that produced `extinctionAt` (curve cache key). */
  sampleSignature: string;
  extinctionAt: (wl: number) => number;
  pinned: PinnedCurve | null;
  probeNm: number;
  showPeaks: boolean;
  peaks: { lambdaT: number; widthT: number; lambdaL: number | null; widthL: number } | null;
  /** Optional fixed reference marker (e.g. Beat 4's 830 nm HAMR laser). */
  marker?: { nm: number; label: string } | null;
  /** Accessible one-line summary of the current measurement. */
  ariaSummary: string;
}

export interface SpectrumPlot {
  update(data: SpectrumPlotData): void;
  dispose(): void;
}

export interface SpectrumPlotOptions {
  container: HTMLElement;
  /** Probe dragged/clicked on the plot → wavelength in nm. */
  onProbeChange(wavelengthNm: number): void;
}

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag) as SVGElementTagNameMap[K];
  for (const [key, value] of Object.entries(attrs)) {
    el.setAttribute(key === 'class' ? 'class' : key, String(value));
  }
  return el;
}

export function createSpectrumPlot(options: SpectrumPlotOptions): SpectrumPlot {
  const { container, onProbeChange } = options;

  let width = 0;
  let height = 0;
  let margin = { top: 22, right: 16, bottom: 38, left: 44 };
  let lastData: SpectrumPlotData | null = null;
  let curveSignature = '';
  let disposed = false;

  const uid = `pl-${Math.random().toString(36).slice(2, 7)}`;
  const areaGradId = `${uid}-area`;
  const rainbowGradId = `${uid}-rainbow`;

  // Persistent structure
  const svg = svgEl('svg', { class: 'pl-svg', role: 'img' });
  const defs = svgEl('defs', {});

  // Translucent area gradient under the active curve
  const areaGrad = svgEl('linearGradient', { id: areaGradId, x1: '0', y1: '0', x2: '0', y2: '1' });
  areaGrad.append(
    svgEl('stop', { offset: '0%', class: 'pl-area-stop-top' }),
    svgEl('stop', { offset: '100%', class: 'pl-area-stop-bot' }),
  );

  // Accurate visible-spectrum rainbow gradient (380–750 nm) for the X-axis strip
  const rainbowGrad = svgEl('linearGradient', { id: rainbowGradId, x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
  for (let wl = 380; wl <= 750; wl += 15) {
    const pct = (((wl - 380) / (750 - 380)) * 100).toFixed(1);
    rainbowGrad.appendChild(svgEl('stop', { offset: `${pct}%`, 'stop-color': wavelengthToHex(wl) ?? '#888' }));
  }
  defs.append(areaGrad, rainbowGrad);

  const gBands = svgEl('g', { class: 'pl-bands' });
  const gGrid = svgEl('g', { class: 'pl-grid' });
  const gArea = svgEl('path', { class: 'pl-curve-area', fill: `url(#${areaGradId})` });
  const gPinned = svgEl('path', { class: 'pl-curve-pinned', fill: 'none' });
  const gCurve = svgEl('path', { class: 'pl-curve', fill: 'none' });
  const gPeaks = svgEl('g', { class: 'pl-peaks' });
  const gMarker = svgEl('g', { class: 'pl-marker' });
  const gCursor = svgEl('g', { class: 'pl-cursor' });
  const cursorLine = svgEl('line', { class: 'pl-cursor-line' });
  const cursorDot = svgEl('circle', { class: 'pl-cursor-dot', r: 4.5 });
  const cursorLabel = svgEl('text', { class: 'pl-cursor-label' });
  gCursor.append(cursorLine, cursorDot, cursorLabel);
  svg.append(defs, gBands, gGrid, gArea, gPinned, gCurve, gPeaks, gMarker, gCursor);
  container.appendChild(svg);

  function xScale(nm: number): number {
    return margin.left + ((nm - PLOT_X_MIN) / (PLOT_X_MAX - PLOT_X_MIN)) * (width - margin.left - margin.right);
  }
  function yScale(v: number): number {
    return height - margin.bottom - (v / PLOT_Y_MAX) * (height - margin.top - margin.bottom);
  }
  function xInvert(px: number): number {
    const t = (px - margin.left) / (width - margin.left - margin.right);
    return PLOT_X_MIN + t * (PLOT_X_MAX - PLOT_X_MIN);
  }

  function curvePath(extinctionAt: (wl: number) => number): string {
    const parts: string[] = [];
    for (let nm = PLOT_X_MIN; nm <= PLOT_X_MAX; nm += 4) {
      const v = Math.min(PLOT_Y_MAX, Math.max(0, extinctionAt(nm)));
      parts.push(`${nm === PLOT_X_MIN ? 'M' : 'L'}${xScale(nm).toFixed(1)},${yScale(v).toFixed(1)}`);
    }
    return parts.join('');
  }

  function areaPath(extinctionAt: (wl: number) => number): string {
    const base = yScale(0).toFixed(1);
    const line = curvePath(extinctionAt);
    return `${line}L${xScale(PLOT_X_MAX).toFixed(1)},${base}L${xScale(PLOT_X_MIN).toFixed(1)},${base}Z`;
  }

  function rebuildStatic(): void {
    gBands.replaceChildren();
    gGrid.replaceChildren();

    const plotH = height - margin.top - margin.bottom;

    // UV & Near-IR shaded regions
    const uvRight = xScale(380);
    gBands.appendChild(
      svgEl('rect', { class: 'pl-band', x: margin.left, y: margin.top, width: uvRight - margin.left, height: plotH }),
    );
    const irLeft = xScale(750);
    gBands.appendChild(
      svgEl('rect', { class: 'pl-band', x: irLeft, y: margin.top, width: width - margin.right - irLeft, height: plotH }),
    );

    // Visible-light rainbow strip directly along the X-axis baseline (380–750 nm)
    gBands.appendChild(
      svgEl('rect', {
        x: uvRight,
        y: height - margin.bottom,
        width: irLeft - uvRight,
        height: 4,
        rx: 2,
        fill: `url(#${rainbowGradId})`,
        opacity: 0.9,
      }),
    );

    const uvLabel = svgEl('text', { class: 'pl-band-label', x: margin.left + 4, y: margin.top + 12 });
    uvLabel.textContent = 'UV';
    const irLabel = svgEl('text', { class: 'pl-band-label', x: width - margin.right - 6, y: margin.top + 12, 'text-anchor': 'end' });
    irLabel.textContent = 'Invisible Near-IR';
    gBands.append(uvLabel, irLabel);

    // Grid + ticks
    const tickStep = width >= 600 ? 100 : 200;
    for (let nm = 400; nm <= PLOT_X_MAX; nm += tickStep) {
      const x = xScale(nm);
      gGrid.appendChild(svgEl('line', { class: 'pl-gridline', x1: x, y1: margin.top, x2: x, y2: height - margin.bottom }));
      const t = svgEl('text', { class: 'pl-tick', x, y: height - margin.bottom + 18, 'text-anchor': 'middle' });
      t.textContent = String(nm);
      gGrid.appendChild(t);
    }
    for (const v of [0, 0.5, 1.0, 1.5]) {
      const y = yScale(v);
      gGrid.appendChild(svgEl('line', { class: 'pl-gridline', x1: margin.left, y1: y, x2: width - margin.right, y2: y }));
      const t = svgEl('text', { class: 'pl-tick', x: margin.left - 8, y: y + 4, 'text-anchor': 'end' });
      t.textContent = v.toFixed(1);
      gGrid.appendChild(t);
    }
    const yTitle = svgEl('text', { class: 'pl-axis-title', x: margin.left, y: margin.top - 7, 'text-anchor': 'start' });
    yTitle.textContent = 'Light absorbed / scattered (illustrative)';
    gGrid.appendChild(yTitle);
    const xTitle = svgEl('text', { class: 'pl-axis-title', x: width - margin.right, y: height - 5, 'text-anchor': 'end' });
    xTitle.textContent = 'Wavelength (nm)';
    gGrid.appendChild(xTitle);
  }

  function rebuildCurve(data: SpectrumPlotData): void {
    gCurve.setAttribute('d', curvePath(data.extinctionAt));
    gArea.setAttribute('d', areaPath(data.extinctionAt));
    if (data.pinned) {
      gPinned.setAttribute('d', curvePath(data.pinned.extinctionAt));
      gPinned.style.display = '';
    } else {
      gPinned.style.display = 'none';
    }
    curveSignature = data.sampleSignature;
  }

  function updatePeaks(data: SpectrumPlotData): void {
    gPeaks.replaceChildren();
    if (!data.showPeaks || !data.peaks) return;
    const marks: Array<{ lambda: number }> = [{ lambda: data.peaks.lambdaT }];
    if (data.peaks.lambdaL !== null) marks.push({ lambda: data.peaks.lambdaL });
    for (const m of marks) {
      const x = xScale(m.lambda);
      const y = yScale(Math.min(PLOT_Y_MAX, data.extinctionAt(m.lambda)));
      const tri = svgEl('path', {
        class: 'pl-peak-marker',
        d: `M${x},${y - 9} l4.5,7 l-9,0 Z`,
      });
      const t = svgEl('text', { class: 'pl-peak-label', x, y: y - 13, 'text-anchor': 'middle' });
      t.textContent = `${Math.round(m.lambda)} nm`;
      gPeaks.append(tri, t);
    }
  }

  function updateMarker(data: SpectrumPlotData): void {
    gMarker.replaceChildren();
    const marker = data.marker;
    if (!marker) return;
    const x = xScale(marker.nm);
    if (x < margin.left || x > width - margin.right) return;
    gMarker.appendChild(
      svgEl('line', { class: 'pl-marker-line', x1: x, y1: margin.top, x2: x, y2: height - margin.bottom }),
    );
    const t = svgEl('text', {
      class: 'pl-marker-label',
      x: Math.min(width - margin.right - 6, x + 6),
      y: margin.top + 28,
      'text-anchor': x > width * 0.72 ? 'end' : 'start',
    });
    t.textContent = marker.label;
    gMarker.appendChild(t);
  }

  function updateCursor(data: SpectrumPlotData): void {
    const x = xScale(data.probeNm);
    const v = Math.min(PLOT_Y_MAX, Math.max(0, data.extinctionAt(data.probeNm)));
    const y = yScale(v);
    cursorLine.setAttribute('x1', String(x));
    cursorLine.setAttribute('x2', String(x));
    cursorLine.setAttribute('y1', String(margin.top));
    cursorLine.setAttribute('y2', String(height - margin.bottom));
    cursorDot.setAttribute('cx', String(x));
    cursorDot.setAttribute('cy', String(y));
    cursorLabel.setAttribute('x', String(Math.min(width - margin.right - 4, Math.max(margin.left + 4, x))));
    cursorLabel.setAttribute('text-anchor', x > width * 0.75 ? 'end' : x < margin.left + 60 ? 'start' : 'middle');
    cursorLabel.setAttribute('y', String(Math.max(margin.top + 12, y - 12)));
    cursorLabel.textContent = `${Math.round(data.probeNm)} nm`;
  }

  function render(): void {
    if (!lastData || disposed) return;
    rebuildStatic();
    rebuildCurve(lastData);
    updatePeaks(lastData);
    updateMarker(lastData);
    updateCursor(lastData);
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    svg.setAttribute('aria-label', lastData.ariaSummary);
  }

  function handleResize(): void {
    const nextWidth = Math.max(280, container.clientWidth);
    if (nextWidth === width) return;
    width = nextWidth;
    height = width < 480 ? 200 : 230;
    margin = width < 480 ? { top: 20, right: 12, bottom: 34, left: 38 } : { top: 22, right: 16, bottom: 38, left: 44 };
    curveSignature = '';
    render();
  }

  const observer = new ResizeObserver(handleResize);
  observer.observe(container);

  function probeFromEvent(event: PointerEvent): void {
    const rect = svg.getBoundingClientRect();
    const nm = xInvert(event.clientX - rect.left);
    onProbeChange(Math.round(Math.min(PLOT_X_MAX, Math.max(PLOT_X_MIN, nm))));
  }
  let dragging = false;
  svg.addEventListener('pointerdown', (event) => {
    dragging = true;
    svg.setPointerCapture(event.pointerId);
    probeFromEvent(event);
  });
  svg.addEventListener('pointermove', (event) => {
    if (dragging) probeFromEvent(event);
  });
  svg.addEventListener('pointerup', () => {
    dragging = false;
  });
  svg.addEventListener('pointercancel', () => {
    dragging = false;
  });

  handleResize();

  return {
    update(data: SpectrumPlotData): void {
      if (disposed) return;
      lastData = data;
      if (!width) {
        handleResize();
        return;
      }
      if (data.sampleSignature !== curveSignature) rebuildCurve(data);
      updatePeaks(data);
      updateMarker(data);
      updateCursor(data);
      svg.setAttribute('aria-label', data.ariaSummary);
    },
    dispose(): void {
      disposed = true;
      observer.disconnect();
      svg.remove();
    },
  };
}
