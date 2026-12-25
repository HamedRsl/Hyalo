"""Regenerate the optional Arabic/Persian web subset from the unchanged OFL original.

Requires fonttools[woff]==4.63.0; does not run during package install/build.
The stylesheet already declares the six Arabic Unicode ranges below.
"""

from pathlib import Path
import hashlib
import subprocess
import sys
import tempfile

from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
FONT_DIR = ROOT / "projects" / "hyalo" / "styles" / "fonts"
ORIGINAL = FONT_DIR / "vazirmatn.woff2"
DERIVATIVE = FONT_DIR / "hyalo-arabic.woff2"
ARABIC_RANGES = ((0x0600, 0x06FF), (0x0750, 0x077F), (0x0870, 0x089F),
                 (0x08A0, 0x08FF), (0xFB50, 0xFDFF), (0xFE70, 0xFEFF))
# Keep invisible joining/bidi controls and spacing for layout closure, even when
# outside the CSS range. Do not retain arbitrary Latin glyphs; the old face
# explicitly used the CSS range and thus never selected that data in the browser.
EXTRA_RANGES = "U+0000-0020,U+00A0,U+200C-200F,U+202A-202E,U+2066-2069,U+FEFF"
UNICODES = ",".join(f"U+{lo:04X}-{hi:04X}" for lo, hi in ARABIC_RANGES) + "," + EXTRA_RANGES


def metadata(font):
    return {(r.nameID, r.platformID, r.platEncID, r.langID): r.toUnicode()
            for r in font["name"].names if r.nameID in (0, 8, 9, 10, 11, 12, 13, 14)}


def verify(original, derivative):
    with TTFont(original) as a, TTFont(derivative) as b:
        expected = {p for p in a.getBestCmap() if any(lo <= p <= hi for lo, hi in ARABIC_RANGES)}
        assert expected <= set(b.getBestCmap()), "Arabic Unicode coverage lost"
        assert [(x.axisTag, x.minValue, x.defaultValue, x.maxValue) for x in a["fvar"].axes] == [(x.axisTag, x.minValue, x.defaultValue, x.maxValue) for x in b["fvar"].axes], "Variable axes changed"
        assert all(table in b for table in ("GSUB", "GPOS", "GDEF", "gvar", "HVAR")), "Shaping or variable feature table missing"
        assert metadata(a) == metadata(b), "Attribution/license metadata changed"
        assert b["name"].getDebugName(1) == "Hyalo Arabic", "Derivative internal family name missing"
        assert b["name"].getDebugName(6) == "HyaloArabic-Regular", "Derivative PostScript name missing"
        print(f"Verified {len(expected)} declared mapped code points, {len(b.getGlyphOrder())} glyphs, variable axes and original metadata.")


def main():
    if sys.argv[1:] == ["--verify"]:
        verify(ORIGINAL, DERIVATIVE)
        return
    if sys.argv[1:]:
        raise SystemExit("Usage: python tools/subset-rtl-font.py [--verify]")
    with tempfile.TemporaryDirectory(prefix="hyalo-rtl-font-") as temp:
        raw = Path(temp) / "subset.woff2"
        subprocess.run([sys.executable, "-m", "fontTools.subset", str(ORIGINAL),
                        f"--output-file={raw}", "--flavor=woff2", f"--unicodes={UNICODES}",
                        "--layout-features=*", "--name-IDs=*", "--name-legacy", "--name-languages=*",
                        "--glyph-names", "--notdef-glyph", "--notdef-outline", "--recommended-glyphs"], check=True)
        with TTFont(raw, recalcTimestamp=False) as font:
            # This subset is a Modified Version under OFL; give it distinct
            # font naming. Keep author, original project, source version, license,
            # style names, and all other metadata exactly as in the original.
            for record in font["name"].names:
                if record.nameID in (1, 3, 4, 6, 16, 21, 25):
                    value = record.toUnicode()
                    family = "HyaloArabic" if record.nameID in (3, 6, 25) else "Hyalo Arabic"
                    record.string = value.replace("Vazirmatn", family)
            font.save(DERIVATIVE)
    verify(ORIGINAL, DERIVATIVE)
    print(f"Original: {ORIGINAL.stat().st_size} bytes; derivative: {DERIVATIVE.stat().st_size} bytes.")
    print(f"Derivative SHA256: {hashlib.sha256(DERIVATIVE.read_bytes()).hexdigest()}")


if __name__ == "__main__":
    main()
