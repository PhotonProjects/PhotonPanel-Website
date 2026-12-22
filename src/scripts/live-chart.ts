/**
 * Small streaming line chart, dependency free.
 *
 * The plot keeps `points + 1` samples. Between two samples the whole drawing
 * slides one step to the left, so the line scrolls continuously instead of
 * jumping. The newest sample enters from the right edge, where an end dot
 * follows the value.
 *
 * Expected markup inside `root`:
 *   [data-plot]   the plot area (position: relative, fixed height)
 *   [data-ticks]  optional y axis labels container
 */

export interface Series {
  label: string;
  color: string;
}

export interface LiveChartOptions {
  series: Series[];
  /** Number of visible intervals. */
  points?: number;
  intervalMs: number;
  /** Fixed upper bound of the y domain. Auto-scaled when omitted. */
  max?: number;
  /** Lowest upper bound used when auto-scaling. */
  minMax?: number;
  format: (value: number) => string;
  tickFormat?: (value: number) => string;
  /** Dashed reference line, e.g. a resource limit. */
  reference?: { value: number; label: string };
  initial?: number[][];
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const TOP_PADDING = 6; // keep the line stroke clear of the top edge (in %)

function niceCeil(value: number): number {
  if (value <= 0) return 1;
  const exponent = Math.floor(Math.log10(value));
  const base = 10 ** exponent;
  const fraction = value / base;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
  return nice * base;
}

export class LiveChart {
  private readonly plot: HTMLElement;
  private readonly ticks: HTMLElement | null;
  private readonly group: SVGGElement;
  private readonly lines: SVGPathElement[] = [];
  private readonly areas: SVGPathElement[] = [];
  private readonly dots: HTMLElement[] = [];
  private readonly gridlines: HTMLElement[] = [];
  private readonly crosshair: HTMLElement;
  private readonly tooltip: HTMLElement;
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  private data: number[][];
  private max: number;
  private lastPush = performance.now();
  private hoverFraction: number | null = null;
  private keyboardIndex: number | null = null;

