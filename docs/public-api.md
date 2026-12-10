# Public API for Hyalo 1.0

The [packed API inventory](packed-api.json) shows the entry points and named exports
included in the current npm package build. The status field records the proposed support level for
1.0. Review the stable candidates against the 0.8.0 work before freezing them.

| Support level | Scope |
| --- | --- |
| Stable candidate | Named exports from component and utility entry points. The package also publishes the stylesheet paths listed in the inventory. |
| Preview | `@hyalo/angular/chat`, `@hyalo/angular/notification-center`, and `@hyalo/angular/keypad`. These app-specific APIs may change while their use cases mature. |
| Compatibility | The root `@hyalo/angular` facade currently re-exports Core and Motion. Prefer their explicit entry points in new code. |
| Internal | Names beginning with `ɵ`, Angular-generated metadata, and file paths outside the package export map. These can change between releases. |

Use the import tuple named in a component's docs. A `HY_*` export may also be an
injection token or a configuration constant. Keep compatibility aliases for existing
tuple names until the naming review identifies migrations and release notes.

## Updating the inventory

Run `npm run build:lib` followed by `npm run check:packed-api`. CI checks that export
targets are on the npm pack list and compares those targets, named exports, and
declaration fingerprints against the baseline. Fingerprints ignore comments and
line endings. They retain generated Angular metadata so selector, input and
output changes also require review. Preview declaration changes can refresh
the baseline through the same review.

For intentional changes, run `npm run docs:packed-api` after rebuilding the
library and commit the updated inventory with the migration notes.

## Root facade production size

A standalone Angular 22.2.3 app rendered `HyButton` and called `provideHyalo()`
from a packed build of commit `b8f79ad`. The two production builds differed only
in the import path for `provideHyalo`.

| Import path | Initial JavaScript | Gzip |
| --- | ---: | ---: |
| `@hyalo/angular` | 138,705 bytes | 45,747 bytes |
| `@hyalo/angular/core` | 138,705 bytes | 45,747 bytes |

Both builds emitted byte-identical JavaScript. Keep the compatibility facade's
Motion re-exports for this release. The measurement covers a Core-only use of
the facade in an optimized Angular build.

## Decisions pending the freeze

- Incorporate the Jalali isolation, Forms changes, virtual scrolling contracts,
  and in-flight public API additions when refreshing the release baseline.
