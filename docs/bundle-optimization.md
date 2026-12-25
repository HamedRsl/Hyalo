# Bundle optimization: measured production workloads

The benchmark uses Node 24.24.0, Angular 22.3.3, optimized production builds, and sums gzip level-9 compressed sizes of emitted JS and CSS. Initial includes the static entry closure and injected stylesheet; total includes lazy JS too. Font assets are excluded and measured separately. It is an app benchmark, not an installed package size comparison.

| Fixture                                           | Initial gzip (bytes) | Total gzip (bytes) |
| ------------------------------------------------- | -------------------: | -----------------: |
| native small                                      |               34,511 |             34,511 |
| Material small                                    |               97,260 |             97,260 |
| Hyalo v0.9.0 small                                |              119,133 |            120,425 |
| V1 compatibility small (new base)                 |              119,194 |            120,485 |
| V1 plain tabs small                               |               98,390 |             99,678 |
| native expanded                                   |               36,661 |             36,661 |
| Material expanded                                 |              151,970 |            151,970 |
| V1 original expanded (full DataGrid)              |              190,538 |            191,829 |
| V1 compatibility expanded                         |              190,600 |            191,891 |
| V1 plain tabs expanded                            |              170,285 |            171,576 |
| V1 original expanded with lightweight HyTable     |              155,793 |            157,080 |
| Integrated V1 plain tabs small                    |               98,478 |             99,766 |
| Integrated V1 plain tabs expanded (full DataGrid) |              170,373 |            171,664 |
| Integrated V1 plain tabs expanded (HyTable)       |              135,387 |            136,677 |

Plain tabs retain the same inputs, layout, accessibility, events, panels and styles. Import `HY_PLAIN_TABS` instead of `HY_TABS` in a component using local-only tabs. Do not mix both in the same template: both expose the `hy-tabs` selector. The compatibility `HY_TABS` remains route-aware; the plain variant intentionally does not navigate a route assigned to `hy-tab`. Both variants currently live in `@hyalo/angular/tabs`; an installed Router peer remains required by build tools resolving the compatibility entrypoint, although no Router code is emitted by the plain-only fixture. Component and public package shape changes are explicit, not replacement of existing APIs.

The original small app retained 70,466 raw bytes attributed to Angular Router by esbuild. Moving Router behind a dynamic import reduced startup but grew total output: the narrow wrapper still added 746/815 total bytes in the small/expanded workload, so it was rejected as the default. The opt-in variant removes Router from emitted JS, rather than hiding it in a lazy chunk. The expanded application must not be interpreted as a like-for-like table benchmark: full HyDataGrid includes virtualization, selection, editing and drag/reorder behavior beyond the basic table. HyTable gives a better match when these features aren't required. The baseline expanded HyTable result saves 34,749 total bytes over full DataGrid independently of the plain-tabs change.

The integrated lightweight table fixture was verified in Chromium: tab selection, dialog open and Escape, editable input and actual sortable header changing the first data row from Juniper to Aster. The actual Angular CLI packed plain-tabs gate checks both the initial and total emitted graph and measured zero Router bytes; the separate raw partial-Ivy esbuild fixture deliberately is diagnostic because the Angular linker has not yet removed unused declarations.

The final integration also fixes Carousel rotation control, copy timeout lifetimes, scroll-to-top state, reveal accessibility, pooled Progress and Chart observation, numeric and time input bounds, pagination, Popover/Tooltip/ActionSheet interaction lifetimes and focus restoration. The final rows above were rebuilt after every audit patch; they remained byte-identical across the last Chart/forms/overlay changes because those controls are outside the measured workload. Final automated checks: 1,195 library tests, 81 docs tests, 43 tooling tests, 120 standalone examples, 112 JavaScript package entry points, 117 packed exports and 21 consumer budget checks. Production docs prerendered 115 routes. Browser route smoke covered 115 LTR and 115 RTL routes at the previous verified checkpoint (`4d9718a`), with zero errors; the last targeted changes passed focused tests and final production build, but the complete 230-route suite was not repeated for the final commit. Physical hardware and OS acceptance remain separately pending.

Other static Router consumers are breadcrumb, navigation-menu and sidebar. They use Angular RouterLink semantics (URLs, navigation, state, fragments); a blanket lazy replacement would change their public runtime contract. Existing optional engines are evaluated separately by package boundaries, APF exports and emitted dependency graph. This is measured production code attribution, not an estimate of separable gzip per module.

References: [Angular Package Format](https://angular.dev/tools/libraries/angular-package-format), [Creating libraries](https://angular.dev/tools/libraries/creating-libraries), [Lazy loading services](https://angular.dev/best-practices/performance/lazy-loading-services), [esbuild metafile](https://esbuild.github.io/api/#metafile).
