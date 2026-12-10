# SPE Uploader

A Manifest V3 browser extension that uploads files exported from Steam Profile Enhancer to Steam, one by one, in profile order.

| File | Runs on | Job |
|---|---|---|
| `bridge.js` | the SPE site (GitHub Pages, localhost) | receives jobs from the page via `window.postMessage` and hands them to the background |
| `background.js` | extension service worker / event page | stores the queue in IndexedDB; tracks which file is next |
| `steam.js` | `steamcommunity.com/sharedfiles/edititem/*` and `filedetails/*` | attaches the next file, sets the title and hidden upload settings, shows a progress panel; after Steam shows the new item (matched by title) moves to the next file |
| `popup.*` | toolbar popup | queue status, retry or clear, options |
| `shared.js` | all of the above | upload URL and the hidden-field values per mode |
| `manifest.json` / `manifest.firefox.json` | | Chrome manifest (service worker); the Firefox overlay swaps in an event-page background and the gecko id |

`background.js` also answers `net:get` from the site: a logged-out (`credentials: "omit"`) GET of a public profile page (`steamcommunity.com/id|profiles/<name>`) or the Points Shop query API, and nothing else. That's how profile import and the Backgrounds browser work without a proxy.

It never ticks Steam's agreement for you. "Press Save for me" is off by default and waits until you tick it.

Upload modes (`shared.js`):

- **artwork**: the page as Steam serves it.
- **artwork-long**: `image_width=1000`, `image_height=1`, so tall images aren't cropped.
- **workshop**: `consumer_app_id=480`, `file_type=0`, `visibility=0`.
- **screenshot**: `file_type=5` with the long-image values.

Since 2 December 2026 Steam reportedly ignores the workshop and screenshot values (everything from the upload page is saved as Artwork). Those modes are marked `locked` and the panel warns before you save.

The build packs this folder into `public/downloads/spe-uploader-chrome.zip` and `spe-uploader-firefox.zip` (`npm run pack:extension`). `tests/e2e/extension.spec.ts` loads it in Chromium and runs a queue against a mock of Steam's upload page.
