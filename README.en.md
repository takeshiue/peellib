# peellib

[日本語](README.md) · **English**

Development version 0.1.0

peellib is a JavaScript library for giving images, links, and full HTML pages a paper-like corner you can peel back. Load the CSS and JavaScript, mark each page with `data-peellib-page`, and pass their common parent to `Peellib.mount`.

The project started with an idea for a voice widget. A visitor could peel back a seal to check which domain hosted the widget before speaking. You can customize the direction of the turn, the sound, and what happens afterward. A seal might lead to a verification page, while a picture book can reveal the next page in place.

peellib is licensed under the GNU General Public License v3.0 only (GPL-3.0-only).

Try the four-panel comic, artwork certificate, dining feature, and camera breakdown in the [English demos on GitHub Pages](https://takeshiue.github.io/peellib/docs/pages-preview-en.html#examples).

With `Peellib.attach({ …, previousCorner })`, give `previousCorner` a button at the top left to let readers click or drag it to the right to turn back. On the first page, the return control is disabled.

By default, `Peellib.mount` shows text and images from the front on the reverse side at 18% opacity. Use `backing.mode` to show the front, the next page, custom content, or a blank reverse. The preview uses static text and images that have already loaded.

Set `backColor` for the base color, `backTextColor` for the inherited text color, and `backImage` for a CSS background image such as `url("lining.png")`. Transparent parts of the image reveal the base color. Use CSS color values for the color settings.

Run `npm pack` to make a distributable archive locally. When you extract it, keep `src/peellib.js`, `src/peellib.css`, and `src/audio/` in their relative locations.

For versioning, increment PATCH for bug fixes and small changes. For a new feature, increment MINOR and reset PATCH to zero. MAJOR changes only on explicit instruction from the project owner. Each field is an integer, so 10 is followed by 11.
