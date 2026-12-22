# Photon Website

Source of [photonpanel.dev](https://photonpanel.dev), the website of **Photon Panel**: a free, open-source and modular
control panel for game servers, virtual machines and websites.

It is a static site built with [Astro](https://astro.build) and [Tailwind CSS](https://tailwindcss.com). There is no UI
framework: the interactive parts (benchmark chart, terminal replay, headline rotation, copy buttons, mobile menu) are
small TypeScript scripts bundled by Astro. Scroll effects use CSS scroll-driven animations where the browser supports
them, and every animation is turned off when the system asks for reduced motion.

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
  screenshots/          screenshots of the panel shown on the page
src/
  config/site.ts        URLs, GitHub links, install command, navigation
  data/
    benchmarks.ts       benchmark results of Photon Daemon
    modules.ts          modules shown in the modules section
  layouts/Base.astro    <head>, header, footer
  components/
    sections/           one component per section of the home page
    ui/                 logo, section heading, copy-to-clipboard command
  scripts/
    reveal.ts           fade-in on scroll
    count-up.ts         figures that count up when they appear
  styles/global.css     design tokens (colors, fonts) and shared styles
```

## Updating the content

- **Links and install command**: `src/config/site.ts`.
- **Benchmarks**: `src/data/benchmarks.ts` is a copy of the comparison table of the
  [Photon Daemon README](https://github.com/PhotonProjects/Photon-Daemon#comparison-with-other-daemons). Update both
  together.
- **Modules and roadmap**: `src/data/modules.ts` and `src/components/sections/Roadmap.astro`.
- **Panel screenshot**: replace `public/screenshots/panel-dashboard.png` and update its `width` and `height` in
  `src/components/sections/Hero.astro`.
- **Colors**: the brand purple (`#7a1efb`) comes from the logo, the surfaces from the panel. They are defined once in
  the `@theme` block of `src/styles/global.css`. Every text colour meets WCAG AA on the surfaces it is used on (4.5:1,
  or 3:1 for large text), and icons, selected states and the logo meet 3:1. The logo purple only reaches 3:1 on the
  page background (`#0d0c0d`), so keep it off lighter surfaces.

The terminal output of the install section comes from the Photon Daemon source code (`src/banner.rs`, `src/cli/`). If
it changes there, update it here.

## License

[AGPL-3.0](LICENSE)
