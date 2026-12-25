# Package dependency and consumer bundle audit

The APF audit inspects the actual JavaScript entry points in `dist/hyalo` and the declared source entries, including nested testing entry points. It records exact static imports, re-exports, literal dynamic imports, optional-peer declarations, installed side-effect metadata, and source import locations. Type-only imports are tracked separately and do not count as runtime dependencies. An unresolvable relative or public package import fails the scan.

## Reproduction

Run against a clean dependency installation and a freshly built library:

```bash
npm run build:lib
npm run check:package
node tools/audit-bundle-entries.mjs --check --out ./entry-matrix.json
node tools/check-bundle-regressions.mjs --check --out ./consumer-matrix.json
npm run check:packed-api
npm run check:consumer
node --test tools/audit-bundle-entries.spec.mjs
```

The matrix lists static closures, dynamic-only modules and dependencies, exact source sites, and package subpaths. The consumer probe uses esbuild from the locked Angular builder installation, actual package export resolution, an isolated package-shaped consumer, and explicitly disables monorepo TypeScript aliases. Any source input under `projects/hyalo/` fails the packed-only probe. The used-symbol fixtures preserve the imported class or function so tree shaking cannot discard the selected API. The unused-import fixture detects accidental retained code. No network request or release is needed for either matrix.

The consumer probe measures minified browser ESM from the partial-Ivy package, with code splitting and a fixed browser target. It reports raw bytes, separately compressed gzip and Brotli bytes per output, and input package contributions (raw output bytes). Initial bytes include only output chunks reached by static edges. Deferred bytes include chunks reached through a dynamic import, including their static dependencies. Orphan output is emitted but unreachable from the fixture, and is not included in initial or deferred loading. This is a relative package-regression probe, not the Angular CLI production application bundle, the registry tarball size, or a network timing benchmark. Those require additional independent measurement.

## Baseline and gates

The checked-in compressed initial baseline is measured from the fixtures with the locked esbuild and Angular versions. The check permits at most 8% or 2 KiB of growth per fixture and per compression format, whichever is greater. Toolchain changes require intentional remeasurement. To update after an intentional optimization, generate a fresh consumer matrix, copy only the matching fixture initial gzip/Brotli values and toolchain versions into `tools/bundle-consumer-baseline.json`, and review the diff. Never refresh the budget solely to silence a regression. The package check also guards optional engines against unexpected eager imports and confirms the declared source and built entry inventory.

## Baseline findings at 9f1e3f7

- 112 JavaScript export paths, including 111 ordinary entry points and the nested `select/testing` harness, resolve to a 120-module FESM graph. The public API checker separately verifies 117 total exports including CSS and package metadata.
- CDK appears in the static import closure of 101 entries, ARIA in 14, forms in 32, and Router in 4 before the navigation optimization. These are dependency-graph counts, not proof every module remains in the minified consumer.
- Router-capable entries are breadcrumb, navigation-menu, sidebar, and tabs. A core-only consumer must not be forced to install Router. The optional peer and explicit Router-enabled consumer test make the dependency contract reproducible.
- The Jalali adapter is intentionally eager in its opt-in entry. Chart, scheduler, rich text and syntax highlighting load their corresponding engines dynamically. GSAP is provider supplied, not an automatically loaded runtime import.
- The unused-import fixture has the same initial compression as the empty fixture and zero reachable lazy output. Esbuild can still emit orphan dynamic chunks; this is a build-output footprint observation, not a loaded runtime cost.

References: [Angular Package Format](https://angular.dev/tools/libraries/angular-package-format), [Angular library packaging](https://angular.dev/tools/libraries/creating-libraries), [esbuild tree shaking, splitting and metafiles](https://esbuild.github.io/api/).
