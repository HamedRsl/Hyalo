# Hyalo 1.0 release checklist

Work through this list in order. Tracking issue: [#126](https://github.com/HamedRsl/Hyalo/issues/126).

## 1. Decide

- [ ] Support Angular 21 in 1.0, or ship for Angular 22 only ([#143](https://github.com/HamedRsl/Hyalo/issues/143)).
- [ ] Keep or remove the deprecated `hy-password` component and `HyVirtualItemContext` type. After 1.0, removing them needs a new major version.
- [ ] Publish `@hyalo/motion` before 1.0, or mark `hyMotion` as preview. The directive has no public package to load until then.

## 2. Finish the code

- [ ] Merge or postpone every open pull request meant for 1.0.
- [ ] Merge `feat/GH-126-v1-readiness-motion` into `develop`.
- [ ] Check that every user-facing change is in the [changelog](../projects/hyalo/CHANGELOG.md), with a migration note when an app may need to change.

## 3. Test the candidate

Run these on the exact commit you plan to release:

- [ ] CI is green on `develop`.
- [ ] `npm run check:browsers` passes in Chromium, Firefox and WebKit. CI does not run it. See [Verification](verification.md) for the setup.
- [ ] Every check in the [device ledger](v1-device-acceptance.json) has evidence from a real device.
- [ ] `npm run check:v1-readiness -- --strict` passes.
- [ ] An app on 0.9.0 upgrades by following only the migration notes.

## 4. Prepare the release

- [ ] Set `version` to `1.0.0` in `projects/hyalo/package.json`.
- [ ] In the changelog, rename `Unreleased` to `1.0.0` with the date, and remove the sentence that says minor versions can include breaking changes.
- [ ] Run `npm run build:lib`, then `npm run docs:packed-api`, and review the changes in `docs/packed-api.json`.
- [ ] Check that install commands and version numbers in the README and docs are current.

To try the release first, use a version such as `1.0.0-rc.1`. The workflow publishes it under the npm tag `next`, so normal installs stay on the current version.

## 5. Publish

- [ ] Merge into `main`. The [release workflow](../.github/workflows/release.yml) publishes when the package version changes.
- [ ] If publishing fails, run the workflow by hand on `main` with the same version.

## 6. Check the published package

- [ ] `npm view @hyalo/angular version` shows `1.0.0`.
- [ ] `ng add @hyalo/angular` works in a new Angular app, and the app builds.
- [ ] Create the Git tag and GitHub release with the changelog text.
- [ ] The docs site shows 1.0.0.

A published npm version cannot be replaced. If something is wrong, fix it and release `1.0.1`.
