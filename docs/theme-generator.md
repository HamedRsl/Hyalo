# Theme generator (preview)

Use the packed Angular schematic to produce a checked-in, reproducible palette. No runtime package or additional dependency is needed. The generated theme is **opt-in** and does not change any built-in palette.

```sh
ng generate @hyalo/angular:theme
ng generate @hyalo/angular:theme --name=studio --light-primary='#145c8f' --dark-primary='#79ccff' --density=compact --material=solid --output-path=src/themes --interactive=false --dry-run
ng generate @hyalo/angular:theme --config=branding.json --css-path=src/themes/studio.css --json-path=src/themes/studio.json --wire --project=app --interactive=false
```

The interactive command prompts for a name, light and dark brand color, density and material. Flags make the same deterministic generator suitable for CI. A config file takes precedence over theme-design flags. Angular CLI's normal dry-run previews the tree updates without writing them. The generator never overwrites different existing content, even on a forced rerun. Identical reruns do nothing. To regenerate changed designs, first generate into a new path and review the diff before replacing the old files.

Use a workspace-relative output directory or explicit CSS/JSON paths. With no `--wire`, there are no workspace edits. With the opt-in flag, CSS is appended to the selected application's build styles and configurations with their own styles list, without duplicating entries. The Hyalo base stylesheet must already be installed (`ng add @hyalo/angular`).

## Versioned specification

```json
{
  "version": 1,
  "name": "studio",
  "light": { "primary": "#145c8f", "primaryInk": "#ffffff", "success": "#12735a" },
  "dark": { "primary": "#79ccff", "primaryInk": "#0a0c11", "danger": "#ff7a70" },
  "typography": { "body": "Inter, Vazirmatn, sans-serif", "display": "Inter, sans-serif" },
  "radius": { "small": 8, "medium": 14, "large": 22, "pill": 999 },
  "density": "compact",
  "material": "solid"
}
```

Colors accept six-digit hex. Each mode can override `bg`, `surface1` through `surface4`, `ink`, `ink2`, `ink3`, `ink2Glass`, `ink3Glass`, `primary`, `primaryHover`, `primaryInk`, `secondary`, `secondaryInk`, `success`, `warning`, `danger`, and `dangerInk`. Omitted fields use the base theme; secondary falls back to primary and brand foreground/hover use deterministic defaults. Typography accepts plain comma-separated font family names for `body`, `display`, `mono`, and `fa`; fonts are not downloaded. Radius is numeric pixels from 0 to 999. Density is `comfortable` or `compact`; material is `glass` or `solid`. Unknown properties and invalid values are rejected.

The emitted JSON is the full normalized portable specification. The same validated object always produces identical files. Use this JSON as an input when transferring the theme between workspaces (different output paths).

After loading the generated CSS, set `data-hy-custom-theme="studio"` on the document's root element. Remove the attribute to disable the theme; existing built-in `data-hy-palette` presets remain available. Use Hyalo's existing `data-hy-theme` light/dark choice or the OS preference. Avoid enabling a built-in palette and a custom theme at the same time. Compact mode keeps normal interactive control target sizes; glass-specific components retain their existing explicit material choices where more specific.

Contrast warnings check representative opaque normal-text pairs against 4.5:1. This is diagnostic guidance, not an accessibility certificate: review actual glass/backdrop, forced colors, focus, disabled/hover states, and physical-device behavior.

For a real packed CLI check, run npm run build:lib and then:

```sh
npm exec -- node tools/check-theme-consumer.mjs
```

This creates an isolated Angular workspace, installs only the packed artifact, and runs dry-run, generation with workspace wiring, idempotent rerun, and overwrite-refusal checks. Optionally pass the exact release archive as a positional argument.
