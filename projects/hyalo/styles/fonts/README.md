# Bundled typeface assets

`vazirmatn.woff2` is the unchanged original Vazirmatn variable font, retained at its existing path for consumers that explicitly use the complete font. Copyright 2015 The Vazirmatn Project Authors. See `OFL.txt` and the [original project](https://github.com/rastikerdar/vazirmatn).

`hyalo-arabic.woff2` is a modified, web-only subset of the original, with the distinct internal family and PostScript names **Hyalo Arabic** and **HyaloArabic-Regular**. It preserves the original copyright, designer information, original project/version and license metadata, together with every covered Unicode code point already declared by Hyalo's `@font-face`, layout feature closure, hinting and the original 100–900 weight axis. It is redistributed under the same SIL Open Font License 1.1. The public CSS `Vazirmatn` family alias and theme tokens remain unchanged for compatibility. The alias uses the subset, not the full original file.

Generate or verify the derivative with the optional developer-only `tools/subset-rtl-font.py` script and FontTools with WOFF2 support version 4.63.0. No Python tool or new npm dependency is required to install/build/use Hyalo.

Original 111,152 bytes; derivative 46,896 bytes. The browser requests the smaller asset only for the existing declared Arabic script coverage; Latin-only content loads neither font. Keeping the unchanged original increases package installation size by the derivative's size, but does not increase the normal application's emitted font payload.