  constructor(
    root: HTMLElement,
    private readonly options: LiveChartOptions,
  ) {
    this.plot = root.querySelector<HTMLElement>('[data-plot]')!;
    this.ticks = root.querySelector<HTMLElement>('[data-ticks]');
    const n = this.points + 1;
    this.data = options.series.map((_, i) => {
      const initial = options.initial?.[i] ?? [];
      return Array.from({ length: n }, (_, j) => initial[initial.length - n + j] ?? 0);
    });
    this.max = options.max ?? this.autoMax();

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${this.points - 1} 100`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('absolute', 'inset-0', 'h-full', 'w-full', 'overflow-hidden');

    this.group = document.createElementNS(SVG_NS, 'g');
    svg.append(this.group);

    options.series.forEach((series) => {
      const area = document.createElementNS(SVG_NS, 'path');
      area.setAttribute('fill', series.color);
      area.setAttribute('fill-opacity', '0.1');
      const line = document.createElementNS(SVG_NS, 'path');
      line.setAttribute('fill', 'none');
      line.setAttribute('stroke', series.color);
      line.setAttribute('stroke-width', '2');
      line.setAttribute('stroke-linejoin', 'round');
      line.setAttribute('stroke-linecap', 'round');
      line.setAttribute('vector-effect', 'non-scaling-stroke');
      this.group.append(area, line);
      this.areas.push(area);
      this.lines.push(line);
    });

    // Hairline grid, one line per y tick, drawn under the data.
    for (let i = 0; i < 3; i++) {
      const gridline = document.createElement('div');
      gridline.className = 'pointer-events-none absolute inset-x-0 h-px bg-line';
      this.gridlines.push(gridline);
      this.plot.append(gridline);
    }
    this.plot.append(svg);

    if (options.reference) {
      const ref = document.createElement('div');
      ref.className = 'pointer-events-none absolute inset-x-0 border-t-[1.5px] border-dashed border-fg-muted/70';
      ref.style.top = `${this.y(options.reference.value)}%`;
      const label = document.createElement('span');
      label.className = 'absolute right-1 -top-4.5 text-[10px] tabular-nums text-fg-muted';
      label.textContent = options.reference.label;
      ref.append(label);
      this.plot.append(ref);
    }

    options.series.forEach((series) => {
      const dot = document.createElement('span');
      dot.className =
        'pointer-events-none absolute right-0 size-2 translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface';
      dot.style.backgroundColor = series.color;
      this.plot.append(dot);
      this.dots.push(dot);
    });

    this.crosshair = document.createElement('div');
    this.crosshair.className = 'pointer-events-none absolute inset-y-0 hidden w-px bg-fg-muted/50';
    this.tooltip = document.createElement('div');
    this.tooltip.className =
      'pointer-events-none absolute top-1 z-10 hidden min-w-28 rounded-lg border border-line-strong bg-canvas/95 px-2.5 py-2 text-[11px] shadow-xl backdrop-blur';
    this.plot.append(this.crosshair, this.tooltip);

    this.bindPointer();
    this.render(false);
  }

  private get points() {
    return this.options.points ?? 40;
  }

  /** Adds one sample per series and scrolls the chart by one step. */
  push(values: number[]) {
    this.data.forEach((series, i) => {
      series.shift();
      series.push(Math.max(0, values[i] ?? 0));
    });
    if (this.options.max === undefined) {
      // Ease the domain towards its new bound to avoid a jump.
      const target = this.autoMax();
      this.max = target > this.max ? target : this.max + (target - this.max) * 0.2;
    }
    this.lastPush = performance.now();
    this.render(!this.reducedMotion);
  }

  private autoMax() {
    const peak = Math.max(...this.data.flat(), 0);
    return niceCeil(Math.max(peak * 1.15, this.options.minMax ?? 1));
  }

  private y(value: number) {
    return 100 - (Math.min(value, this.max) / this.max) * (100 - TOP_PADDING);
  }

  private render(animate: boolean) {
    const n = this.points;
    this.data.forEach((series, i) => {
      let d = '';
      for (let x = 0; x <= n; x++) d += `${x ? 'L' : 'M'}${x},${this.y(series[x]).toFixed(2)}`;
      this.lines[i].setAttribute('d', d);
      this.areas[i].setAttribute('d', `${d}L${n},100L0,100Z`);
    });

    // Slide: start at the previous position, then move one step left.
    const g = this.group;
    g.style.transition = 'none';
    g.style.transform = animate ? 'translateX(0px)' : 'translateX(-1px)';
    if (animate) {
      void g.getBoundingClientRect();
      g.style.transition = `transform ${this.options.intervalMs}ms linear`;
      g.style.transform = 'translateX(-1px)';
    }

    this.dots.forEach((dot, i) => {
      dot.style.transition = animate ? `top ${this.options.intervalMs}ms linear` : 'none';
      dot.style.top = `${this.y(this.data[i][n])}%`;
    });

    this.renderTicks();
    this.renderTooltip();
  }

  private renderTicks() {
    const values = [this.max, this.max / 2, 0];
    this.gridlines.forEach((gridline, i) => {
      gridline.style.top = `${this.y(values[i])}%`;
      // The dashed reference line already marks the top when it sits there.
      gridline.hidden = this.options.reference?.value === values[i];
    });
    if (!this.ticks) return;
    const format = this.options.tickFormat ?? this.options.format;
    if (this.ticks.childElementCount !== values.length) {
      this.ticks.replaceChildren(
        ...values.map(() => {
          const tick = document.createElement('span');
          tick.className = 'absolute right-0 -translate-y-1/2 text-[10px] tabular-nums text-fg-subtle';
          return tick;
        }),
      );
    }
    values.forEach((value, i) => {
      const tick = this.ticks!.children[i] as HTMLElement;
      tick.style.top = `${this.y(value)}%`;
      tick.textContent = format(value);
    });
  }

  /** How far the drawing has slid since the last sample, from 0 to 1. */
  private progress() {
    if (this.reducedMotion) return 1;
    return Math.min(1, (performance.now() - this.lastPush) / this.options.intervalMs);
  }

  /** Index of the sample under a horizontal fraction of the plot. */
  private indexAt(fraction: number) {
    return Math.max(0, Math.min(this.points, Math.round(fraction * (this.points - 1) + this.progress())));
  }

  private renderTooltip() {
    let index: number | null = null;
    if (this.keyboardIndex !== null) index = this.keyboardIndex;
    else if (this.hoverFraction !== null) index = this.indexAt(this.hoverFraction);

    if (index === null) {
      this.crosshair.classList.add('hidden');
      this.tooltip.classList.add('hidden');
      return;
    }

    const fraction = Math.max(0, Math.min(1, (index - this.progress()) / (this.points - 1)));
    this.crosshair.classList.remove('hidden');
    this.crosshair.style.left = `${fraction * 100}%`;

    const secondsAgo = Math.round(((this.points - index) * this.options.intervalMs) / 1000);
    const rows = this.options.series.map((series, i) => {
      const row = document.createElement('div');
      row.className = 'flex items-center gap-2 py-0.5';
      const key = document.createElement('span');
      key.className = 'h-0.5 w-3 rounded-full';
      key.style.backgroundColor = series.color;
      const value = document.createElement('span');
      value.className = 'font-semibold text-white tabular-nums';
      value.textContent = this.options.format(this.data[i][index]);
      const label = document.createElement('span');
      label.className = 'text-fg-muted';
      label.textContent = series.label;
      row.append(key, value, label);
      return row;
    });
    const time = document.createElement('div');
    time.className = 'mb-1 text-[10px] text-fg-subtle';
    time.textContent = secondsAgo <= 0 ? 'Now' : `${secondsAgo}s ago`;
    this.tooltip.replaceChildren(time, ...rows);
    this.tooltip.classList.remove('hidden');

    const flip = fraction > 0.55;
    this.tooltip.style.left = flip ? '' : `calc(${fraction * 100}% + 10px)`;
    this.tooltip.style.right = flip ? `calc(${(1 - fraction) * 100}% + 10px)` : '';
  }

  private bindPointer() {
    const plot = this.plot;
    plot.addEventListener('pointermove', (event) => {
      const rect = plot.getBoundingClientRect();
      this.keyboardIndex = null;
      this.hoverFraction = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
      this.renderTooltip();
    });
    plot.addEventListener('pointerleave', () => {
      this.hoverFraction = null;
      this.renderTooltip();
    });

    // Keyboard: focus shows the latest sample, arrows walk through history.
    plot.tabIndex = 0;
    plot.addEventListener('focus', () => {
      this.keyboardIndex = this.points;
      this.renderTooltip();
    });
    plot.addEventListener('blur', () => {
      this.keyboardIndex = null;
      this.renderTooltip();
    });
    plot.addEventListener('keydown', (event) => {
      if (this.keyboardIndex === null) return;
      if (event.key === 'ArrowLeft') this.keyboardIndex = Math.max(1, this.keyboardIndex - 1);
      else if (event.key === 'ArrowRight') this.keyboardIndex = Math.min(this.points, this.keyboardIndex + 1);
      else return;
      event.preventDefault();
      this.renderTooltip();
    });
  }
}
