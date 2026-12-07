# peellib

**日本語** · [English](README.en.md)

HTMLの角をつかんで、画像や紙面をめくれるJavaScriptライブラリです。

実際の動作は[GitHub Pages](https://takeshiue.github.io/peellib/docs/pages-preview.html)でご確認ください。

## 最小の組み込み例

```html
<link rel="stylesheet" href="src/peellib.css">

<div id="book">
  <article data-peellib-page>1ページ目</article>
  <article data-peellib-page>2ページ目</article>
</div>

<script src="src/peellib.js"></script>
<script>
  Peellib.mount(document.querySelector("#book"));
</script>
```

オプション、コード例、APIについては[仕様書](SPECIFICATION.md)を参照してください。

ライセンスは [GPL-3.0-only](LICENSE) です。
