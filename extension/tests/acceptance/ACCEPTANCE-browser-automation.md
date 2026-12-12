# EduLog 0.1.0 acceptance: browser checks that replace manual steps

Date: 2026-12-11

Earlier acceptance records left side-loading, native 200% zoom, keyboard-only use, short viewports, service-worker restarts and the ~600-report load to a person. These now run in CI on every extension pull request, in the `acceptance` job of `.github/workflows/extension-release.yml`. A release waits for that job to pass.

## What runs

`extension/tests/browser/acceptance-browser-check.mjs` loads the unpacked extension into a persistent profile in Playwright's Chromium (the Chrome stand-in, because branded Chrome refuses `--load-extension`) and in Microsoft Edge. The teaching site is routed to de-identified fixtures (`real-class.html`, and a 600-row history page generated from `history.html`). A local server stands in for the EduLog API. Nothing reaches the live site or a deployed API, and no form is submitted.

| Item that was manual | How it is checked now |
|---|---|
| Side-load | The unpacked extension loads. The worker starts with a valid ID, the manifest is MV3 with the expected version, the popup reports `connected` against the stand-in API, the content script injects the toolbar on the class page, and the source page has no extension storage. |
| Native 200% zoom | `chrome.tabs.setZoom(tab, 2)`, the browser's own zoom, not a CSS or DPR stand-in. On the popup page (a 720px window lays out at 360 CSS px), the class page and the workspace: no sideways page scroll, no control cut off at the right edge, and the EduLog toolbar stays inside the viewport. |
| Keyboard-only use | Tab alone walks the popup, the class page with its toolbar, the workspace and the reopened 600-report import view. Every stop must be visible, show a focus ring (outline or box shadow) and sit inside the viewport once focused. The walk must come back round (no trap) and reach 同步本班. Removing focus styles makes this check fail. |
| Short viewports | The workspace and the class page at 1440×480 and 1024×400: no sideways scroll, every control reachable by Tab and scrolled into view, and the toolbar above the fold. |
| Service-worker restart | DevTools stops the extension's worker (`ServiceWorker.stopWorker`, as Chrome does after 30 s idle). The check waits until the worker reports `stopped`, then sends a message and waits until it reports `running` again. The installation ID, UI preferences, the paired connection and a saved work all survive. A browser restart on the same profile keeps the installation ID. |
| ~600 reports | The real content script reads one admission's 600-row history page in about 2–3 s (limit 15 s). The records are saved as one import work through the real IndexedDB work store (about 25 ms), listed in the work log and reopened from the keyboard into the import view with all 600 source records (about 0.2 s, limit 10 s). |

Screenshots of each step are uploaded as the `extension-acceptance-chrome` and `extension-acceptance-msedge` artifacts.

The same job runs `capability-probe-browser-check.mjs`. It holds the evidence for the two capabilities that stay off. See "停用能力的樣本證據" in `docs/deployment/extension-workspace.md`.

Run locally from the repository root:

```text
npm ci --ignore-scripts
./node_modules/.bin/playwright install chromium msedge
EXTENSION_BROWSERS=chromium,msedge npm --prefix extension run test:acceptance
node extension/tests/browser/capability-probe-browser-check.mjs
```

The synthetic page suites in `extension/tests/browser` keep running in the `browsers` job, and the packaged ZIP keeps loading in the `quality` job.

## Still manual

These need a real account, a second device or the store. Fixtures cannot stand in for them.

- [ ] **Real-site read and write.** Side-load the release ZIP in Chrome, sign in to the teaching site with an approved test class, sync that class and a ~600-report student, then pre-fill one report and submit it by hand. Check that the source DOM, Turbo navigation and native field linkage still match the fixtures.
- [ ] **Edge on a desktop.** In a real Edge window, open the toolbar popup and the side panel, and check their docking, sizing and scrollbars. Edge layout inside pages is already covered by the CI checks.
- [ ] **Cross-device resume.** Start an import on one computer, stop it after one batch, and continue it from the work log on another computer signed in to the same EduLog account.
- [ ] **Chrome Web Store first submission.** Make the first store upload by hand, review the listing and the permission justifications, and record the item ID in `CWS_*_EXTENSION_ID`. Later versions go through the `store` job.

Record the date, browser version and result of each item here or in the release notes when it is done.
