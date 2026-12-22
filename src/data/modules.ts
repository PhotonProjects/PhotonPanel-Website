export type ModuleStatus = 'In development' | 'Planned';

export interface PanelModule {
  id: string;
  name: string;
  short: string;
  description: string;
  status: ModuleStatus;
  /** Comparable tools, to tell visitors what the module replaces. */
  like: string;
  enabled: boolean;
}

export const modules: PanelModule[] = [
  {
    id: 'game-servers',
    name: 'Game servers',
    short: 'Game servers',
    description:
      'Docker containers run by Photon Daemon. Console, files, SFTP, backups, schedules and transfers between nodes.',
    status: 'In development',
    like: 'Pterodactyl, Pelican',
    enabled: true,
  },
  {
    id: 'vps',
    name: 'Virtual machines',
    short: 'VPS',
    description: 'Create and manage virtual private servers: provisioning, console access, resources and IP addresses.',
    status: 'Planned',
    like: 'Virtualizor, FeatherPanel',
    enabled: false,
  },
  {
    id: 'web-hosting',
    name: 'Web hosting',
    short: 'Web hosting',
    description: 'Websites, domains, databases and TLS certificates, managed from the same panel as everything else.',
    status: 'Planned',
    like: 'cPanel',
    enabled: false,
  },
];
