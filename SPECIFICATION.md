# peellib 仕様書

[English](#english) · [README](README.md)

対象バージョンは 0.3.0 です。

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
| `completeSound` | めくり終えたときに鳴らす音声ファイルのURL。既定は `false`。 |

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

## キーボード操作

| フォーカス位置 | キーと動作 |
| --- | --- |
| めくり・貼り戻しの角 | `Tab` で移動し、`Enter` または `Space` でその角を操作します。 |
| 角または目次のリンク | `←` で前へ、`→` で次へめくります。 |
| 目次のページリンク | `Enter` で指定されたページを直接表示します。 |

最初と最後のページで移動できない角は、循環を有効にしている場合を除いて非表示です。フォーカス中の角が非表示になると、操作できる角にフォーカスを移します。

## 対応ブラウザーと必要な機能

初期化には JavaScript、Pointer Events、`AbortController`、CSS の `clip-path: polygon()`、および `peellib.css` が必要です。`ResizeObserver` が使えない場合、ウィンドウのサイズ変更時に角の大きさを更新します。JavaScriptを無効にした場合や初期化できない場合、元のHTMLをそのまま読めます。

| 環境 | 確認範囲 |
| --- | --- |
| Windows版 Chrome 158・Edge 158 | キーボードでのめくりと貼り戻し、ドラッグ、次ページの透け、JavaScript無効時の表示 |
| Windows版 Firefox 161.0.1 | 発表デモ3件のクリック操作と完了音、抽選券の貼り戻しとドラムロール |
| Android相当の画面幅・タッチ | Windows版Chromeによるエミュレーションでタップと表示を確認 |

この表は検証済みの環境です。Android版Chromeの実機とSafariは今回の検証範囲に含みません。

## めくりのフックと完了音

完了音だけを使う場合は `orime: { completeSound: "./audio/winner.wav" }` を指定します。ページに応じて表示を変える場合は、`Peellib.mount(element, options)` の設定にフックを関数として渡します。添字は `goTo()` と同じく0から始まります。

```js
const book = document.querySelector("#book");
const resultLabel = document.querySelector("#result-label");

const reader = Peellib.mount(book, {
  orime: { sound: "drum-roll.wav", completeSound: "winner.wav" },
  onTurnComplete({ from, to, direction }) {
    if (from === 0 && to === 1 && direction === "forward") {
      resultLabel.textContent = "結果を表示しました";
    }
  },
});

if (reader) {
  console.log(reader.index, reader.pageCount);
}
```

| フック | 呼ばれるタイミング |
| --- | --- |
| `onTurnStart(info)` | 角をクリック・タップ・キーで操作して移動が始まるとき、または角からめくる方向にドラッグして7 CSS px以上動き、折りが描かれ始めたとき。`immediate: true` 以外の `goTo()` でも呼ぶ。ドラッグを離すときに再度呼ぶことはない。 |
| `onTurnComplete(info)` | 行き先の面が表示され、折り・裏面・操作ボタン・目次の更新が完了したとき。 |
| `onTurnCancel(info)` | 開始済みのめくりを中断し、折りと進行中の音を片付けたあとに呼ぶ。通常の取り消しでは元の面に戻ってから通知する。 |
| `onPageChange(info)` | 表示ページが実際に変わったとき。目次・URLハッシュ・`goTo(index, { immediate: true })` による直接移動でも呼ぶ。 |

- 全フックに `{ from, to, direction, animated }` を渡します。`direction` は `"forward"`（`orime`）または `"back"`（`kaeshi`）です。めくりでは循環時も操作・指定した向きを使います。直接移動では `to > from` なら前進、それ以外は後退です。`animated` は折りの描画を伴う操作で `true`、即時切り替えで `false` です。`onTurnCancel` の `to` は表示を予定していた面です。
- めくりが完了したときの順序は `onTurnStart` → `onPageChange` → `onTurnComplete` です。完了時は、表示する面、操作ボタン、フォーカス、目次を更新してから `onPageChange` を呼びます。取り消し時は `onTurnStart` → `onTurnCancel` で終了します。開始済みのめくりにつき終了フックはいずれか1回です。
- `prefers-reduced-motion` または `durationMs: 0` により角や通常の `goTo()` が即時切り替えになるときも、めくりの通知順を保ち、`animated: false` を渡します。動きを抑える設定ではドラッグによる折りの描画を省きます。目次・履歴・`immediate: true` による直接移動は、表示する面が変わったときに `onPageChange` を呼びます。初期表示と範囲外の指定では通知せず、同じ面を指定しても新しいめくりは起こりません。
- `onTurnCancel` には `reason` を追加します。値は `"threshold"`（解放時に必要な距離未満）、`"pointer-cancel"`（ポインター操作の中断・キャプチャーの消失）、`"resize"`（ドラッグ中のサイズ変更）、`"superseded"`（別の有効な移動要求による中断）、`"destroy"`、`"render-error"` です。アニメーションの終了前に別の有効な移動が要求された場合は、先のめくりを取り消してから処理します。サイズ変更でドラッグ後の確定アニメーションを即時完了した場合は、完了として通知します。
- フック内の `goTo()` は通知の組が終わってから実行し、同じ組の中では最後の有効な要求を採用します。フック内の `destroy()` も通知の組の終了後に実行し、保留中の移動より優先します。フックの戻り値は利用せず、同期例外は `peellib:error` の `detail.phase: "hook"` と `detail.hook` で通知して、残りの処理を続けます。

### 現在位置と総ページ数

初期化に成功した `Peellib.mount()` が返すコントローラーで、次の読み取り専用プロパティを参照できます。

| プロパティ | 値 |
| --- | --- |
| `reader.index` | 表示中の確定済みページの0始まりの添字。値をそのまま `reader.goTo()` に渡せる。 |
| `reader.pageCount` | 初期化時に認識したページの総数。 |

`reader.index` は初期化直後から取得できます。めくり途中は元の面を示し、表示する面が確定してから更新します。`onPageChange` と `onTurnComplete` では更新済みの値を取得できます。取り消した場合は元の値を保ちます。画面に「1 / 4」と表示する場合は `reader.index + 1` と `reader.pageCount` を使います。

### 完了音

- `orime.completeSound` と `kaeshi.completeSound` にそれぞれ音声ファイルのURLを指定できます。相対URLはHTML文書のベースURLを基準にします。既定値は `false` です。めくり中の `sound` とは個別に指定できます。
- 完了音は、めくり中の音を止め、次の面を表示してから元の速度で一度再生します。アニメーションを省いためくりでも再生します。音のオン・オフには、`data-peellib-sound` のチェック状態、未設置の場合は全体の `sound` 設定を使います。音声の読み込みや再生に失敗してもページ切り替えとフックは完了し、追加のエラー通知は出しません。
- 取り消し・直接移動・初期表示では完了音を再生しません。再生中に同じ紙面で別のめくりを開始した場合、消音した場合、または `destroy()` を呼んだ場合は停止します。

## English

[Japanese specification](#peellib-仕様書) · [English README](README.en.md)

This specification applies to version 0.3.0.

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
| `completeSound` | Audio URL for a completed turn. Defaults to `false`. |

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

### Keyboard controls

| Focus | Key and action |
| --- | --- |
| Forward or return corner | Use `Tab` to reach the control, then `Enter` or `Space` to activate it. |
| Corner or navigation link | Use the left arrow to turn back or the right arrow to turn forward. |
| Navigation page link | Press `Enter` to go directly to that page. |

Unavailable corner controls are hidden at the ends of a non-looping book. If the focused corner becomes hidden, focus moves to an available corner.

### Browsers and required features

Initialization requires JavaScript, Pointer Events, `AbortController`, CSS `clip-path: polygon()`, and `peellib.css`. Without `ResizeObserver`, the corners are resized when the window resizes. The original HTML remains available when JavaScript is disabled or initialization fails.

| Environment | Verified behavior |
| --- | --- |
| Chrome 158 and Edge 158 on Windows | Keyboard turns and returns, drag gestures, next-page show-through, and the JavaScript-disabled fallback |
| Firefox 161.0.1 on Windows | Click turns and completion sounds in the three reveal demos, plus return and drum roll in the lottery demo |
| Android-sized viewport and touch | Tap and layout tested using emulation in Chrome on Windows |

The table lists verified environments. Android Chrome on a physical device and Safari were outside this test pass.

### Turn hooks and completion sounds

Pass hooks to `Peellib.mount(element, options)`. Page indices are zero-based, as in `goTo()`.

| Hook | When it runs |
| --- | --- |
| `onTurnStart(info)` | A corner activation starts a turn, or a drag moves at least 7 CSS px in the peel direction and begins drawing the fold. Also runs for `goTo()` unless `immediate: true` is set. Releasing a drag does not start a second turn. |
| `onTurnComplete(info)` | The destination is displayed and the fold, handles and navigation have been updated. |
| `onTurnCancel(info)` | A started turn is interrupted and the active fold and in-motion sound have been cleared. An ordinary cancellation reports after the original page is restored. |
| `onPageChange(info)` | The visible page actually changes, including direct navigation, hash changes, and `goTo(index, { immediate: true })`. |

- Each hook receives `{ from, to, direction, animated }`. A turn uses its selected direction, `"forward"` for `orime` and `"back"` for `kaeshi`, including wrapping. Direct moves are forward when `to > from` and back otherwise. `animated` is true for a drawn fold and false for an instant switch. On cancellation, `to` is the intended destination.
- A committed turn emits start, page change, then completion. The visible page, handles, focus and navigation are updated before the page-change hook. A cancelled turn emits start and cancellation. Each started turn has exactly one terminal hook.
- Reduced motion and `durationMs: 0` still produce the turn lifecycle for a corner action or regular `goTo()`, with `animated: false`. Reduced motion skips the dragged fold. Direct navigation, history and `immediate: true` produce a page-change hook when the displayed page changes. Initial display and invalid indices emit nothing. A same-page target starts no new turn.
- Cancellation adds `reason` with one of `"threshold"`, `"pointer-cancel"` (including lost pointer capture), `"resize"` (while dragging), `"superseded"`, `"destroy"`, or `"render-error"`. A new valid move cancels the pending turn before proceeding. Resizing when a committed turn is settling completes that turn immediately.
- A `goTo()` from a hook runs after the current notification sequence. The last valid request in that sequence wins. A `destroy()` requested by a hook also waits for the sequence and takes priority over a pending move. Return values are ignored. Synchronous errors emit `peellib:error` with `detail.phase: "hook"` and `detail.hook`, then processing continues.

The controller returned by a successful `Peellib.mount()` exposes two read-only properties. `reader.index` is the zero-based index of the committed visible page and can be passed directly to `goTo()`. `reader.pageCount` is the number of pages recognized at initialization. Read `reader.index` as soon as mounting returns. During a turn it keeps the original value, changing before `onPageChange` and `onTurnComplete` run. Cancellation keeps the index unchanged. Use `reader.index + 1` and `reader.pageCount` for display such as “1 / 4”.

Set `orime.completeSound` or `kaeshi.completeSound` to an audio URL. Relative URLs are resolved against the HTML document's base URL. Both default to `false` and are independent of the in-motion `sound` options. The cue plays once at its native speed once the in-motion sound stops and the destination is visible, including instant turns. The navigation sound checkbox controls playback when present, otherwise the global `sound` setting applies. Loading and playback failures leave the page and hooks unaffected and emit no additional error event. Initial display, direct navigation and cancellation produce no completion sound. A new turn on the same instance, muting, or destroying the instance stops the sound.
