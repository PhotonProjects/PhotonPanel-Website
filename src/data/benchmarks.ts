/**
 * Benchmark results, copied from the "Comparison with other daemons" section
 * of the Photon Daemon README. Update both places together.
 */
export interface Daemon {
  id: string;
  name: string;
  language: string;
  highlight?: boolean;
}

export interface Metric {
  id: string;
  label: string;
  unit: 'MiB' | '%';
  /** Index matches `daemons`. */
  values: number[];
  summary: string;
}

export const daemons: Daemon[] = [
  { id: 'photon', name: 'Photon Daemon', language: 'Rust', highlight: true },
  { id: 'wings', name: 'Pterodactyl Wings', language: 'Go' },
  { id: 'pelican', name: 'Pelican Wings', language: 'Go' },
  { id: 'feather', name: 'FeatherWings', language: 'Go' },
];

export const metrics: Metric[] = [
  {
    id: 'rss-load',
    label: 'Memory under load',
    unit: 'MiB',
    values: [19.1, 47.4, 57.4, 75.4],
    summary: '5 servers and 10 websocket clients for 19.1 MiB of RAM, 2.5× less than Pterodactyl Wings.',
  },
  {
    id: 'rss-idle',
    label: 'Memory at idle',
    unit: 'MiB',
    values: [16.3, 31.1, 36.8, 61.6],
    summary: 'About half the memory of Pterodactyl Wings at idle, and a quarter of FeatherWings.',
  },
  {
    id: 'cpu-load',
    label: 'CPU under load',
    unit: '%',
    values: [1.92, 4.51, 3.08, 2.7],
    summary: '1.92% of one core while streaming about 108 console messages per second.',
  },
  {
    id: 'cpu-idle',
    label: 'CPU at idle',
    unit: '%',
    values: [0, 0.03, 0.05, 0.35],
    summary: 'With nothing to do, the daemon does nothing: 0.00% of a core over 60 seconds.',
  },
  {
    id: 'binary',
    label: 'Binary size',
    unit: 'MiB',
    values: [17.1, 35.6, 41.2, 57.3],
    summary: 'One static binary, half the size of Pterodactyl Wings, with no system library to install.',
  },
];

export const methodology = [
  { label: 'Machine', value: 'Debian 13, Docker 26, 10 threads' },
  { label: 'Panel', value: 'The same mock panel for all four daemons' },
  { label: 'Idle', value: 'Daemon just booted, no server, measured over 60 seconds' },
  {
    label: 'Load',
    value: '5 servers printing 10 console lines per second, 2 websocket clients each (about 108 messages per second), over 60 seconds',
  },
  {
    label: 'Builds',
    value: 'Go daemons built from source with CGO_ENABLED=0 -trimpath -ldflags="-s -w" (Pelican Wings dd9f16d, FeatherWings e7d8cee, December 2026)',
  },
  { label: 'CPU', value: 'Percentage of one core' },
];

export function formatMetric(value: number, unit: Metric['unit']) {
  return unit === '%' ? `${value.toFixed(2)}%` : `${value.toFixed(1)} MiB`;
}
