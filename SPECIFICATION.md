# peellib 仕様書

[English](#english) · [README](README.md)

## HTMLと初期化

同じ親要素の直下に、`data-peellib-page` を付けた要素を表示順に2つ以上置きます。ページ内には画像、見出し、本文、表、リンクなどを置けます。CSSを読み込み、ブラウザー用の `src/peellib.js` を読み込んだあと、`Peellib.mount(親要素, 設定)` を呼び出します。[最小の組み込み例](README.md#最小の組み込み例)

ページの幅や高さはサイト側のCSSで設定します。長い記事では、ページ内に個別のスクロール領域を設けず、ブラウザー全体で読む構成も使えます。

## 折り目と返し

`orime` は次のページへめくる折り目、`kaeshi` は前のページへ貼り戻す返しです。同じ方向の各角でラベル、サイズ、速度、音の設定を共有します。

```js
const reader = Peellib.mount(document.querySelector("#book"), {
  orime: { corners: ["top-right", "bottom-right"], label: "次へ" },
  kaeshi: { corners: ["top-left", "bottom-left"], label: "前へ" },
});
```

位置は `top-left`、`top-right`、`bottom-left`、`bottom-right` の4つです。1か所なら `corner`、複数なら `corners` を使います。両方を渡すと `corners` が優先されます。既定では折り目が右上、返しは `auto` で各折り目の対角に付きます。

操作した角からアニメーションを始め、相手側の角は対角、同じ高さの角、指定順の1つ目の順で選びます。APIで位置を指定せずに移動すると、進む方向の1つ目の角を使います。

同じ角は両方向を合わせて1回だけ指定できます。重複した場合や、`corners` に空の配列・無効な角を指定した場合は、初期化せず通常のHTMLを表示します。親要素で `peellib:error` を受け取ると、`detail.phase` が `configuration`、`detail.reason` が `duplicate-corner` または `invalid-corners` になります。重複時は `detail.corner` に該当の角が入ります。

| `orime` / `kaeshi` のキー | 動作 |
| --- | --- |
| `corner` / `corners` | 角1つ、または角の配列。返しの `corner: "auto"` は対角を使う。 |
| `size` | CSS pxの数値・文字列、または紙面の短辺に対する割合。既定は `"10%"`。上限は短辺の半分。 |
| `label` / `arrow` | 表示文字と矢印の有無。文字を空にして矢印だけにできる。 |
| `font` / `fontSize` / `textColor` | 文字の書体、CSS pxの文字サイズ、CSSの文字色。 |
| `durationMs` | クリック・タップでめくる時間。素材ごとに既定値があり、`0` は即時切り替え。 |
| `settleMs` / `cancelMs` | ドラッグを離したあと、確定・取り消しが完了する時間。既定は240ms・160ms。 |
| `sound` | `true` は標準音、`false` は無音、文字列は音声ファイルのURL。 |

## ページ全体の設定

| キー | 動作 |
| --- | --- |
| `material` | `thinPaper`（既定）、`cardstock`、`sticker`、`cottonBroadcloth`。 |
| `wrapAround` | `true` で最初と最後をつなぐ。既定は `false` で、移動できない方向の角を隠す。 |
| `navigation` | 紙面の外などに置いた目次要素。ページのIDに対応するアンカーと `data-peellib-status` の表示を同期する。`data-peellib-sound` を付けたチェックボックスで音を切り替えられる。 |
| `backing` | `mode` は `none`、`front`、`next`、`custom`。裏面の地色・画像・文字色は `color`、`image`、`textColor`。専用内容は `content` に文字列または要素を渡す。 |
| `showThrough` / `backing.opacity` | 透けの濃さ（0〜1）。両方ある場合は `backing.opacity` を使う。標準の薄紙では表が0.18で透ける。 |
| `shadows` | `castShadow`、`selfShadow`、`contactShadow` を個別に `false` にするか、`{ opacity, width }` で変更する。接触影は `height` も指定できる。 |
| `edge` / `edgeColor` / `drape` / `lighting` | 断面の厚さ（px）、色、たわみ、折り線の光。 `lighting` は `{ highlight, spread }`。 |
| `sound` / `audioBase` | 全体の音（既定はオン）と標準音声の基準ディレクトリ。既定の音源はJSと同じ階層の `audio/` に置く。 |

## コントローラー

- `reader.goTo(index, { immediate, returning })` で指定ページに移動します。添字は0から始まります。`immediate: true` で即時切り替え、`returning: true` で返しの向きを使います。
- `reader.setWrapAround(true)` で循環を切り替えられます。`reader.destroy()` で操作を取り除き、元のHTMLに戻せます。
- `Peellib.attach(options)` は、操作要素を自前で用意する既存実装向けの低水準APIです。複数角を設定する場合は `mount` の `corners` を使います。
- ブラウザーが必要な機能に対応していない場合やCSSが読み込めない場合は、元のHTMLを表示します。`prefers-reduced-motion` が有効な場合は、めくりアニメーションを省略して切り替えます。

## English

[Japanese specification](#peellib-仕様書) · [English README](README.en.md)

### Markup and initialization

Place two or more direct children marked with `data-peellib-page` under a common parent. Their order in the HTML is the reading order. Each can contain images, headings, text, links, or tables. Load the CSS and browser script, then call `Peellib.mount(element, options)`. The site controls page sizing with CSS. [Minimal setup](README.en.md#minimal-setup)

### Forward and return corners

Use `orime` for forward turns and `kaeshi` to turn back. See the [four-corner example above](#折り目と返し). All corners for a direction share its size, label, timing, and sound settings.

Use `corner` for one position or `corners` for an array. `corners` takes precedence when supplied. The available positions are `top-left`, `top-right`, `bottom-left`, and `bottom-right`. The default forward corner is `top-right`. The default return setting, `corner: "auto"`, places a return corner diagonally opposite each forward corner.

A turn starts at the corner the reader operates. The matching corner is the diagonally opposite corner, one at the same height, or the first available corner, in that order. Programmatic navigation starts from the first configured corner for its direction.

A position can appear only once across both directions. Empty or invalid arrays and duplicate positions leave the ordinary HTML in place and emit `peellib:error` on the parent with `detail.phase: "configuration"`. The reason is `invalid-corners` or `duplicate-corner`; a duplicate also reports `detail.corner`.

| Key | Behavior |
| --- | --- |
| `size` | CSS pixels or a percentage of the shorter page side. Default `"10%"`, capped at half that side. |
| `label`, `arrow`, `font`, `fontSize`, `textColor` | Label text, arrow visibility, font family, CSS pixel font size, and text color. |
| `durationMs`, `settleMs`, `cancelMs` | Click/tap duration and the time to settle or cancel a released drag. Defaults after release are 240 ms and 160 ms. Click/tap duration depends on material; zero switches immediately. |
| `sound` | Per direction, use `true` for the standard sound, `false` for silence, or an audio URL. |

### Page options and API

| Option | Behavior |
| --- | --- |
| `material` | `thinPaper` (default), `cardstock`, `sticker`, or `cottonBroadcloth`. |
| `wrapAround` | Links the first and last pages when true. Defaults to false and hides unavailable corners. |
| `navigation` | A navigation element containing hash links, an optional `data-peellib-status` element, and an optional `data-peellib-sound` checkbox. |
| `backing` | Choose `none`, `front`, `next`, or `custom` as `mode`. Set `color`, `image`, `textColor`, or custom `content` (text or an element). |
| `showThrough`, `backing.opacity` | Opacity from 0 to 1. `backing.opacity` takes precedence. The thin paper default shows the front at 0.18 opacity. |
| `shadows` | `castShadow`, `selfShadow`, or `contactShadow` accepts `false` or an object with `opacity` and `width`. Contact shadow also accepts `height`. |
| `edge`, `edgeColor`, `drape`, `lighting` | Edge thickness in CSS pixels, edge color, sag, and fold lighting (an object with `highlight` and `spread`). |
| `sound`, `audioBase` | Global sound and base directory for standard audio. Sound is on by default; the default assets are in `audio/` next to the script. |

Use `reader.goTo(index, { immediate, returning })` to select a zero-based page, `reader.setWrapAround(true)` to enable looping, and `reader.destroy()` to restore the original markup. Existing integrations can supply their own controls with the lower-level `Peellib.attach(options)`. Use `mount` and `corners` for multiple positions.

The original HTML remains readable when the required browser features or stylesheet are unavailable. With reduced motion enabled, pages switch immediately.
