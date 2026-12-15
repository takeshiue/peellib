# Peellib 0.6.0 統合仕様書 — Peel と Flip

日本語版 · 2026年12月15日 · [English](SPECIFICATION.md)

**角をめくった先に、何を見せますか？** アルバムなら次のページにある写真。絵はがきなら、同じ一枚の裏に書いた便りです。

| 動作 | 用意するもの | 最小の指定 |
| --- | --- | --- |
| **Peel** · 次のページへ進む | 読む順に2枚以上 | `Peellib.mount(book)` |
| **Flip** · 一枚を裏返す | 表、裏の順にちょうど2面 | `Peellib.mount(book, { mode: "flip" })` |

既定はPeelです。従来の2ページの本もそのまま動きます。0.6.0で加わる動作はFlipです。`mode` で動作を、`material` でめくるときの質感を選びます。どちらも手元のHTMLや写真、文章を使えます。

[使い始める](#手元で動く例) · [指とキーの操作](#読み手の操作) · [Peel](#peel) · [Flip](#flip) · [角と音](#共通設定) · [ページ移動](#ページ移動) · [APIと通知](#コントローラーと通知) · [エラー](#失敗時の確認と復帰) · [素材](#素材別の既定値) · [PDFと連携](#pdfと連携)

## 手元で動く例

この版の `src/` と同じ階層に `index.html` を置きます。同じ版のCSSと通常のスクリプトを一度ずつ読み込み、CSSが適用されてHTMLがそろってから初期化します。ビルドは不要です。

```html
<!doctype html>
<html lang="ja">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ふたつの面</title>
<link rel="stylesheet" href="./src/peellib.css">
<style>
  #book { max-width: 460px; margin: 2rem auto; }
  #book > article { box-sizing: border-box; min-height: 240px; padding: 52px 32px; }
</style>
<div id="book">
  <article data-peellib-page>夜明けの港</article>
  <article data-peellib-page>朝六時の船で、君の町へ向かいます。</article>
</div>
<script src="./src/peellib.js"></script>
<script>
  const book = document.getElementById("book");
  const reader = Peellib.mount(book, {
    sound: false,
    orime: { label: "次へ" },
    kaeshi: { label: "戻る" }
  });
</script>
</html>
```

右上をタップすると便りのページに進み、左下で戻ります。同じHTMLを厚手の絵はがきにするには、**最後のスクリプトの中身を次の例に置き換えます**。今度は右下で裏へ、左下で表へ戻ります。

```js
const book = document.getElementById("book");
const reader = Peellib.mount(book, {
  mode: "flip",
  material: "cardstock",
  sound: false
});
```

`Peellib.mount(element, options?)` には親のDOM要素を渡します。戻り値は成功時にコントローラー、失敗時に `undefined` です。親を一つずつ用意し、直下の各要素に `data-peellib-page` を付けます。共通の見出しやカウンター、ナビゲーションは親の外に置くと、余分な行ができません。各面の大きさをCSSでそろえ、角に余白を取ります。`hidden` と `inert` はライブラリが管理します。

紙面は `.peellib-mounted > [data-peellib-page]` で枠を消して背景を設定します。単独のクラスよりこの指定が優先されます。紙色は親の `--peellib-paper` で変えられます。枠や背景画像を残すときは内側の要素に指定します。 自動生成する前後ボタン（前へ／次へ、Previous／Next）、ナビゲーションの読み上げ名（ページ移動、Page navigation）とPDFの操作表示も、直近の言語指定に合わせます。

以下の例も同じ親を使います。別の設定を試すときは最後のスクリプトを置き換えるか、`reader.destroy()` を呼んでから再初期化します。同じ画面にもう一つ置く場合は親と変数名を分けます。

## 読み手の操作

| 既定の動き | Peel | Flip |
| --- | --- | --- |
| 進む角 `orime` | 右上 | 右下 |
| 戻る角 `kaeshi` | 進む角の対角 | 同じ高さの反対側 |
| 角の大きさ | 短辺の10% | 72 CSS px |
| タップ時の時間、進む／戻る | 薄紙は360／300ミリ秒 | 660／660ミリ秒 |
| 指を離したときの確定条件 | 内側に幅の24%以上、しきい値の上限は105 CSS px | 反転の進み具合が50%以上 |

角をタップするか、内側にドラッグします。確定条件に届く前に離せば元に戻ります。Flip の進み具合は、開始点から内側へ動いた横と縦の距離を dx、dy として `min(1, hypot(dx / width, dy / height) / 0.85)` で決まります。真横に幅の42.5%動かすと半分です。内側に7 CSS px動いたところでドラッグが始まり、ポインター操作が中断されると取り消されます。

ライブラリは角に操作を割り当てます。絵のどこでもタップできるようにする場合はサイト側で設定します。Tabで角に移動し、Enter または Space で操作します。角または連動するナビゲーションのリンクにフォーカスがあるときは左右の矢印キーでも移動できます。動きを減らす設定ではドラッグ中の描画を省き、タップやキーで即時に切り替えます。

## Peel

`mode: "peel"` を指定するか、省略します。HTMLに並べた順に、一枚ずつ進みます。角を持ち上げると下のページが見え、折り返した部分には薄く絵柄を映せます。めくり終わると次のページだけが残ります。

### 3枚目を足して最初に戻る

もう1ページ追加して `refresh()` を呼びます。「次へ」を3回押すと最初の写真に戻ります。最後のページで止める場合は `wrapAround: true` を省きます。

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
  page.textContent = "灯台から見た港";
  book.append(page);
  reader.refresh();
}
```

### 折り目に映るもの

折り返しに何を見せるかは `backing.mode` で選びます。たとえば `backing: { mode: "custom", content: "AT-024" }` と書くと、ページを増やさずに作品番号を折り返しに入れられます。

| 値 | 次へめくる途中で見えるもの |
| --- | --- |
| `"front"` | 持ち上げた紙の表が薄く透けます。薄紙の既定で、不透明度は `0.18` です。 |
| `"next"` | 下のページの絵柄が映ります。めくり終える前に次の写真が少し見えます。 |
| `"none"` | 紙の裏地だけが見えます。薄紙以外の3素材の既定です。 |
| `"custom"` | `backing.content` に渡した文字列や要素の内容を映します。省略すると無地です。 |

- `backing.color` は裏地の色、`backing.image` は背景画像のURL、`backing.textColor` は専用の文字色です。裏地の色を省くと、親の `--back-color`、素材の既定色の順に参照します。
- `"front"` と `"next"` の濃さは `backing.opacity`、`showThrough` の順で決まり、0〜1に収まります。どちらかのモードを明示したときの既定は0.18です。モードを省いて濃さを指定すると、正の値なら `"front"`、0なら `"none"` です。
- 転写はめくる間だけ見え、操作はできません。通常のHTMLから対象になるテキストと画像を最大360ノード調べます。ページからは表示中の文字と読み込み済み画像を最大24枚、専用の要素からは文字と画像を最大8枚使います。ボタン、入力欄、動画、iframe、SVG、canvasとその中身は転写から除外します。ボタンを `div` で囲んでもボタン部分は映りません。

### 折り目と影

- `edge` は紙の厚み、`edgeColor` は端の色、`drape` はたわみです。`lighting.highlight` と `lighting.spread` で光の帯の位置と終点を決めます。長さの単位はCSS pxです。
- `shadows.castShadow` は下のページに落ちる影、`shadows.selfShadow` は折り返しの陰影、`shadows.contactShadow` は先端の影です。既定は3つとも有効です。個別に `false` で消すか、`{ opacity, width }` で濃さと幅を調整します。先端の影だけは `height` も使えます。数値は[素材別の既定値](#素材別の既定値)にあります。

## Flip

`mode: "flip"` を指定します。`data-peellib-page` を付けた最初の子要素が表で添字は0、次が裏で添字は1です。裏の文字も普通の向きで書きます。元の要素がそのまま裏返るため、各面のイベントリスナーや入力値が保たれます。

### しなる紙と硬いカード

しなる紙には既定の素材を使います。絵はがきには[手元で動く例](#手元で動く例)のように `material: "cardstock"` を指定します。この素材だけが中央の縦軸を中心に硬いまま回ります。厚紙の端には `edge` と `edgeColor`、しなる紙の折り目には `lighting` が効きます。

反対の面に切り替えるには `reader.flip()`、表を指定して戻るには `reader.goTo(0)` を使います。返しの角は自動で同じ高さの反対側に移ります。Flipでは `wrapAround`、`backing` による転写、`showThrough`、`drape`、Peelの3つの影を使いません。裏に見せたい便りは2番目の子要素に書きます。

### 厚紙のバッジ（任意）

`mode: "flip"` と `material: "cardstock"` の組み合わせでは、操作できる角に白い角丸のバッジが付きます。`badge` は表裏共通の設定で、ほかの組み合わせには影響しません。各面の文字、書体、文字サイズ、文字色は `orime` と `kaeshi` の `label`、`font`、`fontSize`、`textColor` で指定します。タップ領域は親の幅を上限に、文字と余白に合わせて広がります。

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

| キー | 値と既定の表示 |
| --- | --- |
| `backgroundColor` | 背景のCSS色。既定は `#fffef3ee`。背景だけを透かす場合は透明度を含む色を指定します。 |
| `opacity` | 文字を含むバッジ全体の不透明度。数値を0〜1に収めます。既定は `1`。 |
| `borderColor` | 1pxの実線のCSS色。既定は枠線なし。 |
| `borderRadius` | 角の丸み。0以上の数値はpx。CSSの値も指定できます。既定は `1em`。 |
| `padding` | 内側の余白。0以上の数値はpx。`"6px 12px"` などのCSS値も使えます。既定は `.44em .72em`。 |
| `shadow` | `true` は既定の影 `0 1px 5px #21180830`。`false` は影なし。CSSの box-shadow の値で変更できます。 |
| `visible` | 既定は `true`。`false` でバッジを隠しても、角のタップ、ドラッグ、キーボード操作と読み上げ用の名前は残ります。 |

