# peellib

[日本語](README.md) · **English**

A JavaScript library for turning images and HTML pages by peeling their corners.

See it in action on [GitHub Pages](https://takeshiue.github.io/peellib/docs/pages-preview-en.html).

## Minimal setup

```html
<link rel="stylesheet" href="src/peellib.css">

<div id="book">
  <article data-peellib-page>Page one</article>
  <article data-peellib-page>Page two</article>
</div>

<script src="src/peellib.js"></script>
<script>
  Peellib.mount(document.querySelector("#book"));
</script>
```

See the [specification](SPECIFICATION.md#english) for options, examples, and the API.

## Changelog

- **0.3.0** — Added turn hooks, completion sounds, current page index, and page count. Added lottery, product, and quiz reveals to the Pages demos. Changed the library license to MIT.
- **0.2.0** — Added support for multiple forward and return corners.
- **0.1.0** — Initial version.

The library is distributed under the [MIT License](LICENSE) starting with version 0.3.0.
