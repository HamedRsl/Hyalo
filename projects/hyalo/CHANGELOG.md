# Changelog

All notable changes to `@hyalo/angular` are listed here. The format follows [Keep a Changelog](https://keepachangelog.com), and versions follow [Semantic Versioning](https://semver.org). Until 1.0, a minor version can include breaking changes.

## Unreleased

### Added

- Time Picker: set `overnight` to let a `min` later than `max` span midnight, such as 21:00 to 06:00. Without it, a reversed range still accepts no time.
- Carousel: autoplay shows a start/stop button over the slides. Autoplay waits while the carousel is off-screen or in a background tab, then carries on. With reduced motion it does not start.
- `injectHyVisibility(initial)` takes the value to use on the server and before the first measurement.
- `hyMotion` directive with `provideHyaloMotion()`, for the optional `@hyalo/motion` package. It warns in development when the provider is missing, and keeps a `play()` that is called before the first render.
- Tabs: `HY_PLAIN_TABS` for tabs that do not navigate. It leaves Angular Router out of the bundle. `HY_TABS` is unchanged.

### Changed

- Time Picker: the default `max` is `23:59:59`, so the last minute of the day accepts seconds.
- Number Input: clearing the field always sets `null`. A custom `parser` is no longer called for blank text.
- Pagination: `siblingCount` is rounded down and capped at 100. `Infinity` means the cap.
- Tooltip: keyboard focus keeps the tooltip open when the pointer leaves. After a mouse click it still closes, and it always closes when focus moves elsewhere.
- `@angular/router` is now listed as an optional peer dependency. Breadcrumb, Navigation Menu, Sidebar and Tabs already imported it.
- Persian and Arabic text loads a 47 kB font file instead of 111 kB.

### Migration

Most apps need no code changes when moving from 0.9.0. Check these if you use them:

- **Time Picker:** without a `max`, times from 23:59:01 to 23:59:59 are now accepted. Set `max="23:59"` to keep the old limit.
- **Time Picker:** for a range that crosses midnight, add `overnight`. Example: `<hy-time-picker min="21:00" max="06:00" overnight />`.
- **Number Input:** if your `parser` turned blank text into a number such as `0`, that no longer happens. Handle `null` in your form instead.
- **Pagination:** a `siblingCount` above 100 now shows 100 links on each side.
- **Tooltip:** tests that expect a keyboard-focused tooltip to close when the pointer leaves need to move focus first.
- **Carousel:** autoplay now adds a button over the slides. Check that it does not cover your own controls, and update screenshots or tests that count buttons.
- **Tabs, Breadcrumb, Navigation Menu, Sidebar:** install the `@angular/router` version that matches your Angular version. For tabs without navigation, `HY_PLAIN_TABS` is lighter. Use it in place of `HY_TABS`, not together with it in one component.
- **Fonts:** if you preload `vazirmatn.woff2`, preload `hyalo-arabic.woff2` instead. The CSS family name is still `Vazirmatn`, and the full font file still ships.
- **`hyMotion`:** this is optional and needs the separate `@hyalo/motion` package. Existing motion APIs are unchanged.

Names that were already deprecated still work: `hy-password` (use `hyInput` with `hyPassword`) and `HyVirtualItemContext` (use `HyVirtualScrollerItemContext`).

## 0.9.0

### Added

- Register typed application locale packs through `provideHyalo({ messages })` with language fallback, scoped overrides, dynamic locale changes, and English/Persian compatibility.
- Test Select through the optional CDK harness entry point, including native and enhanced controls and nullable values.
- Generate validated, versioned CSS tokens and portable theme JSON with `ng generate @hyalo/angular:theme`, including optional workspace wiring, overwrite protection and contrast guidance.
- Opt in to independent Solid surfaces and Compact density for data-heavy screens, without changing defaults.
- Opt in to Bottom Sheet drag-to-scroll handoff. The default remains modal and unchanged.
- Preview a responsive workspace composed of existing primitives, scoped desktop commands, and an upload progress-to-result Status Island in the documentation.

### Fixed

- Preserve native Select submitted values, typed keys, focus, required reset behavior and classic form validation while reducing enhanced native option rendering.
- Keep keyboard-aware mobile overlays and navigation within the visible viewport, including when a focused editor pans the viewport.
- Report correct horizontal Virtual Scroller item layout and retain the deprecated item-context alias.
- Preserve explicit complete-result exports when a lazy Data Grid has no server total; reject incomplete or stale full exports.
- Sort Date-valued Table cells by timestamp with safe locale fallback; validate date-range endpoints and inclusive length without rejecting a disabled interior day alone.
- Reduce repeated grid, tree, virtual table, Select, calendar, rich-text, chart, icon and refraction work without adding mandatory dependencies.
- Keep motion settings synchronized between injectors, retry optional motion engines, and retain authored transforms during FLIP.
- Preserve one rounded keyboard focus indicator in native fields and Select, keep glass panels readable at every fidelity, and preserve the accessible name of busy buttons.
- Animate Select and Popover from their resolved anchor after placement flips, preserving keyboard focus and immediate dismissal under reduced motion.
- Improve CI/release checks, verify packed API compatibility and validate the exact archive published to npm.

### Migration

- Use `HyVirtualScrollerItemContext` for the fixed-size virtual scroller in new code; the old name is retained.
- Gauge/Meter `emptyLabel`, Meter `qualityLabels`, Segmented Progress `stateLabels`, and Rating `locale` are optional overrides. Their input signals return `undefined` when unbound; rendered values resolve from the effective locale and app messages. Existing string/object bindings remain valid, including explicit English/empty overrides. Rating follows the app locale by default.
- The Gregorian entry points and the 0.8.0 nullable Select reset contract are unchanged.
- Preview examples remain app-owned and do not require a native runtime. Actual physical-device, WebView and accessibility checks are tracked separately in the verification ledger.

## 0.8.0 (2026-12-14)

### Migration

- Select uses `null` consistently for an empty selection, including standalone values. Initialize nullable signals with `null` and update bindings and templates that checked for `undefined`. Existing nullish reset options still clear the control. A labeled null option resets to the placeholder and is disabled in required controls; use a distinct value such as `unassigned` to select and display it.
- `@hyalo/angular/dates` no longer requires `jalaali-js`. Move `HyJalaliDateAdapter` imports to `@hyalo/angular/dates-jalali`; the Gregorian `dates-gregorian` entry point remains available.
- For lazy Data Grid CSV, use `loaded-page` or `loaded-selection` to export only the rows loaded in the browser. The toolbar and default export use the loaded page. An explicit `filtered` or `selected` export throws if any requested rows are unavailable. Use `requestServerExport` to hand the active query to your app for a complete server export.

### Added and fixed

- Separate Scheduler synchronization from its calendar engine, expose a mobile-friendly agenda and discard a pending edit when the affected server-sourced occurrence changes.
- Discover linked Angular Reactive Forms controls without forwarding template references, and synchronize required state and validation feedback, including Number Input, Password, and Date Picker.
- Inventory the packed public API in CI and publish consistent `HY_*_IMPORTS` aliases without removing the originals.
- Add opt-in Data Grid saved views for query and column layouts, including versioned share links. Share links omit search and filter values by default; persistence stays app-owned.
- Crossfade File Upload progress into success or retry, preserve focus changes made by the app, and keep keyboard focus predictable after removing a file.
- Add a PWA recipe covering install, offline states, update prompts and unsaved draft recovery. Publish a machine-readable `llms.txt` index generated from docs navigation and package entry points.
- Make the Tree Table CSV export use rendered rows intersected with the selected keys when exporting visible selections.

## 0.7.1 (2026-12-06)

### Fixed

- Keep reduced motion synchronized between CSS and JavaScript, and preserve the OS-only preference when the motion service is recreated.
- Restore Stagger fades, handle interrupted or hidden-element FLIP transitions, and allow GSAP loading to retry after a transient failure.
- Clear nullable Select fields to `null` with Signal Forms; standalone bindings continue to clear to `undefined`. Initialize a nullable form value with `null`.
- Gregorian date controls are available from `@hyalo/angular/dates-gregorian` without `jalaali-js`. Import the Jalali adapter from `@hyalo/angular/dates-jalali` when needed. Legacy `@hyalo/angular/dates` imports remain supported and retain their Jalali peer requirement. The date-time-picker entry point no longer pulls in the peer by default.

## 0.7.0 (2026-12-05)

### Installation

- Added `ng add @hyalo/angular` to register the bundled stylesheet. Use
  `--project` to target an app in a multi-app workspace.
- Documented manual installation, bundled palettes and optional feature engines.

### Localization and interaction

- Localized labels and number formatting across form, data, date and time,
  navigation, overlay and media controls.
- Aligned arrow-key handling with the reading direction across horizontal
  navigation and data surfaces; fixed active indicators after direction changes.
- Added Persian sample data and made calendar demos switch between Gregorian
  and Jalali while keeping selected values.

## 0.6.0 (2026-11-26)

### Data and workspace components

- Added a data grid, tree, tree table, virtual scroller, Kanban board, scheduler,
  splitter, dashboard layout, context menu, and rich-text editor.
- Added grouped and frozen rows and columns to tables. Virtual tables measure
  mounted group and detail rows and keep pinned rows mounted while scrolling.
- Added a docked drawer layout, configurable dialog focus and geometry, and
  per-instance overlay parents for Select, Hover Card, and Hotspot.

### Interaction and accessibility

- Fixed dashboard scrolling and the scheduler's view picker. Expanded the chat
  demo with conversations, replies, forwarding, reactions, and media.
- Added nullable Select reset, nested folder uploads, configurable input commit
  timing, and lightbox transforms.
- Centered the touch calendar in both reading directions and fixed focus return
  after date and menu actions.

## 0.5.0

- Added mobile navigation, sheets, floating actions, keypad and gesture controls,
  card stacks, notifications, chat, meters, the dock, and the status island.
- Added wallet, transfer, and order-tracking examples.

## 0.4.0 (2026-11-16)

### Advanced forms

- Added all 14 phase 4 families with Signal Forms metadata and compatForm coverage.
- Added Gregorian and Jalali date adapters, keyboard calendars, date ranges, and time slots.
- Isolated the trusted Jalali conversion behind the optional jalaali-js peer and added
  native validity plus explicit Signal Forms parse-validation hooks.
- Added cancellable remote combobox and multi-select, localized number parsing, password
  reveal, OTP paste/autofill, masks, Iranian phone entry, sliders, uploads, rating,
  selectable radio/checkbox cards, and validated inline editing.
- Added booking, authentication, and workspace settings blocks with host-owned actions.
- Added component documentation, source examples, catalog previews, and advanced dashboard editors.
- Kept new scalar fields registered on clear by using null, and separated composite
  field surfaces so disabled descendants do not dim enabled sibling controls.

## 0.3.1 (2026-11-15)

### App shell and data

- Added sidebar, breadcrumb, dropdown and navigation menus, command palette,
  pagination, tables, charts, sparklines, statistics, progress, alerts and lists.
- Added filters, copy controls, number tickers, progressive blur and composed blocks.
- Separated core and motion entry points; chart and syntax engines remain optional.

### Polish and fixes

- Sorted documentation navigation and completed all component catalog previews.
- Refined dashboard spacing, sidebar surfaces, collapsed navigation and responsive layout.
- Matched input focus rings to rounded field surfaces and standardized SVG chevrons.
- Fixed Signal Forms integration, command dismissal and exact code-block whitespace.
- Batched pointer and WebGL geometry reads, canceled pending indicator work on destroy,
  cached shader uniforms and released WebGL resources explicitly.
- Extracted larger templates and styles and aligned lint checks with package boundaries.

## 0.2.0

### Showcase and marketing

- Rebuilt chapter navigation with explicit smooth scrolling, nested reading panes,
  stable selection, history and focus handling, and optional sticky links.

- Hotspots can open anchored, solid detail panels with Escape dismissal and focus
  return, and support labelled or compact pin modes.
- Carousel hides its native scrollbar by default, offers dot/counter pagination,
  slide/fade modes and optional loop navigation. Scroll position updates use cached
  dimensions and one animation-frame callback instead of scanning every slide.
- Skeletons offer shimmer, pulse and static modes.
- Docs code panels have HTML, TypeScript and conditional CSS tabs, keyboard navigation,
  copy feedback without highlighting the preview card. Their sources are generated
  from live demos; import snippets have their own copy buttons.
- Added selectable `HyChip` controls, custom carousel navigation templates, icon and
  hidden button modes, three navigation positions, and passive catalog previews.
- Fixed loop-mode scroll feedback, first-frame popover placement, accordion padding
  jumps and mesh animation visibility. Mesh pause/resume retains its animation position.
- Fixed chapter links resolving against the app base URL instead of the current route;
  selection now follows clicks and fragment history without leaving the page.

- Added independently importable carousel, lightbox/gallery, image compare, marquee,
  split-text reveal, refraction, scene hotspot, mesh background, timeline, stepper,
  badge/chip, avatar/group and skeleton components.
- Added button group, link, divider, aspect-ratio frame, chapter navigation and
  scroll-to-top helpers. Toggle groups use the existing segmented control.
- Carousel supports native touch inertia, mouse drag velocity, keyboard navigation
  and RTL. Lightbox reuses CDK dialog focus trapping, dismissal and focus restore.
- Stepper gates incomplete steps, retains form DOM and focuses the selected header.
- Refraction shares one WebGL context across image-backed surfaces on high fidelity,
  with CSS glass fallbacks. Decorative motion follows fidelity and reduced motion.
- Added 19 lazy docs pages with live demos, API tables and accessibility notes.

## 0.1.0

The first release.

### Foundations (`@hyalo/angular`)

- `provideHyalo()` for global config, with the material, size and tone axes.
- `HyFidelity`, which steps the glass down on devices or settings where blur would hurt.
- `HyMotion` with motion presets, a spring helper and an optional, lazily loaded GSAP.
- The glass material directive and interaction state.

### Components

Each one is standalone and has its own entry point.

- `@hyalo/angular/accordion`: `hy-accordion` and `hy-accordion-item` on Angular Aria.
- `@hyalo/angular/button`: `hyButton` for buttons and link buttons, with an inline loading spinner.
- `@hyalo/angular/card`: `hy-card` with media, header, body and footer slots.
- `@hyalo/angular/choice`: `hy-checkbox`, `hy-radio-group` with `hy-radio`, and `hy-switch`.
- `@hyalo/angular/dialog`: the `HyDialog` and `HyDrawer` services, content parts, a confirm helper, side drawers and bottom sheets.
- `@hyalo/angular/field`: `hy-field` and `hyInput` for text fields, with Signal Forms support.
- `@hyalo/angular/icon`: `hy-icon` with a name registry and Lucide-compatible data.
- `@hyalo/angular/interaction`: reveal, tilt, magnetic and ripple directives.
- `@hyalo/angular/navbar`: `hy-navbar` with a collapsible menu and scroll behaviour.
- `@hyalo/angular/overlay`: logical placement helpers for CDK overlays.
- `@hyalo/angular/popover`: `hyTooltip` and `hyPopover`, loading the CDK overlay on first open.
- `@hyalo/angular/segmented`: `hy-segmented`.
- `@hyalo/angular/select`: `hy-select` on the Angular Aria combobox and listbox.
- `@hyalo/angular/tabs`: `hy-tabs` on Angular Aria.
- `@hyalo/angular/theme`: `HyPalette` for switching palettes at runtime.
- `@hyalo/angular/toast`: the `HyToaster` service with swipe to dismiss.

### Styles

- `styles/hyalo.css` with everything, or `styles/hyalo-core.css` plus one file per overlay from `styles/overlays/`.
- Design tokens, light and dark themes, and component tokens, all in cascade layers.
- Six on-demand palettes in `styles/palettes/`: aurora, ember, orchid, ocean, rose and graphite.
