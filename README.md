<p align="center">
  <img src=".github/assets/hyalo-teaser.gif" alt="Hyalo components in use: status island, glass dialog, bottom sheet, notifications and a switch between light and dark" width="840" />
</p>

<h1 align="center">Hyalo</h1>

<p align="center">
  <strong>Liquid glass UI for Angular.</strong><br />
  Over 100 standalone components for building accessible web apps.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@hyalo/angular"><img src="https://img.shields.io/npm/v/@hyalo/angular?color=4f5dff&label=npm" alt="npm version" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-4f5dff" alt="MIT license" /></a>
  <img src="https://img.shields.io/badge/Angular-22.2%2B-dd0031" alt="Angular 22.2 or later" />
  <a href="https://www.npmjs.com/package/@hyalo/angular"><img src="https://img.shields.io/npm/dm/@hyalo/angular" alt="Monthly npm downloads" /></a>
  <a href="https://github.com/HamedRsl/Hyalo/actions/workflows/ci.yml?query=branch%3Adevelop"><img src="https://github.com/HamedRsl/Hyalo/actions/workflows/ci.yml/badge.svg?branch=develop" alt="CI on develop" /></a>
</p>

Hyalo is an Angular UI kit built on Angular Aria and the CDK. It covers form controls, overlays, navigation, data grids and charts, plus app layouts and mobile patterns.

- Choose a glass material per surface. Hyalo can fall back to solid surfaces when device capabilities or user preferences call for it. For GPU refraction, pass a scene image URL to `HyRefraction` through its `src` input.
- Import standalone components through dedicated entry points. Hyalo supports signals, Signal Forms, zoneless apps, and server-side rendering.
- Build with keyboard navigation, screen-reader support, light and dark themes, and RTL layouts. Date controls support both Gregorian and Jalali calendars.

## Quick start

```sh
ng add @hyalo/angular
```

Hyalo requires Angular 22.2 or later. The schematic adds Hyalo’s stylesheet to `angular.json`. In a workspace with several apps, select one with `--project my-app`.

For manual setup, run `npm install @hyalo/angular` and add `node_modules/@hyalo/angular/styles/hyalo.css` before your app stylesheet.

Import the components you need:

```ts
import { Component } from '@angular/core';
import { HyButton } from '@hyalo/angular/button';
import { HY_CARD } from '@hyalo/angular/card';

@Component({
  imports: [HY_CARD, HyButton],
  template: `
    <hy-card material="frosted">
      <h3 hyCardHeader>Calibre 7</h3>
      <p>Hand-wound, 42 mm.</p>
      <div hyCardFooter><button hyButton>Reserve</button></div>
    </hy-card>
  `,
})
export class Product {}
```

Import `provideHyalo` from `@hyalo/angular/core` and add `provideHyalo({ material: 'frosted', size: 'md', locale: 'en' })` to the providers in `app.config.ts` to set app-wide defaults.

Components ship English and Persian text. For another language, pass entries made with `localeMessages()` to `provideHyalo({ messages })`; any key you leave out stays English.

## Components

Import each one from `@hyalo/angular/<name>`.

| Group                  | Entry points                                                                                                                                                                                                                                       |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Glass and motion**   | `refraction` `mesh` `border-beam` `progressive-blur` `split-text` `number-ticker` `marquee` `image-compare` `hotspot` `card-stack` `interaction`                                                                                                   |
| **Forms**              | `button` `button-group` `segmented` `field` `number-input` `password` `otp` `masked-input` `phone-input` `search-field` `select` `combobox` `multi-select` `choice` `slider` `range-slider` `rating` `selectable-card` `file-upload` `inline-edit` |
| **Dates**              | `dates` `time-picker` `date-time-picker` `scheduler`                                                                                                                                                                                               |
| **Overlays**           | `dialog` `bottom-sheet` `action-sheet` `popover` `hover-card` `menu` `context-menu` `command` `toast` `notification-center`                                                                                                                        |
| **Navigation**         | `navbar` `sidebar` `tabs` `tab-bar` `dock` `status-island` `breadcrumb` `navigation-menu` `pagination` `stepper` `chapter-nav` `scroll-to-top` `link`                                                                                              |
| **Data**               | `table` `data-grid` `tree` `tree-table` `virtual-list` `virtual-scroller` `kanban` `filter` `chart` `sparkline` `stat` `meter` `gauge` `timeline` `list` `description-list`                                                                        |
| **Content and layout** | `card` `accordion` `bento` `splitter` `dashboard-layout` `carousel` `lightbox` `rich-text` `chat` `code-block` `avatar` `badge` `alert` `progress` `skeleton` `empty-state` `state` `kbd` `copy` `scroll-area` `aspect-ratio` `divider`            |
| **Mobile**             | `fab` `keypad` `slide-confirm` `swipe-actions` `swipe-deck` `pull-refresh`                                                                                                                                                                         |
| **Building blocks**    | `blocks`: hero, pricing, features, testimonials, product, dashboard, sign-in, booking, settings, wallet, transfer and order tracker                                                                                                                |