## 共通設定

次の設定は `mount` の第2引数にまとめます。`mode` は大文字と小文字を区別し、`"flip"` と書いたときだけFlipになります。たとえば `"Flip"` はPeelになります。未知の `material` は `"thinPaper"` として扱います。

### 角の設定

`orime` と `kaeshi` にオブジェクトを渡します。例は `orime: { corner: "top-left", size: "18%", label: "次へ" }` です。

| キー | 型と動作 |
| --- | --- |
| `corner` | `"top-left"`、`"top-right"`、`"bottom-left"`、`"bottom-right"` のいずれか。無効な値は既定位置に戻ります。`kaeshi.corner` の既定値は `"auto"` で、進む角に応じて上の表の位置に決まります。 |
| `corners` | 1〜4か所を並べた任意の配列。`corner` より優先します。自動配置の返しを含め、全方向で位置を重複させないでください。 |
| `size` | CSS pxの数値か `"52px"`、`"15%"` などの文字列。割合は短辺が基準で、上限は短辺の半分。操作できる範囲は最低48 CSS pxです。 |
| `label` | 最も近い `lang` が `en` または `en-US` などなら、Peel は Peel／Back、Flip は Back／Front。それ以外は、めくる／貼り戻す、裏へ／表へです。 |
| `arrow` | 真偽値。硬い Flip は `false`、ほかは `true` が既定です。 |
| `font` / `fontSize` / `textColor` | 書体、CSS px単位の文字サイズ、CSSの文字色。既定は `"system-ui, sans-serif"`、`13`、`"#52625c"` です。 |
| `durationMs` | タップ、クリック、キー、通常のプログラム操作でめくる時間。単位はミリ秒、`0` で即時です。[Peelは素材別](#素材別の既定値)、Flipは往復とも660ミリ秒です。 |
| `settleMs` / `cancelMs` | ドラッグ後の確定と取り消しにかける時間（ミリ秒）。`0` は即時。負数・数値以外・非有限値は各既定値に戻ります。 既定は順に `240` と `160` です。 |
| `sound` / `completeSound` | 動いている間の音と完了音を方向別に指定します。 |

同じ方向にある複数の角は設定を共有します。Peelで角の組み合わせを決めるときは、対角、同じ高さ、設定順の先頭の順に探します。プログラムからは各方向の先頭の角を使います。端まで来ると使えない角が隠れ、その角にあったフォーカスは使える角に移ります。

### 音

- 両モードとも `sound` の既定は `true` です。標準音の `paper-lift.wav` と `paper-laydown.wav` はスクリプトと同じ階層の `audio/` に置きます。別の場所に置く場合は `audioBase` にディレクトリのURLを指定します。
- `orime.sound` と `kaeshi.sound` は `true` で標準音、`false` で無音、URLで独自の音です。音のチェックボックスがオフのときを除き、方向別に音を指定すると全体の消音より優先されます。可能な範囲でめくる時間に再生速度を合わせます。
- `completeSound` の既定は `false` です。URLを指定すると、即時にめくった場合も含め、完了後に一度だけ鳴ります。初期表示、直接移動、取り消しでは鳴りません。音のチェックボックスがあればその状態、なければ全体の設定に従います。次の操作、消音、破棄で再生中の完了音が止まります。
- 独自の音の相対URLはHTML文書が基準です。音源がなくても表示は切り替わり、通知も届きます。
- ページのHTML、裏面画像、音源、PDFのURLには信頼できる値を指定してください。外部URLを指定すると、閲覧者のブラウザからその配信元へ通信します。利用者が選ぶ場合は自サイトで許可した素材に限定し、入力文字は `textContent` で表示します。
- 画像・音声の設定は相対URL、HTTP(S)、ファイル、Blob URL、用途に合ったデータURLに対応します。データURLは画像ならPNG、JPEG、WebP、GIF、AVIF、音なら音声形式です。`audioBase` はディレクトリです。ユーザー名やパスワードを含むURLは使えません。配信元そのものをライブラリが審査するわけではありません。

## ページ移動

どちらも角だけで操作できます。別にボタンを置くなら `controls: ["previous", "pageStatus", "next"]` を追加します。必要な項目だけ、表示したい順に並べます。2枚中の1枚目は `1 / 2` と表示します。標準ボタンは、直近の `lang` が英語なら「← Previous」「Next →」、それ以外なら「← 前へ」「次へ →」です。文言を変える場合は自分のボタンを渡します。

| 設定 | 動作 |
| --- | --- |
| `controls` | 省略または `[]` で追加なし。既存の要素を使う例は `{ previous: "#prev", pageStatus: "#count", next: "#next" }` です。要素か、一つだけに一致するセレクターを渡します。移動には別々のボタン、ページ番号には専用の表示要素を使います。 |
| `buttonTurn` | 前後ボタンでも既定はめくる動作です。`"immediate"` でこのボタンからの移動が即時になります。 |
| `navigation` | `id="port"` に対応する `<a href="#port">` などのリンク、`data-peellib-status` のページ番号、`data-peellib-sound` のチェックボックスを含む要素を渡します。現在のリンク、ページ番号、音の設定が連動します。 |
| `wrapAround` | 既定は `false` です。Peelで `true` にすると最初と最後を双方向につなぎます。Flipは常に表と裏で止まります。 |

初期表示はURLのハッシュに対応する面、該当がなければ先頭です。`navigation` があると、リンク先の面へめくったときに履歴を追加します。ブラウザーの履歴とページリンクでは直接移動します。リンクにフォーカスがあるときはEnterでその面へ、左右の矢印キーで前後に移動します。

## コントローラーと通知

| API | 動作 |
| --- | --- |
| `reader.index` | 確定した現在ページの添字。読み取り専用で、最初の面は `0`。めくり途中と取り消し時は元の値を保持する。 |
| `reader.pageCount` | 初期化時または最後の `refresh()` で数えたページ数。読み取り専用。 |
| `reader.refresh()` | 親要素の直下にある `data-peellib-page` を読み直し、表示位置と操作ボタンを更新する。 |
| `reader.goTo(index, { immediate, returning }?)` | `index` の面へ移動。たとえば `goTo(1)` は2枚目。`immediate: true` で即時表示、`returning: true` で返しの向きを指定。 |
| `reader.flip({ immediate }?)` | Flip 専用。表裏を切り替える。引数を省くとアニメーション付き。 |
| `reader.setWrapAround(enabled)` | Peel の循環を切り替えます。Flip にもメソッドはありますが、循環は常に無効です。 |
| `reader.destroy()` | 操作、音声、監視を片付け、各ページの属性を元に戻す。追加・削除したページはそのまま残す。 |

添字は0から始まり、表示が確定したときだけ変わります。整数以外や範囲外は無視します。表示中の面を指定すると進行中の動作を止められます。Peelのコントローラーには `flip` メソッドがありません。

### ページを入れ替えるとき

`data-peellib-page` を付けた子要素だけを編集し、自動生成されたボタンや影の要素は残します。変更をまとめて `reader.refresh()` を一度呼びます。Flipで片面を交換する場合は、新しい面を入れ終えてから呼びます。

- 表示中の要素が残っていれば、順番が変わってもその要素を表示します。削除されたら元の順で次に残る要素、なければ直前に残る要素を選びます。全交換では元の添字を新しい範囲に収めます。
- **Peel** は更新後に1枚や0枚になっても使えます。角は隠れ、移動ボタンは無効になります。0枚なら `index` は `-1`、ページ番号は空欄です。追加して更新すれば操作が戻ります。
- **Flip** は更新後も2面が必要です。面数が違うと `invalid-face-count` を通知して動作を解除します。2面に直して再初期化します。
- 対象から外れた要素の属性は元に戻ります。フォーカスのある面を削除したときや、残りが2枚未満で操作できなくなったときは親にフォーカスが戻ります。リンク先の表示変更は履歴を増やさずにハッシュに反映し、無関係なハッシュを保持します。
- 標準のページ番号は自動更新されます。独自のカウンターでは `index` と `pageCount` を読み直します。初期表示と更新では `onPageChange` は呼ばれません。

### 通知の順序

初期化のオプションに関数を渡します。ページ番号の同期には `onPageChange`、めくり終えたときの演出には `onTurnComplete` を使います。

| 操作 | 呼び出し順 |
| --- | --- |
| 角、ボタン、`goTo()`、`flip()` でめくり終えた | `onTurnStart` → `onPageChange` → `onTurnComplete` |
| 動き始めてから取り消した | `onTurnStart` → `onTurnCancel` |
| リンク、履歴、`immediate: true`、即時移動ボタンで別の面へ直接移動した | `onPageChange` のみ |

各関数は `{ from, to, direction, animated }` を受け取ります。先頭の2つは移動元と移動先の添字です。取り消した場合の `to` は移動予定先です。`direction` は循環時も使った角の方向に従います。通常の `goTo` では `returning: true` で `"back"`、`false` で `"forward"` です。直接移動と方向指定のない呼び出しは、添字が増えると `"forward"`、減ると `"back"` です。

動きを描画するときは `animated: true`、直接移動では `false` です。動きを減らす設定や `durationMs: 0` では `animated: false` のまま完了までの通知がすべて届きます。`onPageChange` の時点で新しい添字を読めます。

`onTurnCancel` には理由を示す `reason` も届きます。早く離すと `"threshold"`、入力中断は `"pointer-cancel"`、ドラッグ中の画面サイズ変更は `"resize"` です。別の移動、更新、破棄、描画失敗は順に `"superseded"`、`"refresh"`、`"destroy"`、`"render-error"` です。確定後のアニメーション中に画面サイズが変わると即座に完了します。

通知中に呼んだ操作は一連の通知の後に実行します。優先順は `destroy()`、`refresh()`、最後の有効な移動です。戻り値は使いません。関数が同期的に例外を投げてもエラーを通知して処理を続けます。

開始通知で `destroy()` を呼ぶと、進行中のターンを取り消し、音の再生と移動を止めます。取り消し通知で破棄を予約した場合も、次のターンは開始しません。描画開始時の失敗では、ページ変更・完了の通知と履歴追加を行いません。表示領域がまだゼロの場合は描画を省き、直接移動します。

## 失敗時の確認と復帰

診断が必要な場合は初期化前に親に直接 `peellib:error` のリスナーを登録します。初期化の失敗時は `undefined` が返るので、コントローラーの使用前に確認します。

- 対象がない、初期化済み、Peel が2枚未満、ブラウザーが非対応、CSSが未適用の場合は通知しません。Pointer Events、`AbortController`、多角形の切り抜きが必要です。親で計算した `--peellib-css-ready` が `1` かどうかを確認するため、リンクを置いただけでは足りません。CSS適用後に再試行します。
- 両モードとも `corners` の配列が無効か位置が重複すると `detail.phase === "configuration"` と `"invalid-corners"` または `"duplicate-corner"` を通知します。重複時は `detail.corner` も含みます。
- Flip の面数が2以外なら `detail.phase === "configuration"`、`detail.reason === "invalid-face-count"` と `detail.count` を通知します。更新で面数が合わなくなると操作が解除され、元の属性が戻ります。2面に直して再初期化します。
- 操作要素が無効か使用中の場合、`detail.phase` は `"configuration"` で、`reason: "invalid-controls"` と `message` が届きます。ボタンの種類やセレクターの一致数を確認します。
- 初期化中の失敗は `"mount"`、通知関数の同期例外は `"hook"` と `detail.hook`、描画失敗は `"render"` で、描画失敗後は自動で動作を解除します。元の例外は含めません。初期化できない場合に備えて素のHTMLでも読めるようにします。`ResizeObserver` がない場合はウィンドウのサイズ変更時に角を再計算します。
- 補助処理の `phase` は音の準備 `sound-load`、開始 `sound`、停止 `sound-stop`、ポインター捕捉 `pointer`、履歴 `history`、表示同期 `change`、折り目の更新 `fold` です。

## 素材別の既定値

時間はPeelの進む／戻る順でミリ秒です。Flipは全素材で往復とも660ミリ秒、`cardstock` だけが硬く、ほかの3素材はしなります。長さの単位はCSS pxです。裏地、透け、たわみ、3種類の影はPeel用です。

| 素材 | `durationMs`（折り目 / 返し） | 透け | `edge` / `drape`（CSS px） | 裏面色 / 断面色 | 光 `highlight` / `spread`（CSS px） |
| --- | --- | --- | --- | --- | --- |
| `thinPaper`（薄い紙） | 360 / 300 | `front`、0.18 | 0.5 / 0 | `#f8f1e1` / `#c4b8a5` | 20 / 41 |
| `cardstock`（厚紙） | 440 / 360 | `none`、0 | 3 / 0 | `#e7d8c2` / `#8c755a` | 38 / 89 |
| `sticker`（シール） | 300 / 240 | `none`、0 | 1 / 0 | `#e3e7e0` / `#969b91` | 23 / 28 |
| `cottonBroadcloth`（綿ブロード） | 400 / 320 | `none`、0 | 1 / 22 | `#e2ddc3` / `#8c8b70` | 39 / 83 |

| 素材 | `castShadow`（面に落ちる影） | `selfShadow`（裏面の陰影） | `contactShadow`（先端の接触影） |
| --- | --- | --- | --- |
| `thinPaper` | 0.44 / 19 | 0.36 / 18 | 0.46 / 23 / 5 |
| `cardstock` | 0.59 / 29 | 0.54 / 37 | 0.62 / 37 / 8 |
| `sticker` | 0.57 / 16 | 0.49 / 20 | 0.55 / 31 / 6 |
| `cottonBroadcloth` | 0.48 / 27 | 0.36 / 42 | 0.43 / 36 / 9 |

影の数値は左から `opacity`、`width`、接触影のみ `height` です。幅と高さはCSS pxです。

## PDFと連携

### PDFのページ

別途読み込む `PeellibPdf` ビューアーではPeelを使います。本体のCSSとJSに続けて `src/peellib-pdf.css` と `src/peellib-pdf.js` を読み込みます。空の `<div id="catalog"></div>` を用意し、HTTP(S)で配信します。PDF.jsを自分のサイトに置く場合の指定は `PeellibPdf.mount("#catalog", { source: "./catalog.pdf", pdfjsBaseUrl: "/assets/pdfjs/" })` です。

- PDF.jsの `build/`、`cmaps/`、`standard_fonts/`、`wasm/`、`iccs/` を含めて同一オリジンから配信します。外部配信は `https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/` 固定で、整合性を検証し、Wasmと外部ICCプロファイルを無効にします。
- URLまたはFileで指定し、上限は50 MiBかつ500ページです。別オリジンのPDFにはCORS許可が必要です。`viewer.ready` と `viewer.load(source)` は真偽値を返すPromiseです。めくり処理の失敗時も直接移動できます。終了時は `viewer.destroy()` を呼びます。
- `controls` の既定は `fitPage`、`fitWidth`、`zoomIn`、`zoomOut`、`previous`、`pageStatus`、`next` です。一部だけの配列、既存要素の対応表、`[]` も使えます。`numberedShortcuts: true` で数字キーを有効にします。`index`、`pageCount`、`zoom` を参照できます。`viewer.setBacking(mode)` は `"none"`（既定）、`"front"`、`"next"`、`"fiber"` に対応します。
- 初回は `sound: true` でオン、省略はオフです。`navigation` に `data-peellib-sound` 付きのチェックボックスを含む要素を渡すと、初回は設定値、次の `load()` では利用者の選択、`destroy()` 後は元のチェック状態になります。
- PDF版の `mount()` は表示先・配信元・操作要素の不備で `TypeError`、重複初期化や本体未読込で `Error` を同期的に投げます。セレクター自体の構文が不正な場合はブラウザの構文例外です。初期化は `try…catch` で扱います。
- 文書を開けないと `viewer.ready` または `viewer.load(source)` が `false` に解決します。表示先の `peellib:error` で `detail.phase` が `pdf-load` のとき、`detail.message` に案内が入ります。後から補助データの検証に失敗した場合も通知されます。原因を解消して `load()` を再実行できます。
- ボタンがなくても `viewer.fitPage()`、`viewer.fitWidth()`、`viewer.zoomIn()`、`viewer.zoomOut()`、`viewer.previous()`、`viewer.next()` を呼べます。`buttonTurn: "immediate"` は前後の移動を即時にします。拡大中も即時です。
- 先頭ページの寸法が無効なら読み込みに失敗し、個別の描画失敗時はそのページに案内を出します。CDN版は検証後にBlob URLからモジュールとワーカーを読み込みます。サイトのCSPで制限している場合は自サイトから配信し、版の更新と完全性を管理してください。

### 既存の組み込みとの連携

`Peellib.attach(options)` は、角の要素を自前で用意する既存実装向けの低水準APIです。公開フック・完了音・複数角を設定する例では `mount()` を使います。

`attach()` では、渡した `pages` 配列を直接変更したら `refresh()`、別の配列に切り替えるときは `refresh(newPages)` を呼びます。以降の `refresh()` は最後に渡した配列を読み直します。更新時に要素以外の値や重複した要素を渡すと、表示を変えずに `TypeError` が発生します。

Peelの細かな調整にはコントローラーの `setDrape(px)`、`setRemainingCorner(size)`、`setShowThrough(opacity)`、`setImprintSource(mode)` も使えます。転写元と濃さは独立しています。`"none"` から `"front"` や `"next"` に変えるときは濃さも正の値にします。
