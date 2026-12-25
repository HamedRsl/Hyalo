# Review workspace host verification

The same Angular route, `/blocks/workspace/`, runs in all three desktop hosts. The app owns the selected review, drafts, pane sizes and commands in memory. The preview registers an install manifest when this route is open. It uses the built docs files and requires a running web origin.

| Host                                | Verified on Windows on 2026-12-14                                                                                                                                                                                                                                                                                              |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Chromium desktop browser            | Selected a review, edited its draft, switched tabs with the keyboard, resized with the keyboard and pointer, and ran the same action through the context menu, palette and shortcut. Checked mirrored separator movement under RTL, reduced motion and focus when the layout becomes narrow.                                   |
| Installed Chrome 158 PWA            | Installed into a disposable Chrome profile and launched a standalone window. Verified `display-mode: standalone` and ran the desktop workspace flow in that window. The test removed the installation afterward.                                                                                                               |
| Tauri 2.12.1 with WebView2 158      | Opened the built workspace in a real Tauri window and ran the desktop workspace flow. The test host loaded the loopback URL with no added native commands or plugins.                                                                                                                                                          |
| Chromium mobile emulation           | At 390 CSS pixels, opened the detail sheet from the selected review, used the tab keyboard controls, closed with Escape, confirmed trigger focus return, and reopened the same draft. At 390 × 610, the separate Bottom Sheet demo recovered from a cancelled touch drag, expanded to full height, and then scrolled natively. |
| Physical phones and mobile WebViews | Pending. No physical device was attached. iOS Safari, Android Chrome, mobile PWA installation and Capacitor remain unverified.                                                                                                                                                                                                 |

The docs browser matrix passed 84 cases across Chromium, Firefox, and WebKit, including the workspace and upload previews in dark, light, RTL with reduced motion, and forced colors modes.

## v1 candidate verification (2026-12-25)

The production docs build at `2ad5bd4ab2b626fb066ccb2fda2d1fb882f26a5c` was rechecked on Windows:

- Chromium browser tab and 390 CSS pixel touch emulation: workspace list/detail, keyboard tabs,
  RTL separator, focus return, and saved draft reopening passed.
- Physical host's installed Chrome 159 desktop PWA: the same workspace interaction passed in
  standalone display mode using a disposable profile; the temporary installation was removed.
- Real Tauri 2.12.1 with installed WebView2 Edge 159: the same workspace interaction passed in a
  disposable offline-built host serving the production docs through loopback CDP. No host plugins,
  native permissions or permanent app installation were used.
- Separate touch-emulated Bottom Sheet cancellation, expansion and native scrolling passed.

The initial installed-PWA launch can still be navigating when the browser test starts. The harness
waits for the initial load to settle before auditing a fresh load, so a deliberate navigation
cannot abort the initial lazy chunk and create a false asset failure. Actual asset failures remain
asserted. These results do not replace physical iOS/Android, native screen-reader or mobile WebView
acceptance; the remaining device checks are tracked in [v1 device acceptance](v1-device-acceptance.json).

## Reproduce the desktop checks

Build and serve the same Angular output on loopback.

```sh
npm run build
python -m http.server 4271 --bind 127.0.0.1 --directory dist/docs/browser
```

Open `http://127.0.0.1:4271/blocks/workspace/` in the browser. In Chrome, use the browser’s install control on that page. The preview manifest applies to the workspace route. The docs app does not cache the preview for offline use. The [Progressive web app recipe](../projects/docs/src/app/pages/pwa.html) covers app-owned caching and updates.

Set `HYALO_BROWSER_TOOLS` as described in [Verification](verification.md) and run the workspace browser spec. Set `HYALO_WORKSPACE_PWA=1` to include the installed desktop PWA check. The test uses Chrome’s DevTools PWA domain to install and launch a real app window. [Chrome DevTools PWA domain](https://chromedevtools.github.io/devtools-protocol/tot/PWA/)

```sh
node --test tools/workspace-preview-browser.spec.mjs
```

For Tauri, use a standalone Tauri 2 development project with its window URL set to the same loopback address. On Windows, a test-only WebView2 remote-debugging port lets Playwright drive that window. Set `HYALO_WORKSPACE_TAURI_CDP` to the loopback debugger address to include the real host in the same test. Bundle configuration, native filesystem and window permissions, update integration and production distribution belong to the host app. Bundled Tauri assets and other desktop WebViews were outside this check. [Tauri configuration](https://v2.tauri.app/reference/config/)

## Keyboard and layout

Focus a review and press Enter to open it. Resize the separator with the arrow keys or a pointer. In a narrow window, Escape closes the sheet and returns focus. Commands use a workspace-scoped accelerator, and the menu and palette remain available when that accelerator is off. Reduced motion preserves the same interaction and layout.
