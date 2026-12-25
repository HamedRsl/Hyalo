# Global CSS payload and RTL font audit

The scope is the `9f1e3f7` Hyalo V1 candidate. The earlier full-application comparison used published Hyalo 0.9.0, Angular 22.3.3 and equivalent fixtures. These CSS measurements isolate the current candidate's actual global styles, not generated component styles embedded in Angular JavaScript. Angular Material also embeds component styles in JavaScript. Its 1.4 KB emitted theme CSS is not the entirety of Material's CSS cost.

## Reproduction

Run `node tools/measure-global-css.mjs /path/to/@angular/material/prebuilt-themes/azure-blue.css` with the already-installed workspace esbuild. The argument is optional. This is an analysis tool only: minification uses esbuild 0.28.2, Node 24.24.0, CSS targets Chrome 131, Firefox 132 and Safari 18; compression is `gzip` level 9 and Node's default Brotli quality. It does not write output assets or mutate the package. 'Full minus' entries measure marginal attribution; they are not valid supported minimal stylesheets and should not be used by applications.

The baseline run at `9f1e3f7` measured:

| Actual CSS entry / scenario                 | Minified bytes | Gzip bytes | Brotli bytes |
| ------------------------------------------- | -------------: | ---------: | -----------: |
| `hyalo.css` (default full)                  |         30,789 |      6,789 |        6,001 |
| `hyalo-core.css` (no overlays)              |         17,112 |      4,518 |        3,963 |
| Core + dialog (small fixture)               |         22,718 |      5,559 |        4,889 |
| Core + dialog and select (expanded fixture) |         27,059 |      6,130 |        5,420 |
| Material Azure Blue prebuilt theme          |          6,853 |      1,275 |        1,076 |

Hyalo's existing modular mode reduces compressed CSS by 18.1% for the matched small fixture and 9.7% for the expanded fixture. Apps must include every overlay they actually use. The full import is retained for compatibility. No required style, theme, RTL handling, motion or accessibility feature was removed. The six optional palettes are not imported by the core or full stylesheet.

```json
{
  "styles": [
    "node_modules/@hyalo/angular/styles/hyalo-core.css",
    "node_modules/@hyalo/angular/styles/overlays/dialog.css",
    "node_modules/@hyalo/angular/styles/overlays/select.css",
    "src/styles.css"
  ]
}
```

This selects styles for a table/form/dialog/select workload, not for components using toasts, popovers or rich-text editing. Those applications should retain the full stylesheet or explicitly include additional entries. A single CSS entry per optional overlay already exists, so adding another CSS packaging layer is unnecessary for most apps.

## Audit by style responsibility

The marginal gzip deltas below were obtained by bundling the full stylesheet with a single segment omitted, so they account for compression across neighboring rules. They are explanatory, not additive. Deleting the segment would disable its behavior.

