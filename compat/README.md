# Angular compatibility builds

This is a spike for issue #143. It builds part of the kit for Angular 21 from the same source as
Angular 22. The Angular 22 package does not use anything in this folder.

- `manifest.json` lists the entry points, adapters and peer versions for each target.
- `angular21/` has its own lockfile, Angular compiler and TypeScript 5.9.
- `angular21/aria.ts` gives the Angular Aria 21 listbox the names Hyalo uses from Aria 22, and
  adds the combobox that Aria 21 does not have. It works for a button trigger only, as in Select.
  Combobox, multi-select and command use an `<input>` and need more work.

```sh
(cd compat/angular21 && npm ci --ignore-scripts)
node tools/prepare-compat.mjs angular21
(cd compat/angular21 && npx ng build hyalo && npx ng test hyalo --watch=false)
node tools/pack-compat.mjs angular21
```

`prepare-compat.mjs` copies the listed entries to `angular21/build` and makes three changes there:

1. Imports from `@angular/aria/combobox` and `@angular/aria/listbox` point to the adapter.
2. The template reference `ngListbox` gets the name of the adapter, because Aria 21 already uses it.
3. Controls with a `touch` output also get `touchedChange`, which Signal Forms 21 listens to.

`pack-compat.mjs` gives the package its own name and uses that name in its internal imports.
`check-compat-consumer.mjs` installs packed files from a local registry in new apps and builds
them with npm and pnpm. Set `npm_execpath` to `npm-cli.js` and `PNPM_CLI` to `pnpm.mjs` first.
