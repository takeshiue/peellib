# peellib

**English** · [日本語](README.ja.md)

Use Peellib to build a photo album, comic reader, or product catalog where readers drag a corner to turn the page like paper.

Peel turns to another page. Flip turns over one object, such as a postcard or a business card. Both work with ordinary HTML.

[Peellib 0.6.0 specification](SPECIFICATION.md) · [Peel](SPECIFICATION.md#peel) · [Flip](SPECIFICATION.md#flip) · [日本語版](SPECIFICATION.ja.md)

[Live demos](https://takeshiue.github.io/peellib/docs/pages-preview-en.html) · [Minimal HTML](#example-1-minimal-setup) · [For AI coding assistants](#for-ai-coding-assistants) · [Installation](#installation) · [API reference](#api-reference) · [Hooks](#hooks) · [Browsers](#browsers) · [Changelog](#changelog)

## Example 1 Minimal setup

For local use, follow the [working example](SPECIFICATION.md#a-working-example) with the included CSS and JS. The jsDelivr example below requires version 0.6.0 on npm. Save it as `demo.html` and open it online. Tap or drag the top-right corner to turn the page, then the bottom-left corner to go back. Replace the contents of the two `article` elements with your photos or text.

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Peellib</title>
  <!-- Load Peellib from jsDelivr so this file works without a local installation. -->
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/peellib@0.6.0/src/peellib.css">
  <style>
    body { background: #eff1f6; }
    #book { max-width: 480px; margin: 32px auto; }
    #book > article { min-height: 240px; padding: 40px; background: white; }
  </style>
</head>
<body>
  <div id="book">
    <article data-peellib-page>First page</article>
    <article data-peellib-page>Second page</article>
  </div>
  <script src="https://cdn.jsdelivr.net/npm/peellib@0.6.0/src/peellib.js"></script>
  <script>
    const reader = Peellib.mount(document.getElementById("book"), {
      orime: { label: "Peel" },
      kaeshi: { label: "Back" }
    });
  </script>
</body>
</html>
```

## For AI coding assistants

Choose the mode by what the reader sees after the turn. Keep the default for a sequence of pages. Use `mode: "flip"` for the two faces of a single object. See the [Peel and Flip specification](SPECIFICATION.md) for gestures, shared options, the API and working examples.

Example request

> Build a mobile-friendly photo flipbook with Peellib 0.6.0. Use my three photos in order, let readers drag a corner to turn each page, and show the page number. Return one HTML file that loads Peellib from jsDelivr.

- For a standalone HTML file, use the pinned jsDelivr URLs above. For an offline project, [serve the files locally](#installation). Keep the CSS and JS on the same version.
- Load the CSS and the classic browser script before calling `Peellib.mount(element, options)`. Pass a DOM element with at least two direct children marked `data-peellib-page` in reading order. The script exposes `window.Peellib`. The npm package has no ES module entry point.
- Keep the returned reader. If initialization returns `undefined`, check that the CSS loaded and the pages exist. Call `reader.refresh()` after adding, removing, or reordering pages and `reader.destroy()` before remounting.
- For a quiz or a product reveal, use two pages and `onTurnComplete`. For a [PDF catalog](#turn-pdf-pages), use `PeellibPdf.mount` with the PDF add-on and PDF.js.

## Installation

For self-hosting, use the `src/` folder from the 0.6.0 checkout or install the matching [npm package](https://www.npmjs.com/package/peellib) once published.

```sh
npm install peellib@0.6.0
```

Copy `src/` from the checkout or `node_modules/peellib/src/` from npm next to `demo.html`. In Example 1, change the stylesheet and script URLs to `./src/peellib.css` and `./src/peellib.js`. Keep `src/audio/` for the default paper sounds.

## Scope

| Peellib provides | Your site provides |
| --- | --- |
| In-place turns between HTML panels with images, text, and tables | The HTML in reading order and CSS for panel dimensions |
| A forward corner (Orime) and a return corner (Kaeshi) | Optional corner positions, timing, and sound |
| Callbacks for turns and page changes | Actions such as updating a page counter |

In Peel mode, the folded back can show a projection of text and images. It does not preserve arbitrary HTML layouts or working form controls. The panels themselves can contain forms. Your site handles fetching, routing, and data storage.

## Flip a two-sided card

Peel reveals the next page. Flip turns one object over. Try the [four Flip examples](site/flip.html?lang=en) with this checkout’s `src/peellib.css` and `src/peellib.js`. Flip requires version 0.6.0 or later.

```html
<div id="card">
  <div data-peellib-page>Picture</div>
  <div data-peellib-page>Wish you were here!</div>
</div>
<script>
  const card = Peellib.mount(document.getElementById("card"), {
    mode: "flip", material: "cardstock"
  });
</script>
```

Give both faces the same dimensions in CSS. Tap or drag the bottom-right corner to see the back and the bottom-left corner to return. Release before halfway to cancel. `cardstock` rotates the whole card around its vertical centre. Omit `material` for a fold in thin paper.

Use `card.flip()` to toggle sides, or `card.flip({ immediate: true })` to skip the animation. `card.index` is 0 for the front and 1 for the back. Both faces keep their original DOM nodes, including form values and event listeners. Flip uses the second face as its back and ignores projected content and `wrapAround`.

Flip requires exactly two direct children marked `data-peellib-page`. An invalid count triggers `peellib:error` with reason `invalid-face-count`. In that case `mount()` returns `undefined`, or `refresh()` removes the existing controls and restores the HTML.

## Example 2 Set the turn time and sounds

Replace the contents of the last `<script>` in Example 1. Supply your own sounds under the filenames shown in an `audio/` directory next to the HTML file.

```js
Peellib.mount(document.querySelector("#book"), {
  orime: {
    durationMs: 1560,
    sound: "./audio/drum-roll.wav",
    completeSound: "./audio/winner.wav",
  },
});
```

Clicking or tapping turns the page in 1.56 seconds. Use `settleMs` to set the time from releasing a drag to the end of the turn. `sound` plays during the turn, and `completeSound` plays when the turn finishes.

## Example 3 Show the page number

Add `<output id="page-number"></output>` below `#book` in Example 1 and replace the contents of the last `<script>`. Read `reader.index` for the initial display and use the hook's `to` value after a move.

```js
const pageNumber = document.querySelector("#page-number");
const reader = Peellib.mount(document.querySelector("#book"), {
  onPageChange({ to }) {
    showPageNumber(to);
  },
});

function showPageNumber(index) {
  pageNumber.textContent = `${index + 1} / ${reader.pageCount}`;
}

if (reader) showPageNumber(reader.index);
```

## Example 4: Previous, page number, and next

```js
Peellib.mount(document.querySelector("#book"), {
  controls: ["previous", "pageStatus", "next"],
});
```

Pass an array to choose generated controls or an object such as `{ previous: "#back", next: "#next", pageStatus: "#position" }` to bind your own elements. Use HTML and CSS to control their layout and appearance.

## Turn PDF pages

```html
<link rel="stylesheet" href="src/peellib.css">
<link rel="stylesheet" href="src/peellib-pdf.css">
<div id="catalog"></div>
<script src="src/peellib.js"></script>
<script src="src/peellib-pdf.js"></script>
<script>
  PeellibPdf.mount("#catalog", {
    source: "./catalog.pdf",
    pdfjsBaseUrl: "/assets/pdfjs/",
  });
</script>
```

- Host PDF.js on the same origin. This add-on was tested with **6.5.438**. Keep the matching `build/`, `cmaps/`, `standard_fonts/`, `wasm/`, and `iccs/` directories and licenses from `pdfjs-dist` together at a fixed path that visitors cannot write to and that has no external redirects. Your application provides and updates PDF.js. [PDF.js setup](https://mozilla.github.io/pdf.js/getting_started/)
- The only supported external location is `https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/`. The main module, worker, character maps (CMaps), and standard fonts must pass SHA-384 verification before use. CDN mode disables Wasm and external ICC profiles, which may limit image and color support. Use same-origin hosting if your CSP restricts scripts loaded from Blob URLs.
- Some resources load during page rendering. If verification fails after initialization, the viewer stops displaying the document and reports the error on screen and through `peellib:error`. Call `viewer.load(source)` to reopen it once the resources are available again.
- If the page-turn effect fails, the viewer keeps the current page and switches to direct navigation. Previous, next, and zoom controls remain available.
- PDFs must be **at most 50 MiB (52,428,800 bytes) and 500 pages**. URL sources are downloaded in full with a size check before opening. Cross-origin PDF sources require CORS permission. On failure, `ready` and `load()` resolve to `false` and the viewer and `peellib:error` use fixed messages.
- Default controls are `fitPage`, `fitWidth`, `zoomIn`, `zoomOut`, `previous`, `pageStatus`, and `next`. Pass an array to choose controls, an object to bind your own, or an empty array to omit the generated controls. Set `numberedShortcuts: true` for the number keys.
- Set `sound: true` to play the paper cues. For a sound switch, pass a `navigation` element containing a `data-peellib-sound` checkbox.
- `viewer.ready` resolves to a boolean for PDF initialization. Use `viewer.load(file)` to open a selected PDF and `viewer.destroy()` to clean up. Serve the URL-based example over HTTP(S).

[PDF demo HTML](site/pdf-peel.html) · [Alder Bay sample PDF](site/pdf-peel-sample.pdf). The ten-page English guide includes original text and illustrations and carries its MIT license inside the PDF.

## API reference

### Initialization and controller

Call `Peellib.mount(element, options?)` with the panels' parent element. It returns a controller on success or `undefined` if it cannot mount. To mount the same parent with new options, call `reader.destroy()` first.

| API | Behavior |
| --- | --- |
| `reader.index` | Read-only, zero-based index of the committed page. Starts at `0` for the first panel and retains its original value until a turn commits. |
| `reader.pageCount` | Read-only page count from initialization or the latest `refresh()`. |
| `reader.refresh()` | Re-read direct children marked with `data-peellib-page` and update the position and controls. |
| `reader.goTo(index, { immediate, returning }?)` | Move to `index`. For example, `goTo(1)` goes to the second panel. Set `immediate: true` for a direct switch or `returning: true` to use the return direction. |
| `reader.flip({ immediate }?)` | Flip only. Toggle between front and back. Omit the argument to animate. |
| `reader.setWrapAround(enabled)` | Peel only. Enable or disable wrapping between the first and last pages. |
| `reader.destroy()` | Remove controls, sound, and observers and restore page attributes. Pages you added or removed stay that way. |

`Peellib.attach(options)` is the lower-level API for existing integrations with their own corner controls. Use `mount()` for the public hooks, completion sounds, and multiple-corner setup documented here.

With `attach()`, call `refresh()` after editing the supplied `pages` array in place, or `refresh(newPages)` to switch to another array. Subsequent calls to `refresh()` read the most recently supplied array. Duplicate elements or non-element entries throw a `TypeError` before the display changes.

### Adding, removing, and reordering pages

Replace the contents of the last `<script>` in Example 1 with this code. Call `refresh()` once after a batch of DOM changes. The second page stays visible and the top-right corner now turns to the third page.

```js
const book = document.querySelector("#book");
const reader = Peellib.mount(book, { sound: false });
if (reader) {
  reader.goTo(1, { immediate: true });
  const page = document.createElement("article");
  page.dataset.peellibPage = "";
  page.textContent = "Third page";
  book.append(page);
  reader.refresh(); // index = 1, pageCount = 3
}
```

- The same element stays visible even if its index changes. If removed, the next surviving page in the old order takes its place, falling back to the nearest previous page. If all elements are replaced, the old index is clamped to the new range.
- In Peel mode, initial `mount()` requires at least two pages. After a refresh, a single page stays visible. With no pages, `index` is `-1` and the status is blank. In both cases corners are hidden and previous/next buttons are disabled even when wrapping is enabled. Add pages and call `refresh()` again to resume.
- Edit only the page elements. The parent also contains controls and shadow layers. Pages that leave the set regain their original `hidden` and `inert` attributes.
- Focus returns to the parent if the focused page is removed or if the focused corner or navigation button becomes unavailable with zero or one page left.
- With navigation enabled, a refresh that changes the displayed page updates the URL hash without adding a history entry. If the destination has no navigation link, the old page hash is cleared. Unrelated hashes are preserved.
- Refreshing does not fire `onPageChange`. Update custom counters using `reader.index` and `reader.pageCount` after the call. Built-in status displays update automatically.

### Forward corner (Orime) and return corner (Kaeshi)

A forward corner goes to the next page and uses the `orime` option. A return corner goes to the previous page and uses `kaeshi`. Corners in the same direction share their settings. The defaults below apply to Peel. In Flip, the forward corner starts at the bottom right, the return corner mirrors it horizontally, size is 72 px, and both durations are 660 ms. Flip uses Back / Front for English and 裏へ / 表へ otherwise. Rigid cards hide the arrow by default.

| Option | Values and behavior | Default |
| --- | --- | --- |
| `corner` / `corners` | `top-left`, `top-right`, `bottom-left`, or `bottom-right`. Use `corner` for one position or `corners` for several. `corners` takes precedence. | `"top-right"` for Orime. `"auto"` for Kaeshi, diagonally opposite each Orime. |
| `size` | A number or string in CSS px, or a percentage of the shorter side. Capped at half the shorter side. | `"10%"` |
| `label` / `arrow` | Label text and arrow visibility. Use `label: ""` and `arrow: true` for an arrow-only corner. | `"めくる"` for Orime, `"貼り戻す"` for Kaeshi, and `true` for arrows. |
| `font` / `fontSize` / `textColor` | Font family, font size in CSS px, and CSS text color. | `"system-ui, sans-serif"` / `13` / `"#52625c"` |
| `durationMs` | Turn duration for a click, tap, key press, or regular `goTo()`. `0` switches immediately. | [Material defaults](#material-defaults) |
| `settleMs` / `cancelMs` | Time after drag release to complete or cancel, in ms. | `240` / `160` |
| `sound` | Audio during a turn. Use `true` for the default sound, `false` for silence, or an audio URL. | Follows the global sound setting. |
| `completeSound` | Completion audio URL. Can be set separately for Orime and Kaeshi. | `false` |

A corner position can appear only once across `orime` and `kaeshi`. Duplicate positions within one direction also prevent initialization. A `corners` array must contain one to four valid positions. An invalid single `corner` falls back to its default.

The matching corner is the diagonally opposite corner, a corner at the same height, or the first configured corner, in that order. Programmatic navigation uses the first configured corner for its direction.

### Page options

| Option | Behavior |
| --- | --- |
| `mode` | `"peel"` (default) advances through pages. `"flip"` turns over one two-sided object. |
| `badge` | Optional [card badge](SPECIFICATION.md#optional-card-badge) for rigid Flip. Both faces share the background, opacity, border, padding, shadow and visibility. |
| `material` | `thinPaper` (default), `cardstock`, `sticker`, or `cottonBroadcloth`. |
| `wrapAround` | Set `true` to join the first and last pages. Defaults to `false`. |
| `navigation` | Optional element containing links (`href="#id"`) that match target page IDs, a page counter (`data-peellib-status`), or a sound checkbox (`data-peellib-sound`). Peellib keeps these controls in sync. |
| `controls` | Select `previous`, `pageStatus` and `next` in an array, or pass a map of existing controls. Omit for corners alone. |
| `buttonTurn` | Use `"immediate"` to skip the animation when pressing previous or next. |
| `backing` | Set `mode` to `none` (no show-through), `front` (front of the sheet), `next` (next page), or `custom` (dedicated backing). Set `color`, `image`, `textColor`, or `content`. Custom element content is projected as text and up to eight images. |
| `showThrough` / `backing.opacity` | Show-through opacity from 0 to 1. `backing.opacity` takes precedence. Without an explicit mode, a positive opacity selects `front` and zero selects `none`. |
| `shadows` | Set `castShadow`, `selfShadow`, or `contactShadow` to `false` or `{ opacity, width }`. Contact shadow also accepts `height`. All three are enabled by default. |
| `edge` / `edgeColor` / `drape` / `lighting` | Edge thickness in CSS px, edge color, sag, and fold lighting. `lighting` accepts `{ highlight, spread }`. |
| `sound` / `audioBase` | Global sound setting and the default audio directory. Sound starts enabled. Default audio is in `audio/` next to the library script. |

If the URL hash matches a page `id` at initialization, Peellib opens that page. With navigation supplied, it follows browser history and adds a hash to history when moving to a page with a matching navigation link.

#### Material defaults

These turn times and shadows apply to Peel. Flip uses the second face, ignores projection, drape and the three Peel shadows, and treats only `cardstock` as rigid.

| Material | `durationMs` (Orime / Kaeshi) | Show-through | `edge` / `drape` (CSS px) | Back color / edge color | Light `highlight` / `spread` (CSS px) |
| --- | --- | --- | --- | --- | --- |
| `thinPaper` | 360 / 300 | `front`, 0.18 | 0.5 / 0 | `#f8f1e1` / `#c4b8a5` | 20 / 41 |
| `cardstock` | 440 / 360 | `none`, 0 | 3 / 0 | `#e7d8c2` / `#8c755a` | 38 / 89 |
| `sticker` | 300 / 240 | `none`, 0 | 1 / 0 | `#e3e7e0` / `#969b91` | 23 / 28 |
| `cottonBroadcloth` | 400 / 320 | `none`, 0 | 1 / 22 | `#e2ddc3` / `#8c8b70` | 39 / 83 |

| Material | `castShadow` (next-page shadow) | `selfShadow` (fold shading) | `contactShadow` (tip shadow) |
| --- | --- | --- | --- |
| `thinPaper` | 0.44 / 19 | 0.36 / 18 | 0.46 / 23 / 5 |
| `cardstock` | 0.59 / 29 | 0.54 / 37 | 0.62 / 37 / 8 |
| `sticker` | 0.57 / 16 | 0.49 / 20 | 0.55 / 31 / 6 |
| `cottonBroadcloth` | 0.48 / 27 | 0.36 / 42 | 0.43 / 36 / 9 |

Shadow values are `opacity`, `width`, and, for contact shadow, `height`. Width and height are in CSS px.

### Hooks

Pass hooks as functions in the second argument to `mount()`. Use `onPageChange` to keep a page counter in sync. Use `onTurnComplete` for work that should run only after a turn completes.

Corner actions and a regular `goTo(index)` follow the turn lifecycle. Navigation links, browser history, and `goTo(index, { immediate: true })` are direct moves.

| Hook | When it runs |
| --- | --- |
| `onTurnStart(info)` | A corner action or regular `goTo()` starts a turn. A drag starts once it moves at least 7 CSS px in the peel direction and the fold begins drawing. |
| `onPageChange(info)` | The visible panel has changed and `reader.index`, focus, corner controls, and navigation have been updated. |
| `onTurnComplete(info)` | A turn commits its destination panel. |
| `onTurnCancel(info)` | A started turn is cancelled after its fold and in-motion audio are cleared. |

#### Callback order by operation

| Operation | `animated` | Callbacks |
| --- | --- | --- |
| A corner action or regular `goTo(index)` completes a drawn turn | `true` | `onTurnStart` → `onPageChange` → `onTurnComplete` |
| Reduced motion or `durationMs: 0` completes a turn instantly | `false` | `onTurnStart` → `onPageChange` → `onTurnComplete` |
| A turn is cancelled | `true` | `onTurnStart` → `onTurnCancel` |
| A direct move displays a different page | `false` | `onPageChange` |
| Initial display, out-of-range or non-integer index, or same-page request | — | No new move callback |

With reduced motion (`prefers-reduced-motion`), dragging also skips the fold drawing. Every started turn emits exactly one completion or cancellation hook.

#### Callback payload

| Field | Type and meaning |
| --- | --- |
| `from`, `to` | Zero-based integers for the source and destination. For cancellation, `to` is the intended destination. |
| `direction` | Either `"forward"` or `"back"`. |
| `animated` | Boolean. `true` for a drawn fold and `false` for an instant switch. |
| `reason` | Cancellation reason, available only in `onTurnCancel`. |

| Operation | How `direction` is set |
| --- | --- |
| Corner action | Orime uses `"forward"` and Kaeshi uses `"back"`, including when wrapping. |
| Regular `goTo()` with `returning` specified | `true` uses `"back"` and `false` uses `"forward"`. |
| Direct move, or `goTo()` without `returning` | `"forward"` when `to > from`, `"back"` otherwise. |

#### Cancellation reasons

| `reason` | Condition |
| --- | --- |
| `threshold` | The drag was released before reaching the commit distance. |
| `pointer-cancel` | Pointer input was cancelled or pointer capture was lost. |
| `resize` | The window was resized during the drag. |
| `superseded` | Another valid navigation request interrupted the turn. This includes calling `goTo()` with the current page. |
| `refresh` | `reader.refresh()` cancelled the active turn and updated the pages. |
| `destroy` | `reader.destroy()` stopped the active turn. |
| `render-error` | Rendering failed and interrupted the turn. |

A window resize during an animation that is about to commit completes the turn immediately.

#### Calling the controller from a hook

- A `goTo()` request runs after the current notification sequence. The last valid request in that sequence wins.
- Calls to `refresh()` and `destroy()` also wait. Priority is `destroy()`, then `refresh()`, then `goTo()`. Lower-priority requests are discarded.
- Hook return values are ignored. Synchronous exceptions emit an [error event](#error-event) and remaining processing continues.

### Audio playback

- Custom audio URLs resolve against the HTML document's base URL. Use `audioBase` to change the directory for the default audio.
- In-motion audio adjusts its playback speed to the turn. Completion audio plays once at its original speed after the destination is visible, including after an instant turn.
- Initial display, direct navigation, and cancellation skip completion audio. A new turn on the same instance, muting, or destroying the instance stops a playing cue.
- Completion audio follows the navigation sound checkbox when present and the global `sound` option otherwise. A failed cue does not prevent the page switch or callbacks.

### Error event

Register a listener for `peellib:error` directly on the panels' parent. Register it before `mount()` to receive initialization errors.

| Initialization outcome | Return value | `detail.phase` |
| --- | --- | --- |
| A new instance mounts | Controller | — |
| Target missing, already mounted, required features or CSS missing, or fewer than two panels in Peel | `undefined` | No event |
| Flip with a face count other than two | `undefined` | `"configuration"` |
| Invalid `controls`, invalid `corners` or duplicate positions | `undefined` | `"configuration"` |
| Mounting fails while setting up the instance | `undefined` | `"mount"` |

| `detail` | Meaning |
| --- | --- |
| `phase` | Where the error occurred. In addition to the values above, a synchronous hook exception reports `"hook"` and a fold rendering failure reports `"render"`. |
| `reason` | For `"configuration"`, `"invalid-corners"`, `"duplicate-corner"`, `"invalid-controls"` or `"invalid-face-count"`. |
| `count` | Number of marked children for `"invalid-face-count"`. |
| `corner` | The duplicate position, if applicable. |
| `hook` | For `"hook"`, the name of the hook that threw. |

Hook and render errors omit the original exception object.

## Keyboard controls

| Focus | Action |
| --- | --- |
| Forward or return corner | Use `Tab` to focus the corner and `Enter` or `Space` to activate it. |
| Corner or navigation link | Use the left arrow to go back and the right arrow to go forward. |
| Navigation page link | Use `Enter` to display the target page directly. |

With wrapping disabled, unavailable corners are hidden at the beginning and end. When a focused corner becomes hidden, focus moves to an available corner.

## Browsers

Mounting requires JavaScript, Pointer Events, `AbortController`, CSS `clip-path: polygon()`, and `peellib.css`. Without `ResizeObserver`, the corners resize when the window resizes. When JavaScript is disabled or mounting fails, the original HTML remains readable.

| Test environment | Verified behavior |
| --- | --- |
| Chrome 158 and Edge 158 on Windows | Keyboard controls, drag, next-page show-through, and the JavaScript-disabled fallback. |
| Firefox 161.0.1 on Windows | Click turns and completion sounds in all three reveal demos, plus return and drum roll in the lottery demo. |
| Android-sized viewport and touch | Emulated in Chrome on Windows. Android hardware and Safari have not been tested. |

## Changelog

- **0.6.0** — Adds Flip for flexible sheets and rigid cards with two live HTML faces. Existing calls keep the default Peel behavior.

- **0.5.4** — Made English the default README. Added a Japanese edition, a quick start for AI coding assistants, and short examples you can copy from the live demos. The library files are unchanged.
- **0.5.3** — Verified CDN character maps and standard fonts and kept PDF navigation and zoom working after a page-turn rendering error.
- **0.5.2** — Restricted PDF.js origins, checked CDN module integrity, limited PDF sizes and page counts, and removed internal details from load errors.
- **0.5.1** — Fixed focus and URL history during refresh and preserved the current page when editing the `attach()` array in place.
- **0.5.0** — Added `reader.refresh()` to preserve the current position after adding, removing, or reordering HTML pages.
- **0.4.0** — Added previous/next controls and page status bindings for HTML, plus the PDF add-on and sample.
- **0.3.1** — Added npm packaging and installation instructions.
- **0.3.0** — Added turn hooks, completion sounds, current page index, and page count. Added lottery, product, and quiz reveals to the Pages demos. Changed the library license to MIT.
- **0.2.0** — Added multiple forward and return corners.
- **0.1.0** — Initial version.

Starting with version 0.3.0, the library and its bundled standard sounds (`src/audio/`) are distributed under the [MIT License](LICENSE).
