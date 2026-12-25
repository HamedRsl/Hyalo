<p align="center">
  <img src="https://raw.githubusercontent.com/HamedRsl/Hyalo/d295a65d663fd2ec5194957d23c342523781644b/.github/assets/hyalo-teaser.gif" alt="Hyalo components in use: status island, glass dialog, bottom sheet, notifications and a switch between light and dark" width="840" />
</p>

# @hyalo/angular

[![npm version](https://img.shields.io/npm/v/@hyalo/angular)](https://www.npmjs.com/package/@hyalo/angular)
![Angular 22.2 or later](https://img.shields.io/badge/Angular-22.2%2B-dd0031)
[![MIT license](https://img.shields.io/badge/license-MIT-4f5dff)](https://github.com/HamedRsl/Hyalo/blob/develop/LICENSE)

Hyalo is a liquid glass UI kit for Angular, built on Angular Aria and the CDK. It includes over 100 standalone components, from form controls and dialogs to data grids and mobile navigation, with keyboard navigation, RTL layouts, and light and dark themes. It supports signals, zoneless apps, and server-side rendering.

## Install

Requires Angular 22.2 or later.

```sh
ng add @hyalo/angular
```

The schematic adds Hyalo’s stylesheet before your app styles in `angular.json`. In a workspace with several apps, select one with `--project my-app`.

For manual setup, run `npm install @hyalo/angular` and add `node_modules/@hyalo/angular/styles/hyalo.css` before your app stylesheet.

## Use

Import components from their public entry points:

```ts
import { HyButton } from '@hyalo/angular/button';
import { HY_CARD } from '@hyalo/angular/card';
```

Use `provideHyalo()` from `@hyalo/angular/core` to set app-wide defaults for material, size, and locale. Components ship English and Persian text; add another language with `localeMessages()` in its `messages` option.

Angular Router is an optional peer for core-only consumers. Install the matching Angular Router version when importing `breadcrumb`, `navigation-menu`, `sidebar`, or `tabs`, even for local navigation; standard controls do not require it.

See the [component list](https://github.com/HamedRsl/Hyalo#components), [optional dependencies](https://github.com/HamedRsl/Hyalo#optional-dependencies), and [theming guide](https://github.com/HamedRsl/Hyalo#theming) in the repository README. See the [changelog](https://github.com/HamedRsl/Hyalo/blob/develop/projects/hyalo/CHANGELOG.md) for release notes.
