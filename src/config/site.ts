/**
 * Central place for every URL, command and label that is likely to change.
 * Update the values here rather than in the components.
 */
export const site = {
  name: 'Photon Panel',
  shortName: 'Photon',
  url: 'https://photonpanel.dev',
  description:
    'Photon Panel is a free, open-source and modular control panel for game servers, virtual machines and websites. Enable only the modules you need, keep the rest off your machine.',
  logo: {
    panel: 'https://cdn.photonpanel.dev/logos/panel.png',
    daemon: 'https://cdn.photonpanel.dev/logos/daemon.png',
  },
  license: 'AGPL-3.0',
  github: {
    org: 'https://github.com/PhotonProjects',
    daemon: 'https://github.com/PhotonProjects/Photon-Daemon',
    website: 'https://github.com/PhotonProjects/PhotonPanel-Website',
  },
  /** One-line installer served from photonpanel.dev. */
  install: {
    command: 'curl -fsSL https://photonpanel.dev/install.sh | sudo bash',
    scriptUrl: 'https://photonpanel.dev/install.sh',
  },
} as const;

export const nav = [
  { label: 'Modules', href: '/#modules' },
  { label: 'Daemon', href: '/#daemon' },
  { label: 'Performance', href: '/#performance' },
  { label: 'Security', href: '/#security' },
  { label: 'Roadmap', href: '/#roadmap' },
  { label: 'FAQ', href: '/#faq' },
] as const;
