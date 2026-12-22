# Photon Website

Source of [photonpanel.dev](https://photonpanel.dev), the website of **Photon Panel**: a free, open-source and modular
control panel for game servers, virtual machines and websites.

It is a static site built with [Astro](https://astro.build) and [Tailwind CSS](https://tailwindcss.com). There is no UI
framework: the interactive parts (panel preview, module manager, benchmark chart, terminal) are small TypeScript
scripts bundled by Astro.

## Requirements

- Node.js 22.23.4 or newer (required by Astro 7.5)
- npm

## Commands

```bash
npm install        # install dependencies
npm run dev        # development server on http://localhost:4321
npm run build      # type-check, then build the static site into dist/
npm run preview    # serve the content of dist/
```

`dist/` can be served by any static web server (nginx, Caddy, a CDN…).

## Structure

```
public/                 favicon, social preview image (og.png), robots.txt
src/
  config/site.ts        URLs, GitHub links, install command, navigation
  data/
    benchmarks.ts       benchmark results of Photon Daemon
    modules.ts          modules shown in the module manager
  layouts/Base.astro    <head>, header, footer
  components/
    sections/           one component per section of the home page
    mockup/             replica of the panel dashboard used in the hero
    ui/                 logo, buttons, copy-to-clipboard command, backgrounds
  scripts/
    panel-demo.ts       simulated server behind the panel preview
    live-chart.ts       streaming line chart used by the preview
    reveal.ts           reveal-on-scroll
    spotlight.ts        light that follows the pointer on cards
  styles/global.css     design tokens (colors, fonts) and shared styles
```

## Updating the content

- **Links and install command**: `src/config/site.ts`.
- **Benchmarks**: `src/data/benchmarks.ts` is a copy of the comparison table of the
  [Photon Daemon README](https://github.com/PhotonProjects/Photon-Daemon#comparison-with-other-daemons). Update both
  together.
- **Modules and roadmap**: `src/data/modules.ts` and `src/components/sections/Roadmap.astro`.
- **Colors**: the brand purple (`#7a1efb`) comes from the logo, the surfaces from the panel. They are defined once in
  the `@theme` block of `src/styles/global.css`.

The daemon messages shown in the panel preview and the terminal output of the install section come from the Photon
Daemon source code (`src/server/power.rs`, `src/banner.rs`, `src/cli/`). If they change there, update them here.

All data in the panel preview is simulated in the browser; the preview says so on screen.

## License

[AGPL-3.0](LICENSE)
