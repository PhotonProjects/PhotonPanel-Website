/**
 * Simulation behind the hero mockup: a game server that boots, runs, receives
 * players and reacts to the power buttons and console commands.
 *
 * Daemon messages are the ones Photon Daemon really sends to the console
 * (src/server/power.rs in Photon-Daemon). Everything else is made up.
 */
import { LiveChart } from './live-chart';

type State = 'offline' | 'starting' | 'running' | 'stopping';
type LineKind = 'info' | 'warn' | 'daemon' | 'input' | 'raw' | 'chat';

const INTERVAL_MS = 1000;
const POINTS = 40;
const MAX_LINES = 160;
const LIMITS = { cpu: 200, memory: 2048, disk: 10240 }; // %, MiB, MiB
const COLORS = { primary: '#9a5cff', secondary: '#00a888' };

const PLAYER_POOL = ['nova_builds', 'kiwi', 'Maple', 'Sk1pper', 'luna_mc', 'Ozzy', 'redstone_rae', 'Theo'];

const STATUS_LABELS: Record<State, string> = {
  offline: 'Offline',
  starting: 'Starting',
  running: 'Running',
  stopping: 'Stopping',
};

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(items: readonly T[]) => items[Math.floor(Math.random() * items.length)];
const pad = (n: number) => String(n).padStart(2, '0');
const clock = (date: Date) => `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;

function formatBytes(mib: number) {
  return mib >= 1024 ? `${(mib / 1024).toFixed(2)} GiB` : `${mib.toFixed(0)} MiB`;
}

function formatRate(kib: number) {
  return kib >= 1024 ? `${(kib / 1024).toFixed(1)} MiB/s` : `${kib.toFixed(0)} KiB/s`;
}

function formatUptime(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return `${h}h ${pad(m)}m ${pad(s)}s`;
}

export function startPanelDemo(root: HTMLElement) {
  const log = root.querySelector<HTMLElement>('[data-console-log]')!;
  const form = root.querySelector<HTMLFormElement>('[data-console-form]')!;
  const input = root.querySelector<HTMLInputElement>('[data-console-input]')!;
  const status = root.querySelector<HTMLElement>('[data-server-status]')!;
  const statusLabel = root.querySelector<HTMLElement>('[data-status-label]')!;
  const uptimeEl = root.querySelector<HTMLElement>('[data-uptime]')!;
  const pingEl = root.querySelector<HTMLElement>('[data-ping]');
  const buttons = {
    start: root.querySelector<HTMLButtonElement>('[data-power="start"]')!,
    restart: root.querySelector<HTMLButtonElement>('[data-power="restart"]')!,
    stop: root.querySelector<HTMLButtonElement>('[data-power="stop"]')!,
  };
  const meter = (key: string) => {
    const el = root.querySelector<HTMLElement>(`[data-meter="${key}"]`)!;
    return {
      value: el.querySelector<HTMLElement>('[data-meter-value]')!,
      bar: el.querySelector<HTMLElement>('[data-meter-bar]')!,
    };
  };
  const meters = { cpu: meter('cpu'), memory: meter('memory'), disk: meter('disk') };
  const chartValue = (key: string) => root.querySelector<HTMLElement>(`[data-chart="${key}"] [data-chart-value]`);

  // ---------------------------------------------------------------- state --
  let state: State = 'running';
  let startedAt = Date.now() - (3 * 3600 + 12 * 60 + 8) * 1000;
  let players = ['nova_builds', 'kiwi', 'Maple'];
  let paused = false;
  let sequence = 0;
  let nextEventAt = Date.now() + 2500;
  let load = 0; // extra CPU from bursts of activity, decays every tick
  let pulling = 0; // ticks left of image download traffic
  const metrics = { cpu: 6, memory: 1236, disk: 2381, rx: 8, tx: 21 };

  // -------------------------------------------------------------- console --
  let pinned = true;
  log.addEventListener('scroll', () => {
    pinned = log.scrollHeight - log.scrollTop - log.clientHeight < 24;
  });

  function line(text: string, kind: LineKind = 'info', time = new Date(), animate = true) {
    const row = document.createElement('div');
    row.className = 'whitespace-pre-wrap break-words';
    if (animate) row.classList.add('console-line');

    const add = (content: string, className: string) => {
      const span = document.createElement('span');
      span.className = className;
      span.textContent = content;
      row.append(span);
    };

    switch (kind) {
      case 'daemon':
        add('photon@daemon~ ', 'font-semibold text-brand-300');
        add(text, 'text-fg');
        break;
      case 'input':
        add('> ', 'text-brand-400');
        add(text, 'text-brand-100');
        break;
      case 'raw':
        add(text, 'text-fg-muted');
        break;
      default: {
        const level = kind === 'warn' ? 'WARN' : 'INFO';
        add(`[${clock(time)} ${level}]: `, 'text-fg-subtle');
        add(text, kind === 'warn' ? 'text-warn' : kind === 'chat' ? 'text-fg' : 'text-fg-muted');
      }
    }

    log.append(row);
    while (log.childElementCount > MAX_LINES) log.firstElementChild?.remove();
    if (pinned) log.scrollTop = log.scrollHeight;
  }

  // Runs timed steps; starting another sequence cancels the current one.
  async function run(steps: Array<[delay: number, action: () => void]>) {
    const id = ++sequence;
    for (const [delay, action] of steps) {
      await new Promise((resolve) => window.setTimeout(resolve, delay));
      if (id !== sequence) return false;
      action();
    }
    return true;
  }

  // ---------------------------------------------------------------- power --
  function setState(next: State) {
    state = next;
    status.dataset.state = next;
    statusLabel.textContent = STATUS_LABELS[next];
    buttons.start.disabled = next !== 'offline';
    buttons.restart.disabled = next === 'offline' || next === 'stopping';
    buttons.stop.disabled = next === 'offline' || next === 'stopping';
    input.disabled = next !== 'running' && next !== 'starting';
    input.placeholder = input.disabled ? 'Server is offline' : 'Type a command, try “help”';
    if (next === 'running') startedAt = Date.now();
    renderUptime();
  }

  function bootSteps(): Array<[number, () => void]> {
    return [
      [0, () => setState('starting')],
      [350, () => line('Checking server disk space usage, this could take a few seconds...', 'daemon')],
      [500, () => line('Updating process configuration files...', 'daemon')],
      [450, () => line('Pulling Docker container image, this could take a few minutes to complete...', 'daemon')],
      [200, () => (pulling = 3)],
      [1500, () => line('Finished pulling Docker container image', 'daemon')],
      [500, () => line('openjdk version "21.0.5" 2024-10-15 LTS', 'raw')],
      [400, () => line('Starting minecraft server version 1.21.4')],
      [250, () => line('Loading properties')],
      [150, () => line('Default game type: SURVIVAL')],
      [200, () => line('Generating keypair')],
      [300, () => line('Starting Minecraft server on 0.0.0.0:25565')],
      [250, () => line('Using epoll channel type')],
      [450, () => line('Preparing level "world"')],
      [500, () => line('Preparing start region for dimension minecraft:overworld')],
      [550, () => line('Preparing spawn area: 0%')],
      [650, () => line('Preparing spawn area: 54%')],
      [600, () => line('Time elapsed: 2391 ms')],
      [350, () => line('Done (6.204s)! For help, type "help"')],
      [50, () => setState('running')],
    ];
  }

  function stopSteps(): Array<[number, () => void]> {
    return [
      [0, () => setState('stopping')],
      [300, () => line('Stopping the server')],
      [250, () => line('Stopping server')],
      [300, () => line('Saving players')],
      [300, () => line('Saving worlds')],
      [500, () => line("Saving chunks for level 'ServerLevel[world]'/minecraft:overworld")],
      [500, () => line("Saving chunks for level 'ServerLevel[world]'/minecraft:the_nether")],
      [400, () => line('ThreadedAnvilChunkStorage: All dimensions are saved')],
      [
        500,
        () => {
          players = [];
          setState('offline');
        },
      ],
    ];
  }

  async function start() {
    if (state !== 'offline') return;
    await run(bootSteps());
  }

  async function stop() {
    if (state === 'offline' || state === 'stopping') return;
    line('stop', 'input');
    await run(stopSteps());
  }

  async function restart() {
    if (state === 'offline' || state === 'stopping') return;
    line('restart', 'input');
    const stopped = await run(stopSteps());
    if (stopped) await run([[700, () => {}], ...bootSteps()]);
  }

  buttons.start.addEventListener('click', start);
  buttons.stop.addEventListener('click', stop);
  buttons.restart.addEventListener('click', restart);

  // ------------------------------------------------------------- commands --
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const raw = input.value.trim();
    input.value = '';
    if (!raw || input.disabled) return;
    const [command, ...args] = raw.replace(/^\//, '').split(/\s+/);
    const rest = args.join(' ');

    if (command === 'stop') return void stop();
    if (command === 'restart') return void restart();
    if (command === 'clear') return void log.replaceChildren();

    line(raw, 'input');
    pinned = true;

    if (state !== 'running') {
      line('The server is still starting, try again in a moment.', 'daemon');
      return;
    }

    switch (command) {
      case 'help':
        ['help', 'list', 'say <message>', 'time set <day|night>', 'weather <clear|rain>', 'save-all', 'restart', 'stop', 'clear'].forEach(
          (entry) => line(`/${entry}`),
        );
        break;
      case 'list':
        line(`There are ${players.length} of a max of 20 players online: ${players.join(', ')}`);
        break;
      case 'say':
        line(`[Server] ${rest || '...'}`, 'chat');
        break;
      case 'time': {
        const value = args[1] ?? args[0] ?? 'day';
        const ticks: Record<string, number> = { day: 1000, noon: 6000, night: 13000, midnight: 18000 };
        line(`Set the time to ${ticks[value] ?? (Number(value) || 1000)}`);
        break;
      }
      case 'weather':
        line(`Set the weather to ${args[0] === 'rain' || args[0] === 'thunder' ? args[0] : 'clear'}`);
        break;
      case 'save-all':
        load += 45;
        line('Saving the game (this may take a moment!)');
        window.setTimeout(() => line('Saved the game'), 700);
        break;
      default:
        line('Unknown or incomplete command, see below for error', 'warn');
        line(`${raw}<--[HERE]`, 'warn');
    }
  });

  // --------------------------------------------------------------- events --
  function randomEvent() {
    const roll = Math.random();
    if (roll < 0.22 && players.length < 7) {
      const name = pick(PLAYER_POOL.filter((p) => !players.includes(p)));
      players = [...players, name];
      line(`${name} joined the game`);
      load += 8;
    } else if (roll < 0.36 && players.length > 1) {
      const name = pick(players);
      players = players.filter((p) => p !== name);
      line(`${name} left the game`);
    } else if (roll < 0.72 && players.length) {
      const messages = [
        'anyone up for the nether?',
        'gg',
        'who took my diamonds lol',
        'brb',
        'the farm is finally done',
        'server feels smooth today',
        'meet at spawn in 5',
      ];
      line(`<${pick(players)}> ${pick(messages)}`, 'chat');
    } else if (roll < 0.86 && players.length) {
      const goals = ['[Monster Hunter]', '[Hot Stuff]', '[Diamonds!]', '[We Need to Go Deeper]', '[Sniper Duel]'];
      line(`${pick(players)} has made the advancement ${pick(goals)}`);
    } else {
      line('Saving the game (this may take a moment!)');
      window.setTimeout(() => line('Saved the game'), 600);
      load += 40;
      metrics.disk += rand(0.5, 2.5);
    }
  }

  // -------------------------------------------------------------- metrics --
  const cpuChart = new LiveChart(root.querySelector('[data-chart="cpu"]')!, {
    series: [{ label: 'CPU', color: COLORS.primary }],
    points: POINTS,
    intervalMs: INTERVAL_MS,
    max: LIMITS.cpu,
    format: (v) => `${v.toFixed(1)}%`,
    tickFormat: (v) => `${Math.round(v)}%`,
    reference: { value: LIMITS.cpu, label: 'Limit 200%' },
    initial: [history(() => rand(3, 9) + (Math.random() < 0.1 ? rand(15, 35) : 0))],
  });
  const memoryChart = new LiveChart(root.querySelector('[data-chart="memory"]')!, {
    series: [{ label: 'Memory', color: COLORS.primary }],
    points: POINTS,
    intervalMs: INTERVAL_MS,
    max: LIMITS.memory,
    format: formatBytes,
    tickFormat: (v) => (v === 0 ? '0' : `${(v / 1024).toFixed(v % 1024 ? 1 : 0)} GiB`),
    reference: { value: LIMITS.memory, label: 'Limit 2 GiB' },
    initial: [walk(1210, 1290)],
  });
  const networkChart = new LiveChart(root.querySelector('[data-chart="network"]')!, {
    series: [
      { label: 'Inbound', color: COLORS.primary },
      { label: 'Outbound', color: COLORS.secondary },
    ],
    points: POINTS,
    intervalMs: INTERVAL_MS,
    minMax: 50,
    format: formatRate,
    tickFormat: (v) => (v === 0 ? '0' : formatRate(v).replace('/s', '')),
    initial: [history(() => rand(4, 14)), history(() => rand(12, 34))],
  });

  function history(sample: () => number) {
    return Array.from({ length: POINTS + 1 }, sample);
  }

  function walk(min: number, max: number) {
    let value = (min + max) / 2;
    return Array.from({ length: POINTS + 1 }, () => (value = Math.min(max, Math.max(min, value + rand(-14, 14)))));
  }

  function approach(current: number, target: number, rate: number) {
    return current + (target - current) * rate;
  }

  function tick() {
    load *= 0.55;
    if (state === 'running') {
      metrics.cpu = approach(metrics.cpu, rand(3, 8) + players.length * 0.8 + load, 0.7);
      metrics.memory = Math.min(1480, Math.max(1100, metrics.memory + rand(-16, 18) + load * 0.3));
      metrics.rx = approach(metrics.rx, players.length * rand(1.5, 3.5) + rand(0, 4), 0.6);
      metrics.tx = approach(metrics.tx, players.length * rand(4, 9) + rand(0, 6), 0.6);
    } else if (state === 'starting') {
      metrics.cpu = approach(metrics.cpu, pulling ? rand(10, 25) : rand(120, 175), 0.6);
      metrics.memory = approach(metrics.memory, pulling ? 40 : 1180, 0.35);
      metrics.rx = pulling ? rand(600, 1400) : approach(metrics.rx, rand(1, 4), 0.6);
      metrics.tx = approach(metrics.tx, rand(1, 5), 0.6);
    } else if (state === 'stopping') {
      metrics.cpu = approach(metrics.cpu, rand(30, 60), 0.6);
      metrics.memory = approach(metrics.memory, 900, 0.3);
      metrics.rx = approach(metrics.rx, 0, 0.7);
      metrics.tx = approach(metrics.tx, 0, 0.7);
    } else {
      metrics.cpu = approach(metrics.cpu, 0, 0.8);
      metrics.memory = approach(metrics.memory, 0, 0.8);
      metrics.rx = approach(metrics.rx, 0, 0.8);
      metrics.tx = approach(metrics.tx, 0, 0.8);
    }
    if (pulling > 0) pulling -= 1;

    cpuChart.push([metrics.cpu]);
    memoryChart.push([metrics.memory]);
    networkChart.push([metrics.rx, metrics.tx]);
    renderMeters();
    renderUptime();
    if (pingEl) pingEl.textContent = String(Math.round(rand(18, 31)));

    if (state === 'running' && Date.now() >= nextEventAt) {
      randomEvent();
      nextEventAt = Date.now() + rand(2600, 6500);
    }
  }

  function setMeter(m: { value: HTMLElement; bar: HTMLElement }, text: string, ratio: number) {
    m.value.textContent = text;
    m.bar.style.width = `${Math.min(100, ratio * 100).toFixed(1)}%`;
    m.bar.style.backgroundColor = ratio > 0.95 ? 'var(--color-bad)' : ratio > 0.8 ? 'var(--color-warn)' : '';
  }

  function renderMeters() {
    setMeter(meters.cpu, `${metrics.cpu.toFixed(1)}%`, metrics.cpu / LIMITS.cpu);
    setMeter(meters.memory, formatBytes(metrics.memory), metrics.memory / LIMITS.memory);
    setMeter(meters.disk, formatBytes(metrics.disk), metrics.disk / LIMITS.disk);
    const cpuValue = chartValue('cpu');
    const memoryValue = chartValue('memory');
    if (cpuValue) cpuValue.textContent = `${metrics.cpu.toFixed(1)}%`;
    if (memoryValue) memoryValue.textContent = formatBytes(metrics.memory);
  }

  function renderUptime() {
    uptimeEl.textContent = state === 'running' ? formatUptime((Date.now() - startedAt) / 1000) : STATUS_LABELS[state];
  }

  // ------------------------------------------------------------------ boot --
  // The server has been up for a while: replay the end of its boot log.
  const bootTime = new Date(startedAt);
  const seconds = (n: number) => new Date(bootTime.getTime() + n * 1000);
  line('Checking server disk space usage, this could take a few seconds...', 'daemon', bootTime, false);
  line('Updating process configuration files...', 'daemon', bootTime, false);
  line('Pulling Docker container image, this could take a few minutes to complete...', 'daemon', bootTime, false);
  line('Finished pulling Docker container image', 'daemon', bootTime, false);
  line('Starting minecraft server version 1.21.4', 'info', seconds(2), false);
  line('Starting Minecraft server on 0.0.0.0:25565', 'info', seconds(2), false);
  line('Preparing level "world"', 'info', seconds(3), false);
  line('Done (6.204s)! For help, type "help"', 'info', seconds(8), false);
  line('nova_builds joined the game', 'info', seconds(412), false);
  line('kiwi joined the game', 'info', seconds(1630), false);
  line('<kiwi> morning!', 'chat', seconds(1641), false);
  line('Maple joined the game', 'info', seconds(9870), false);

  setState('running');
  startedAt = bootTime.getTime();
  renderMeters();
  renderUptime();

  // Pause everything while the mockup is off screen or the tab is hidden.
  let timer = 0;
  const update = () => {
    const shouldRun = !paused && !document.hidden;
    if (shouldRun && !timer) timer = window.setInterval(tick, INTERVAL_MS);
    if (!shouldRun && timer) {
      window.clearInterval(timer);
      timer = 0;
    }
  };
  new IntersectionObserver(([entry]) => {
    paused = !entry.isIntersecting;
    update();
  }).observe(root);
  document.addEventListener('visibilitychange', update);
}
