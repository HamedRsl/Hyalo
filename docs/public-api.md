# Public API for Hyalo 1.0

The [packed API inventory](packed-api.json) shows the entry points and named exports
included in the current npm package build. The status field records the support level for 1.0. The release baseline follows
the final set of exports shipped in 0.8.0.

| Support level | Scope                                                                                                                                                      |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stable        | Named exports from component and utility entry points. The package also publishes the stylesheet paths listed in the inventory.                            |
| Preview       | `@hyalo/angular/chat`, `@hyalo/angular/notification-center`, and `@hyalo/angular/keypad`. These app-specific APIs may change while their use cases mature. |
| Compatibility | The root `@hyalo/angular` facade currently re-exports Core and Motion. Prefer their explicit entry points in new code.                                     |
| Internal      | Names beginning with `ɵ`, Angular-generated metadata, and file paths outside the package export map. These can change between releases.                    |

## Angular import tuples

Use `HY_*_IMPORTS` to add a related group of components and directives to an
Angular component’s `imports` array. The earlier names still refer to the same
tuples and can be migrated one import at a time. Injection tokens, configuration
constants and other data exports keep their existing names. An existing
`imports: [HY_TEXT_FIELD]` becomes `imports: [HY_FIELD_IMPORTS]` using
`import { HY_FIELD_IMPORTS } from '@hyalo/angular/field'`. The template stays
the same.

| Entry point           | Earlier export     | Preferred export                 |
| --------------------- | ------------------ | -------------------------------- |
| `accordion`           | `HY_ACCORDION`     | `HY_ACCORDION_IMPORTS`           |
| `avatar`              | `HY_AVATAR`        | `HY_AVATAR_IMPORTS`              |
| `badge`               | `HY_BADGE`         | `HY_BADGE_IMPORTS`               |
| `bento`               | `HY_BENTO`         | `HY_BENTO_IMPORTS`               |
| `card`                | `HY_CARD`          | `HY_CARD_IMPORTS`                |
| `card-stack`          | `HY_CARD_STACK`    | `HY_CARD_STACK_IMPORTS`          |
| `carousel`            | `HY_CAROUSEL`      | `HY_CAROUSEL_IMPORTS`            |
| `chat`                | `HY_CHAT`          | `HY_CHAT_IMPORTS`                |
| `dialog`              | `HY_DIALOG_PARTS`  | `HY_DIALOG_PARTS_IMPORTS`        |
| `field`               | `HY_TEXT_FIELD`    | `HY_FIELD_IMPORTS`               |
| `list`                | `HY_LIST`          | `HY_LIST_IMPORTS`                |
| `marquee`             | `HY_MARQUEE`       | `HY_MARQUEE_IMPORTS`             |
| `menu`                | `HY_MENU`          | `HY_MENU_IMPORTS`                |
| `meter`               | `HY_METERS`        | `HY_METER_IMPORTS`               |
| `navbar`              | `HY_NAVBAR`        | `HY_NAVBAR_IMPORTS`              |
| `notification-center` | `HY_NOTIFICATIONS` | `HY_NOTIFICATION_CENTER_IMPORTS` |
| `progress`            | `HY_PROGRESS`      | `HY_PROGRESS_IMPORTS`            |
| `sidebar`             | `HY_SIDEBAR`       | `HY_SIDEBAR_IMPORTS`             |
| `state`               | `HY_STATE`         | `HY_STATE_IMPORTS`               |
| `stepper`             | `HY_STEPPER`       | `HY_STEPPER_IMPORTS`             |
| `swipe-deck`          | `HY_SWIPE_DECK`    | `HY_SWIPE_DECK_IMPORTS`          |
| `tabs`                | `HY_TABS`          | `HY_TABS_IMPORTS`                |
| `timeline`            | `HY_TIMELINE`      | `HY_TIMELINE_IMPORTS`            |
| `virtual-list`        | `HY_VIRTUAL_LIST`  | `HY_VIRTUAL_LIST_IMPORTS`        |

## Updating the inventory

Run `npm run build:lib` followed by `npm run check:packed-api`. CI checks that export
targets are on the npm pack list and compares those targets, named exports, and
declaration fingerprints against the baseline. Fingerprints ignore comments and
line endings, as well as private class members and protected implementation
members. Protected Angular inputs, outputs, models, abstract members, and public
or protected constructor signatures remain part of the compatibility check.
Generated Angular metadata is checked for selector and binding changes. Diagnostics
identify added, removed and retargeted named exports. Preview declaration changes
can refresh the baseline through the same review.

For intentional changes, run `npm run docs:packed-api` after rebuilding the
library and commit the updated inventory with the migration notes.

## Root facade production size

A standalone Angular 22.2.3 app rendered `HyButton` and called `provideHyalo()`
from a packed build of commit `b8f79ad`. The two production builds differed only
in the import path for `provideHyalo`.

| Import path           | Initial JavaScript |         Gzip |
| --------------------- | -----------------: | -----------: |
| `@hyalo/angular`      |      138,705 bytes | 45,747 bytes |
| `@hyalo/angular/core` |      138,705 bytes | 45,747 bytes |

Both builds emitted byte-identical JavaScript. Keep the compatibility facade's
Motion re-exports for this release. The measurement covers a Core-only use of
the facade in an optimized Angular build.

## Release baseline

Refresh the inventory from the combined release branch as release changes land. The committed inventory records the package built from this branch.

## 0.8.0: saved grid views and file upload

The Grid entry point adds saved-view helpers for capturing, validating and sharing a named grid layout. Existing grid state calls remain supported. Applications can adopt saved views without changing existing grids; construct a default view before restoring a saved layout and validate imported views against the current columns and offered page sizes.

File Upload retains its existing public inputs, outputs and entry point. Its progress-to-result transition and keyboard focus after file removal have changed. Applications should not depend on the component's internal row DOM or CSS classes.
