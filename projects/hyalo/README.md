<p align="center">
  <img src="https://raw.githubusercontent.com/HamedRsl/Hyalo/main/.github/assets/hyalo-logo.jpg" alt="Hyalo" width="240" />
</p>

# @hyalo/angular

Real liquid glass components for Angular. Over 100 standalone components, built on Angular Aria and the CDK: signals, zoneless, server rendering, accessibility and RTL, built in.

## Install

Requires Angular 22.2 or later.

```sh
ng add @hyalo/angular
```

The schematic adds Hyalo's stylesheet before your own styles in `angular.json`. In a workspace with several apps, pick one with `--project my-app`.

To set it up by hand, run `npm install @hyalo/angular` and add `node_modules/@hyalo/angular/styles/hyalo.css` before your own styles.

## Use

Every component has its own entry point, so a lazy route only loads what it uses:

```ts
import { HyButton } from '@hyalo/angular/button';
import { HY_CARD } from '@hyalo/angular/card';
```

`@hyalo/angular` holds the shared foundations, such as `provideHyalo()`, `HyFidelity` and `HyMotion`.

Heavy engines are optional peers. Install one only when you import the entry point that needs it: `chart.js` for `chart`, `jalaali-js` for the Jalali calendar in `dates`, FullCalendar and `luxon` for `scheduler`, TipTap for `rich-text`, `highlight.js` for `code-block`, and `gsap` for GSAP-driven pointer effects.

The component list, configuration, theming, RTL, motion and accessibility notes are in the [repository README](https://github.com/HamedRsl/Hyalo#readme). Changes for each version are in the [changelog](./CHANGELOG.md).

MIT licensed.
