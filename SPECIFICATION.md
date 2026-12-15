# Peellib 0.6.0 — Peel and Flip specification

English specification · 15 December 2026 · [日本語版](SPECIFICATION.ja.md)

**What should the reader see after turning the corner?** In an album, the next photograph is on a new page. On a postcard, the message is on the back of the same card.

| Choose | What you supply | Smallest call |
| --- | --- | --- |
| **Peel** · turn a page | Two or more pages in reading order | `Peellib.mount(book)` |
| **Flip** · turn an object over | Exactly two faces, front then back | `Peellib.mount(book, { mode: "flip" })` |

Peel is the default. Existing two-page books keep working. Flip is the addition in 0.6.0. Use `mode` to choose the action and `material` to choose how the sheet moves. Both accept your own HTML, images and text.

[Setup](#a-working-example) · [Gestures](#what-the-reader-can-do) · [Peel](#peel) · [Flip](#flip) · [Corners and sound](#shared-settings) · [Navigation](#navigation) · [Controller](#controller-and-events) · [Errors](#failure-and-recovery) · [Materials](#material-defaults) · [PDF and integrations](#pdf-and-integrations)

## A working example

Put `index.html` next to the `src/` directory from this version. Load the matching stylesheet and classic script once. Wait for the CSS to apply and the markup to exist. No build step is required.

```html
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Two views</title>
<link rel="stylesheet" href="./src/peellib.css">
<style>
  #book { max-width: 460px; margin: 2rem auto; }
  #book > article { box-sizing: border-box; min-height: 240px; padding: 52px 32px; }
</style>
<div id="book">
  <article data-peellib-page>The harbour at dawn</article>
  <article data-peellib-page>I’m on the six o’clock boat to your town.</article>
</div>
<script src="./src/peellib.js"></script>
<script>
  const book = document.getElementById("book");
  const reader = Peellib.mount(book, {
    sound: false,
    orime: { label: "Next" },
    kaeshi: { label: "Back" }
  });
</script>
</html>
```

Tap the upper right to read the message, then the lower left to return. To use the very same HTML as a stiff postcard, **replace the last script's contents** with this example. The lower right now turns to the back and the lower left returns to the front.

```js
const book = document.getElementById("book");
const reader = Peellib.mount(book, {
  mode: "flip",
  material: "cardstock",
  sound: false
});
```

Pass a DOM element to `Peellib.mount(element, options?)`. It returns a controller, or `undefined` if initialization fails. Use one dedicated parent per reader. Mark each direct child with `data-peellib-page`. Keep shared headings, counters and navigation outside that parent so they don't add grid rows. Align the page sizes with CSS and leave the corners clear. Peellib manages `hidden` and `inert`.

The rule `.peellib-mounted > [data-peellib-page]` resets the border and background. It takes precedence over a single class selector. Set `--peellib-paper` on the parent for the paper color. Use an inner element for borders or background images. Generated Previous and Next buttons, the Page navigation accessibility label and PDF controls also follow the closest language setting. English language tags use English. The fallback is Japanese.

Each example below uses this same parent. Replace the last script to try a new setup, or call `reader.destroy()` before mounting again. Use a separate parent and variable names for a second reader.

## What the reader can do

| Default | Peel | Flip |
| --- | --- | --- |
| Forward corner, `orime` | Top right | Bottom right |
| Return corner, `kaeshi` | Diagonally opposite | Opposite side at the same height |
| Corner size | 10% of the shorter side | 72 CSS pixels |
| Tap duration, forward / return | 360 / 300 ms for thin paper | 660 / 660 ms |
| Drag release | Commit after moving inward at least 24% of the width, capped at 105 CSS pixels | Commit at 50% of the turn or more |

Tap a visible corner or drag it inward. Release before the threshold to return to the starting view. Flip measures progress as `min(1, hypot(dx / width, dy / height) / 0.85)`, using only inward distances from the pointer's starting point. Dragging straight across 42.5% of the width reaches the halfway point. A drag begins at 7 CSS pixels of inward movement. Pointer cancellation aborts the turn.

A tap anywhere on the artwork is optional behavior implemented by a site. The library binds the corners. Tab to a corner and press Enter or Space, or use the left and right arrow keys on a corner or a linked navigation anchor. With reduced motion enabled, use a tap or the keyboard for an instant turn. The library skips the drag animation.

## Peel

Use `mode: "peel"` or omit it. The reader moves through separate pages in DOM order. A lifted corner can carry a faint image while the destination appears underneath. After the turn, only the destination page remains.

### A third page and a return to the start

To try a three-page album, add one page, call `refresh()` and press the next button three times. The last turn returns to the first photograph. Omit `wrapAround: true` to stop on the last page.

```js
const book = document.getElementById("book");
const reader = Peellib.mount(book, {
  mode: "peel",
  wrapAround: true,
  backing: { mode: "next", opacity: 0.2 },
  controls: ["previous", "pageStatus", "next"],
  sound: false
});
if (reader) {
  const page = document.createElement("article");
  page.dataset.peellibPage = "";
  page.textContent = "The harbour from the lighthouse";
  book.append(page);
  reader.refresh();
}
```

### The image on a fold

Set `backing.mode` to choose what appears on the moving fold. For example, `backing: { mode: "custom", content: "AT-024" }` puts a catalogue number on the fold without adding a page.

| Mode | What appears during a forward turn |
| --- | --- |
| `"front"` | An impression of the sheet being lifted. Thin paper defaults to this at opacity `0.18`. |
| `"next"` | An impression of the page underneath. The reader can glimpse the next picture before finishing the turn. |
| `"none"` | Only the backing surface. This is the default for the other three materials. |
| `"custom"` | `backing.content` as plain text or static content from an element. Omit it for an unprinted surface. |

- `backing.color` sets the base color, `backing.image` supplies a background image URL and `backing.textColor` sets the ink for custom text. The parent’s `--back-color` can supply the base color before the material default.
- For `"front"` and `"next"`, `backing.opacity` overrides `showThrough`. Values are clamped to 0–1. With either mode explicitly selected, opacity defaults to 0.18. With no mode selected, a positive opacity selects `"front"` and zero selects `"none"`.
- The impression is temporary and inert. Peellib scans up to 360 eligible text and image nodes in ordinary HTML. It uses visible text and up to 24 loaded images for a page impression, or text and up to 8 images for custom element content. Buttons, form fields, videos, iframes, SVG, canvas and their descendants are skipped. Wrapping a button in a `div` still leaves the button out.

### The fold and its shadows

- `edge` and `edgeColor` set the thickness in CSS px and the color of the edge. `drape` adds sag in CSS px. `lighting.highlight` and `lighting.spread` locate the highlight and the end of the light band in CSS px.
- `shadows.castShadow` falls on the page below, `shadows.selfShadow` shades the fold and `shadows.contactShadow` sits near the tip. All three are on. Pass `false` to hide one, or use `{ opacity, width }` to adjust it. Contact shadow also accepts `height`. See [material defaults](#material-defaults) for the numbers.

## Flip

Set `mode: "flip"`. The first marked child is the front at index 0. The second is the back at index 1. Write both in their normal reading direction. The turn uses the actual elements, so listeners and form values stay with their faces.

### A flexible sheet or a rigid card

For a flexible sheet, keep `material` at its default. For a postcard, set `material: "cardstock"` as in the [working example](#a-working-example). The card rotates around its vertical centre line. Only this material is rigid. `edge` and `edgeColor` style the rigid edge. `lighting` affects the crease on a flexible Flip.

Use `reader.flip()` to turn to the other face, or `reader.goTo(0)` to show the front. The automatic return corner moves horizontally to the opposite side. Flip ignores `wrapAround`, `backing` as a projection, `showThrough`, `drape` and the three Peel shadows. To put a message on the back, put it in the second child.

### Optional card badge

With `mode: "flip"` and `material: "cardstock"`, a rounded, off-white label marks the active corner. The optional `badge` object styles both sides. Other modes and materials ignore it. Use `orime` and `kaeshi` for each side’s `label`, `font`, `fontSize` and `textColor`. The button expands to fit the label and padding, up to the width of its parent.

```js
const book = document.getElementById("book");
const reader = Peellib.mount(book, {
  mode: "flip", material: "cardstock",
  sound: false,
  badge: { backgroundColor: "#000", opacity: 0.7, borderRadius: 12 },
  orime: { textColor: "#fff" },
  kaeshi: { textColor: "#fff" }
});
```

| Key | Value and default |
| --- | --- |
| `backgroundColor` | CSS color. Default `#fffef3ee`. For a translucent background with solid text, use a color with an alpha channel. |
| `opacity` | Number clamped to 0–1. Applies to the whole badge including text. Default `1`. |
| `borderColor` | CSS color for a 1px solid border. No border by default. |
| `borderRadius` | Nonnegative number in pixels or CSS radius. Default `1em`. |
| `padding` | Nonnegative number in pixels or CSS padding such as `"6px 12px"`. Default `.44em .72em`. |
| `shadow` | `true` keeps the default `0 1px 5px #21180830`, `false` removes it. A CSS box-shadow string sets a custom shadow. |
| `visible` | Boolean, default `true`. Set `false` to hide the badge. The corner still supports tapping, dragging and keyboard focus and keeps its accessible name. |

## Shared settings

Pass these settings in the second argument of `mount`. `mode` is case-sensitive. Only `"flip"` selects Flip. A misspelling such as `"Flip"` selects Peel. An unknown `material` falls back to `"thinPaper"`.

### Corner controls

Set `orime` and `kaeshi` to objects, for example `orime: { corner: "top-left", size: "18%", label: "Next" }`.

| Key | Type and behavior |
| --- | --- |
| `corner` | One of `"top-left"`, `"top-right"`, `"bottom-left"` or `"bottom-right"`. An invalid value falls back to the mode default. `kaeshi.corner` defaults to `"auto"`, paired with the forward corner as shown above. |
| `corners` | Optional array of one to four positions. Overrides `corner`. Every position must be distinct across both directions, including automatic return corners. |
| `size` | Number in CSS pixels or a string such as `"52px"` or `"15%"`. Percentages use the shorter side. Capped at half that side. The hit target is at least 48 CSS pixels. |
| `label` | With `lang="en"` or an English regional tag on the nearest language-bearing element, Peel uses Peel / Back and Flip uses Back / Front. Other pages use めくる / 貼り戻す and 裏へ / 表へ. |
| `arrow` | Boolean. Defaults to `false` for rigid Flip, `true` otherwise. |
| `font` / `fontSize` / `textColor` | Font family, size in CSS px and CSS text color. Defaults are `"system-ui, sans-serif"`, `13` and `"#52625c"`. |
| `durationMs` | Duration of a tap, click, key press or regular programmatic turn in ms. Use `0` for an instant turn. [Peel times vary by material](#material-defaults). Flip uses 660 ms each way. |
| `settleMs` / `cancelMs` | Milliseconds to settle or cancel after releasing a drag. Zero finishes immediately. Negative, nonnumeric or nonfinite values use the respective defaults. Defaults are `240` and `160`. |
| `sound` / `completeSound` | Set the motion cue and completion cue independently for each direction. |

With several corners, settings apply to the whole direction. When Peel pairs a moving corner with a return corner, it looks diagonally opposite first, then at the same height, then at the first configured position. Programmatic turns start at the first configured position for that direction. At a boundary the unused corner disappears. If it held focus, focus moves to an available corner.

### Sound

- `sound` defaults to `true` in both modes. Keep `paper-lift.wav` and `paper-laydown.wav` under `audio/` next to the script. To move them, set `audioBase` to a directory URL.
- For `orime.sound` or `kaeshi.sound`, use `true` for the default cue, `false` for silence or a URL for a custom cue. An explicit cue overrides global silence unless the sound checkbox is off. The player adjusts playback speed to the turn when possible.
- `completeSound` defaults to `false`. Supply a URL to play once after completion, including an instant turn. Initial display, direct moves and cancellations skip this cue. It follows the checkbox when present and the global sound setting otherwise. Another turn, muting or destruction stops a playing completion cue.
- Custom URLs resolve against the document base. Missing audio leaves the turn and callbacks working.
- Use trusted page HTML and trusted URLs for backing images, audio and PDF documents. External URLs make the reader’s browser contact the provider. Limit user choices to approved resources and assign user text with `textContent`.
- Image and sound options accept relative, HTTP(S), file and Blob URLs. Data URLs must match the use, with PNG, JPEG, WebP, GIF or AVIF for images and audio media types for sound. Use a directory URL for `audioBase`. URLs with embedded credentials are rejected. The site decides which providers to trust.

## Navigation

Both modes work with corners alone. For separate buttons, add `controls: ["previous", "pageStatus", "next"]`. Choose any subset in display order. The counter shows `1 / 2` for the first of two pages. Generated buttons read “← Previous” and “Next →” when the closest `lang` tag specifies English, and “← 前へ” and “次へ →” otherwise. For other labels, supply your own buttons.

| Option | Effect |
| --- | --- |
| `controls` | Omit it or use `[]` for no extra controls. An object such as `{ previous: "#prev", pageStatus: "#count", next: "#next" }` binds existing elements. Use elements or selectors matching exactly one element each. Supply separate buttons and a dedicated status element. |
| `buttonTurn` | Previous and next buttons turn normally by default. `"immediate"` makes these buttons switch directly. |
| `navigation` | Pass an element containing page links such as `<a href="#port">` matching a page with `id="port"`, a `data-peellib-status` counter or a `data-peellib-sound` checkbox. The library updates the active link, count and sound setting. |
| `wrapAround` | Defaults to `false`. In Peel, `true` connects the first and last pages in both directions. Flip always stops on its two faces. |

Initially a matching URL hash opens that page, otherwise the first page opens. With `navigation`, turns to linked pages add a history entry. Browser history and page links move directly. On a navigation link, press Enter to follow it, or use the left and right arrow keys to turn.

## Controller and events

| API | Behavior |
| --- | --- |
| `reader.index` | Read-only, zero-based index of the committed page. Starts at `0` for the first panel and retains its original value until a turn commits. |
| `reader.pageCount` | Read-only page count from initialization or the latest `refresh()`. |
| `reader.refresh()` | Re-read direct children marked with `data-peellib-page` and update the position and controls. |
| `reader.goTo(index, { immediate, returning }?)` | Move to `index`. For example, `goTo(1)` goes to the second panel. Set `immediate: true` for a direct switch or `returning: true` to use the return direction. |
| `reader.flip({ immediate }?)` | Flip only. Toggle between front and back. Omit the argument to animate. |
| `reader.setWrapAround(enabled)` | Enable or disable wrapping in Peel. Flip exposes the method but always keeps wrapping off. |
| `reader.destroy()` | Remove controls, sound, and observers and restore page attributes. Pages you added or removed stay that way. |

Indexes start at zero and change only when the view commits. Non-integer and out-of-range requests are ignored. Asking for the current page can stop a turn already in progress. A Peel controller has no `flip` method.

### When the pages change

Edit only marked children. Leave generated controls and layers in place. Call `reader.refresh()` once after a batch. A replacement face in Flip can be swapped in before that call.

- If the visible element survives, it stays visible at its new index. If removed, the next surviving page in the old order wins, then the nearest previous one. With all pages replaced, the old index is clamped to the new range.
- **Peel** can shrink to one or zero pages. Corners disappear and buttons are disabled. With no pages, `index` is `-1` and the counter is empty. Add pages and refresh to resume.
- **Flip** still requires two faces. Any other count at refresh emits `invalid-face-count` and destroys the instance. Restore the pair and mount again.
- Removed pages regain their original attributes. Focus returns to the parent if a focused page is removed or its control becomes unavailable with fewer than two pages. A changed linked page updates the hash without adding history. Unrelated hashes are preserved.
- Built-in counters refresh automatically. Read `index` and `pageCount` again for a custom counter. Initial display and refresh skip `onPageChange`.

### Notifications

Pass functions in the mount options. Use `onPageChange` for a counter and `onTurnComplete` for a response to a finished turn.

| Operation | Callbacks in order |
| --- | --- |
| Successful turn by corner, button, `goTo()` or `flip()` | `onTurnStart` → `onPageChange` → `onTurnComplete` |
| Turn cancelled after it starts | `onTurnStart` → `onTurnCancel` |
| Direct move to another view via link, history, `immediate: true` or an immediate button | `onPageChange` only |

Each receives `{ from, to, direction, animated }`. The first two are zero-based indexes. On cancellation, `to` is the intended destination. `direction` follows the corner, even when wrapping. For normal `goTo`, `returning: true` selects `"back"` and `false` selects `"forward"`. Direct moves and calls without a direction use `"forward"` for a higher index and `"back"` for a lower one.

A drawn turn sets `animated: true`. Direct moves set it to `false`. Reduced motion and `durationMs: 0` keep the full success sequence with `animated: false`. The new index is available in `onPageChange`.

`onTurnCancel` also receives `reason`. Early release is `"threshold"`, interrupted input is `"pointer-cancel"` and resizing during a drag is `"resize"`. A move, refresh, destruction or rendering failure gives `"superseded"`, `"refresh"`, `"destroy"` or `"render-error"` respectively. Resizing during a committing animation finishes it immediately.

Calls from hooks wait for the notification sequence. `destroy()` takes priority over `refresh()`, which takes priority over the last valid move. Return values are ignored. A synchronous exception reports an error and processing continues.

Calling `destroy()` during the start hook cancels that turn before playback or navigation. Destruction requested during cancellation prevents a replacement turn. If drawing fails at the start, there is no page change, completion or history entry. A zero-sized container still allows direct navigation without animation.

## Failure and recovery

Register a `peellib:error` listener directly on the parent before mounting if you need configuration diagnostics. A failed mount returns `undefined`. Check it before using the controller.

- No event fires for a missing or already mounted parent, fewer than two pages in Peel, unsupported browser features or CSS that has yet to apply. The browser must support Pointer Events, `AbortController` and polygon clipping. Peellib checks that the computed `--peellib-css-ready` on the parent is `1`. A link tag alone is insufficient. Retry after the stylesheet loads.
- In either mode, an invalid `corners` array or a duplicate position produces `detail.phase === "configuration"` with reason `"invalid-corners"` or `"duplicate-corner"`. The latter includes `detail.corner`.
- In Flip, any count other than two triggers `peellib:error` with `detail.phase === "configuration"`, `detail.reason === "invalid-face-count"` and `detail.count`. A failed refresh destroys the instance and restores the original page attributes. Restore two faces and mount again.
- For invalid or reused controls, `detail.phase` is `"configuration"` with `reason: "invalid-controls"` and a `message`. Check button types and selector matches.
- Setup failure reports `"mount"`. A synchronous callback failure reports `"hook"` and `detail.hook`. A rendering failure reports `"render"` and schedules cleanup. These events omit the original exception. Keep the original HTML readable as a fallback. Without `ResizeObserver`, corner sizes update on window resize.
- Other error phases include `sound-load`, `sound` and `sound-stop` for audio setup, playback and cleanup, `pointer` for pointer capture, `history` for browser history, `change` for display synchronization and `fold` for fold updates.

## Material defaults

Times are Peel forward / return in ms. Flip takes 660 ms each way for every material. In Flip, `cardstock` rotates rigidly and the other three bend. Lengths are in CSS px. The back, show-through, drape and three shadow settings apply to Peel.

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

## PDF and integrations

### PDF pages

The separate `PeellibPdf` viewer uses Peel. After the core CSS and JS, load `src/peellib-pdf.css` and `src/peellib-pdf.js`. Provide an empty `<div id="catalog"></div>` and serve the page over HTTP(S). For a local PDF.js installation, use `PeellibPdf.mount("#catalog", { source: "./catalog.pdf", pdfjsBaseUrl: "/assets/pdfjs/" })`.

- Serve the PDF.js distribution from the same origin, including `build/`, `cmaps/`, `standard_fonts/`, `wasm/` and `iccs/`. The viewer also accepts the pinned `https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/` base with integrity checks and without Wasm or external ICC profiles.
- A URL or File can hold up to 50 MiB and 500 pages. Cross-origin PDF URLs require CORS. `viewer.ready` and `viewer.load(source)` resolve to booleans. If page turning fails, direct navigation stays available. Use `viewer.destroy()` for cleanup.
- `controls` defaults to `fitPage`, `fitWidth`, `zoomIn`, `zoomOut`, `previous`, `pageStatus` and `next`. Use a subset, a binding object or `[]`. `numberedShortcuts: true` enables number keys. Read `index`, `pageCount` and `zoom`. Call `viewer.setBacking(mode)` with `"none"` (default), `"front"`, `"next"` or `"fiber"`.
- PDF sound defaults to off. Set `sound: true` to enable it. Pass a container with a `data-peellib-sound` checkbox as `navigation`. The initial setting determines the checkbox state. Later calls to `load()` keep the reader’s choice. `destroy()` restores the original check state.
- PDF `mount()` throws a synchronous `TypeError` for an invalid container, PDF.js base or controls and an `Error` for a duplicate mount or missing core. An invalid container selector can throw a browser syntax error. Wrap initialization in `try…catch`.
- If the document cannot be opened, `viewer.ready` or `viewer.load(source)` resolves to `false`. Listen for `peellib:error` on the container. When `detail.phase` is `pdf-load`, `detail.message` provides a user-facing explanation. A later failure to verify supporting data also triggers this event. Retry with `load()` after correcting the problem.
- Call `viewer.fitPage()`, `viewer.fitWidth()`, `viewer.zoomIn()`, `viewer.zoomOut()`, `viewer.previous()` and `viewer.next()` even without buttons. Use `buttonTurn: "immediate"` for direct previous and next navigation. Navigation while zoomed is always immediate.
- Invalid dimensions on the first page prevent opening. An individual rendering failure displays a message in that page. The pinned CDN uses Blob URLs for verified modules and workers. If your CSP restricts these, host PDF.js on your own origin and manage its updates and integrity.

### Existing integrations

`Peellib.attach(options)` is the lower-level API for existing integrations with their own corner controls. Use `mount()` for the public hooks, completion sounds, and multiple-corner setup documented here.

With `attach()`, call `refresh()` after editing the supplied `pages` array in place, or `refresh(newPages)` to switch to another array. Subsequent calls to `refresh()` read the most recently supplied array. Duplicate elements or non-element entries throw a `TypeError` before the display changes.

Advanced Peel adjustments on the controller include `setDrape(px)`, `setRemainingCorner(size)`, `setShowThrough(opacity)` and `setImprintSource(mode)`. Source and opacity are independent. When changing from `"none"` to `"front"` or `"next"`, set a positive opacity as well.