The `@hyalo/angular/password` entry point is deprecated. Use `hyInput` with `hyPassword` and a field action instead.

## Optional dependencies

Install the optional peers for the features you use. Hyalo loads the chart, scheduler, rich-text and syntax-highlighting engines on demand.

| Feature                        | Packages                                                                                                                                                    |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Charts                         | `chart.js`                                                                                                                                                  |
| [Scheduler](docs/scheduler.md) | `@fullcalendar/core`, `@fullcalendar/daygrid`, `@fullcalendar/timegrid`, `@fullcalendar/list`, `@fullcalendar/interaction`, `@fullcalendar/luxon3`, `luxon` |
| Rich text                      | `@tiptap/core`, `@tiptap/pm`, `@tiptap/starter-kit`, `@tiptap/extension-image`, `@tiptap/extension-placeholder`, `@tiptap/extension-character-count`        |
| Code highlighting              | `highlight.js`                                                                                                                                              |
| Jalali date adapter            | `jalaali-js`                                                                                                                                                |
| Router-aware navigation        | `@angular/router`                                                                                                                                           |
| GSAP pointer effects           | `gsap`                                                                                                                                                      |

The `breadcrumb`, `navigation-menu`, `sidebar`, and `tabs` entry points use Angular Router. Install the optional `@angular/router` peer at the same Angular version used by your app when consuming any of those entry points, even when a particular instance uses local navigation. Standard controls such as buttons, icons, and Gregorian dates do not require Router. For local-only tabs, import `HY_PLAIN_TABS` instead of `HY_TABS` to omit Router code from the emitted bundle. Do not mix the two imports in a template; they share the `hy-tabs` selector. The compatibility entry point still needs the peer for module resolution.

The Gregorian `@hyalo/angular/dates` and `@hyalo/angular/dates-gregorian` entry points do not require `jalaali-js`. If you previously imported `HyJalaliDateAdapter` from `@hyalo/angular/dates`, install the optional peer and move that import to `@hyalo/angular/dates-jalali`. For GSAP-driven pointer effects, pass a dynamic import to `provideHyalo({ gsap: () => import('gsap').then((m) => m.gsap) })`.

## Theming

Use `--hy-` CSS variables to customize colors, corner radii, spacing and motion. For example, set the primary color in your global stylesheet:

```css
:root {
  --hy-primary: #0b7a75;
}
```

Dark mode follows the system, or set `data-hy-theme="dark"` on `<html>`. For right-to-left pages, set `dir="rtl"`.

To use a bundled palette with `HyPalette`, add its CSS to your app’s build `styles` array in `angular.json`.

```json
{
  "input": "node_modules/@hyalo/angular/styles/palettes/ocean.css",
  "bundleName": "palette-ocean",
  "inject": false
}
```

Import `HyPalette` from `@hyalo/angular/theme`, inject it, and call `palette.use('ocean')` to load and apply the stylesheet. Use the same pattern for `aurora`, `ember`, `orchid`, `rose`, and `graphite`.

## Contributing

```sh
npm install
npm start   # docs site with live examples at http://localhost:4200
npm test
```

Read [CONTRIBUTING.md](CONTRIBUTING.md) before you open a pull request. Changes for each version are in the [changelog](projects/hyalo/CHANGELOG.md).

## License

[MIT](LICENSE)
