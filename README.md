<p align="center">
  <img src=".github/assets/hyalo-logo.jpg" alt="Hyalo" width="280" />
</p>

<h1 align="center">Hyalo</h1>

<p align="center">
  <strong>Real liquid glass for Angular.</strong><br />
  Over 100 components that look like glass, feel native and stay fast on any device.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@hyalo/angular"><img src="https://img.shields.io/npm/v/@hyalo/angular?color=4f5dff&label=npm" alt="npm version" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-4f5dff" alt="MIT license" /></a>
  <img src="https://img.shields.io/badge/Angular-22.2%2B-dd0031" alt="Angular 22.2 or later" />
</p>

<p align="center">
  <img src=".github/assets/hyalo-teaser.gif" alt="Hyalo components in use: status island, glass dialog, bottom sheet, notifications and a switch between light and dark" width="840" />
</p>

Hyalo brings the liquid glass look to Angular without the usual cost. Surfaces blur and bend what sits behind them and light catches their edges, yet every component still works with a keyboard, a screen reader and a right-to-left language. On a slow device the glass quietly turns solid, so your app stays smooth.

- **Glass that feels real.** Choose a material for each surface, from clear to solid, or use the refraction surface that bends content on the GPU.
- **Everything you need.** Forms, dialogs, sheets, data grids, charts, mobile patterns and ready building blocks such as pricing, sign-in and checkout.
- **Modern Angular.** Signals, zoneless, server rendering and Signal Forms. Every component is standalone, so a lazy route only loads what it uses.
- **Built for everyone.** WCAG 2.2 AA, full RTL, Persian labels, Jalali dates, and light and dark themes.

## Quick start

```sh
ng add @hyalo/angular
```

This adds the Hyalo stylesheet to your app. Then import the components you need:

```ts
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

Set app-wide defaults with `provideHyalo({ material: 'frosted', size: 'md', locale: 'en' })` in `app.config.ts`.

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

Heavy engines are optional, so install one only when you use it: `chart.js` for charts, `jalaali-js` for Jalali dates, FullCalendar for the scheduler, TipTap for rich text, `highlight.js` for code blocks and `gsap` for pointer effects. They load lazily and never enter your initial bundle.

## Theming

Every colour, radius, space and duration is a `--hy-` CSS variable:

```css
:root {
  --hy-primary: #0b7a75;
}
```

Dark mode follows the system, or set `data-hy-theme="dark"` on `<html>`. Six ready palettes switch at runtime with `HyPalette`. For right-to-left pages, `dir="rtl"` is all you need.

## Contributing

```sh
npm install
npm start   # docs site with live examples at http://localhost:4200
npm test
```

Read [CONTRIBUTING.md](CONTRIBUTING.md) before you open a pull request. Changes for each version are in the [changelog](projects/hyalo/CHANGELOG.md).

## License

[MIT](LICENSE)
