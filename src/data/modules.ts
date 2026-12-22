export type ModuleStatus = 'In development' | 'Planned';

export interface PanelModule {
  id: 'game-servers' | 'vps' | 'web-hosting';
  name: string;
  description: string;
  status: ModuleStatus;
  /** Comparable tools, to tell visitors what the module replaces. */
  like: string;
  /** What the module covers. Only listed for modules that are being built. */
  features?: string[];
}

export const modules: PanelModule[] = [
  {
    id: 'game-servers',
    name: 'Game servers',
    description:
      'Each server runs in its own Docker container, started and watched by Photon Daemon on your nodes. Everything you need to run a community, from the console to the backups.',
    status: 'In development',
    like: 'Pterodactyl, Pelican',
    features: [
      'Live console with history',
      'File manager and SFTP',
      'Databases',
      'Backups to disk or S3',
      'Schedules',
      'Startup settings',
      'Network allocations',
      'Users and permissions',
      'Activity logs',
      'Transfers between nodes',
    ],
  },
  {
    id: 'vps',
    name: 'Virtual machines',
    description: 'Create and manage virtual private servers: provisioning, console access, resources and IP addresses.',
    status: 'Planned',
    like: 'Virtualizor, FeatherPanel',
  },
  {
    id: 'web-hosting',
    name: 'Web hosting',
    description: 'Websites, domains, databases and TLS certificates, managed from the same panel as everything else.',
    status: 'Planned',
    like: 'cPanel',
  },
];