| Segment                                     | Marginal gzip bytes | Assessment                                                                                                                                                                                                                               |
| ------------------------------------------- | ------------------: | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `parts/tokens.css`                          |               1,191 | Shared design tokens, font declaration, variable axes, safe-area RTL, language family, reduced motion. Required.                                                                                                                         |
| `overlays/dialog.css` + dialog/drawer parts |                 933 | Modal, drawer, bottom-sheet, animation and mobile input zoom floor. Existing selective import. A modal-only prototype saves only another ~600 gzip bytes vs core+dialog; extra entry and compatibility risk are not justified yet.       |
| `parts/glass.css`                           |                 521 | Four material types, thickness, pointer/medium-tier and no-blur/reduced-transparency/forced-color fallbacks; core differentiation.                                                                                                       |
| `parts/motion.css`                          |                 381 | Reveal, tilt, magnetic, ripple, reduced motion and print. Required for core interactions.                                                                                                                                                |
| `parts/themes.css`                          |                 378 | Explicit dark roots/islands, OS color scheme and increased contrast. Repeated dark token blocks serve different conditions and compress well; do not merge using `light-dark()` without proving nested theme and override compatibility. |
| `parts/typography.css`                      |                 364 | Fluid typographic utilities, line-height and readable text. Optional semantics only through a future explicit minimal mode.                                                                                                              |
| `overlays/toast.css`                        |                 339 | Existing opt-in overlay.                                                                                                                                                                                                                 |
| `overlays/select.css`                       |                 296 | Existing opt-in overlay, includes shared presence transitions.                                                                                                                                                                           |
| `parts/field.css`                           |                 221 | Shared fields, focus and error states.                                                                                                                                                                                                   |
| `parts/reset.css`                           |                 188 | Layered low-specificity reset, font inheritance and sizing.                                                                                                                                                                              |
| `overlays/rich-text.css`                    |                 188 | Existing opt-in overlay for content editing.                                                                                                                                                                                             |
| `parts/navbar.css`                          |                 181 | Shared navigation slots.                                                                                                                                                                                                                 |
| `parts/card.css`                            |                 158 | Shared card slots.                                                                                                                                                                                                                       |
| `overlays/popover.css`                      |                 118 | Existing opt-in overlay.                                                                                                                                                                                                                 |

The common `parts/presence.css` is imported by select and popover; esbuild deduplicates the actual rules (the `data-hy-anchor-edge=top` selector appears once). Removing either import would break that overlay when used independently, so no change is warranted. The duplicated OS/explicit dark declarations preserve dark islands and consumer overrides. Their small marginal gzip contribution is not worth weakening compatibility. CSS is not the main source of the overall small/expanded benchmark difference; JavaScript/CDK/Aria and component styles need separate attribution.

## Verified RTL font payload correction

The prior 111,152-byte Vazirmatn variable WOFF2 has 811 mapped Unicode codepoints, of which 454 are outside the six CSS ranges declared in `parts/tokens.css`. Browsers therefore download the complete asset for text in those ranges without using that outside-range glyph coverage through Hyalo. FontTools generated an internally renamed derivative (`Hyalo Arabic` / `HyaloArabic-Regular`, 46,896 bytes), retaining the original full font unchanged at its historical asset path. The current CSS alias `Vazirmatn` now points at the smaller derivative. This preserves application token and font-family names. The original source, copyright and OFL are retained, attribution/license name records match exactly, and the derivative is clearly identified as a Modified Version rather than silently presenting it as the original font. The package install gains 46,896 bytes because the full asset is retained for direct consumers; normally Angular emits only the referenced smaller font asset. The JS/CSS benchmark intentionally excludes assets, so do not claim this is a JS bundle reduction.

Verified: 357 of 357 mapped codepoints inside the six CSS ranges; the variable axis (100–900), original layout features/closure and hinting are retained; joined Arabic, Persian and Urdu, ligatures, diacritics, ZWJ/ZWNJ, numerals and mixed Latin text were tested in Chromium, Firefox and WebKit. Each engine passed 486 exact pixel and layout-metric comparisons across six weights and three sizes (1,458 cases), and Latin-only content requested neither font. Actual transferred RTL asset: 111,152 → 46,896 bytes, saving 64,256 bytes (57.81%).

Developer-only regeneration: `python tools/subset-rtl-font.py`, with `fonttools[woff]==4.63.0`. Verification: `python tools/subset-rtl-font.py --verify`; with `HYALO_BROWSER_TOOLS` set to a Playwright installation, `node --test tools/rtl-font-browser.spec.mjs`. Python is not a consumer or library build dependency.

Primary references: [FontTools subset documentation](https://fonttools.readthedocs.io/en/latest/subset/) for glyph coverage and OpenType layout closure; [SIL OFL guidance on webfonts and reserved names](https://openfontlicense.org/webfonts-and-reserved-font-names/) for derivative naming and retaining attribution; [Vazirmatn source](https://github.com/rastikerdar/vazirmatn). The source license has no separately declared Reserved Font Name, but the derivative receives distinct internal names in any case.
