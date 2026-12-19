# GH-121 performance verification

Baseline: Hyalo `develop` at `773dd8131b2f04059552b8e115a1b2f22f1d5ff2`. Both sides used the same lockfile, machine, production build settings, fixtures and browser profile. These are engineering measurements, not real-user performance or physical-device FPS.

| Scenario                                                                                                                  |    Before |     After |
| ------------------------------------------------------------------------------------------------------------------------- | --------: | --------: |
| Tree, 3,920 nodes, checked-state traversal (local compute median)                                                         |  54.76 ms |   0.82 ms |
| Grid, 10,000 rows × 4 columns, format calls through mount, selection and resize                                           |   120,000 |    40,000 |
| Virtual table, 47 scroll events within an unchanged visible row window, cell calls including mount                        |       480 |        10 |
| Select, 2,048 choices after enhancement, native option nodes                                                              |     2,049 |         1 |
| Select, assigning the second option with a custom comparator, comparer calls                                              |     4,098 |         2 |
| Select, repeating an unsuccessful type-ahead search, label normalization calls                                            |     2,048 |         0 |
| Calendar, two-month view, hover, formatter calls                                                                          |        86 |         0 |
| Rich text, toggling read-only, full-document serializations                                                               |         1 |         0 |
| Chart, unrelated class change, chart engine recreation                                                                    |         1 |         0 |
| Local-icon fixture, initial minified JS (gzip)                                                                            | 130,772 B | 124,423 B |
| Interactive-button fixture, initial minified JS (gzip)                                                                    | 143,828 B | 126,923 B |
| Medium glass on a coarse-pointer viewport, computed blur                                                                  |     25 px |     12 px |
| Refraction, three surfaces sharing one image, texture uploads                                                             |         3 |         1 |
| Refraction, same surfaces after load, strength change, resize and unchanged resize notification, draws and 2D copies each |        12 |         5 |

The bundle numbers are isolated esbuild fixtures over compiled library exports, not byte savings guaranteed for every app. The local-icon fixture moves optional remote loader code to a lazy chunk; that chunk is downloaded when needed. The button fixture no longer eagerly imports the CDK FocusMonitor for HyInteractive; the browser's own focus-visible decision remains reflected in the existing attribute.

The refraction sequence also reduced layout reads from 12 to 6. This was reproduced in Chrome using a 390×844, DPR 2, coarse-pointer viewport and software WebGL. Medium glass still renders a surface and reflection, and solid mode remains available for increased contrast. No FPS estimate is claimed.

## Reproduce

- Large datasets: `node tools/bench-large-datasets.cjs 773dd8131b2f04059552b8e115a1b2f22f1d5ff2`. The timing varies; prioritize reproducible callback counts. This harness evaluates the same compute stages, not DOM rendering time.
- Initial bundle: run `npm ci`, `npm run build:lib` and `node tools/measure-interaction-bundle.mjs` on each revision. Copy the measurement script into the baseline checkout before running it there.
- Interaction regressions: run `npm test`. The Select specs cover SSR and hydration, native layout and form value restoration, and custom comparators. Other changed component specs exercise the expensive operations directly.
- Real keyboard/pointer smoke: build the docs and run `node tools/check-interaction-focus.mjs` with `HYALO_BROWSER_TOOLS` set to the Playwright installation directory. The script selects installed Chrome by default and accepts `HYALO_CHROMIUM_CHANNEL`.
- Route smoke: after `npm run build`, with Playwright configured run `npm run check:docs-routes`, optionally with `HYALO_CHROMIUM_CHANNEL=chrome`.
