# peellib

[English](README.md) · **日本語**

Peellibを使うと、紙のように角をつまんでめくれる写真アルバム、漫画ビューア、商品カタログを作れます。

Peel は別のページへ進みます。Flip は絵はがきや名刺など、一枚の表と裏を切り替えます。どちらも通常のHTMLで使えます。

[Peellib 0.6.0 統合仕様書（英語）](SPECIFICATION.md) · [日本語版](SPECIFICATION.ja.md) · [Peel](SPECIFICATION.ja.md#peel) · [Flip](SPECIFICATION.ja.md#flip)

[動作デモ](https://takeshiue.github.io/peellib/docs/pages-preview.html)　[最小構成](#サンプル1-最小構成)　[AI向けの実装ガイド](#ai向けの実装ガイド)　[インストール](#インストール)　[API](#apiリファレンス)　[フック](#フック)　[対応ブラウザー](#対応ブラウザー)　[変更履歴](#変更履歴)

[年賀状を作ってみる](https://takeshiue.github.io/peellib/docs/flip.html)。富士山の絵の右下を引くと裏返せます。「この年賀状を作る」で裏のひと言を変えて「HTMLで保存」を押すと、オフラインでも動く一枚になります。

## サンプル1 最小構成

子猫の絵をめくると「にゃー！」が現れます。紹介ページでは絵の下に、この例のコードを置いています。

下のコードを `demo.html` として保存します。自分の写真を同じフォルダーに置き、`cat.webp` を写真のファイル名に、`alt` と「にゃー！」を写真に合う言葉に変えてください。子猫で試す場合は、[作例の画像](site/pages-mini/paper-kitten.webp)を `cat.webp` として使います。

オンラインで開き、右上の角をめくります。左下の角で元の写真に戻ります。

```html
<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Peellib</title>
</head>
<body>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/peellib@0.6.0/src/peellib.css" integrity="sha384-Q+lx6ErCCke7jPAdnjLI4B2fORc9tv1qDG8juqOtI8vvfrYd02J7kgri2Mohv6QA" crossorigin="anonymous">
  <script src="https://cdn.jsdelivr.net/npm/peellib@0.6.0/src/peellib.js" integrity="sha384-Uo5QgJSyLUTHLWBwomK019n8K5pP24one28e3TJGEw5HxCLpTjNq7w5dpTjD7+GG" crossorigin="anonymous"></script>

  <div id="book" style="max-width: 540px">
    <img data-peellib-page src="cat.webp" alt="紙をめくる子猫" style="width: 100%">
    <div data-peellib-page style="display: grid; place-items: center">にゃー！</div>
  </div>
  <script>
    Peellib.mount(document.getElementById("book"), {
      orime: { size: 60, label: "めくる" },
      kaeshi: { size: 60, label: "戻る" }
    });
  </script>
</body>
</html>
```

## AI向けの実装ガイド

別のページに進む場合は既定のまま、一枚の表裏を切り替える場合は `mode: "flip"` を指定します。[統合仕様書](SPECIFICATION.ja.md)でPeelとFlipの動作、共通設定、API、実行例を確認できます。

AIへの依頼例

> Peellib 0.6.0を使って、スマホで見られる写真アルバムを作ってください。写真3枚を指定した順に並べ、角をドラッグしてめくれるようにして、ページ番号も表示してください。PeellibはjsDelivrから読み込み、HTMLを1ファイルで出力してください。

- HTMLファイル1つで試すときは、上の例のように版を固定したjsDelivrのURLを使います。オフラインで使うときは[ファイルを手元に置きます](#インストール)。CSSとJSは同じ版にそろえます。
- CSSと通常の `script` を読み込んでから `Peellib.mount(element, options)` を呼びます。引数はDOM要素です。その直下に `data-peellib-page` を付けた要素を読み順に2つ以上並べます。JSは `window.Peellib` を公開します。npmパッケージにESモジュールのエントリーポイントはありません。
- 戻り値の `reader` を保持します。`undefined` が返ったら、CSSの読み込みとページ要素を確認します。ページの追加・削除・並べ替えの後は `reader.refresh()`、再初期化の前は `reader.destroy()` を呼びます。
- クイズの答えや新商品の発表には2枚のページと `onTurnComplete` を使えます。[PDFカタログ](#pdfをめくる)にはPDF用の追加ファイルとPDF.jsを読み込み、`PeellibPdf.mount` を使います。

## インストール

サンプル1〜4は公開版の Peel（0.6.0）を使います。HTMLから直接読み込む場合はインストール不要です。[npmで導入する場合](https://www.npmjs.com/package/peellib)は次のコマンドを使います。

```sh
npm install peellib
```

自分のサイトから配信するには、`node_modules/peellib/src/` を `demo.html` の隣にコピーし、サンプル1の読み込み先を `./src/peellib.css` と `./src/peellib.js` に変えます。標準の紙の音には `src/audio/` も必要です。Flip には 0.6.0 以降のCSSとJSが必要です。

CDNの例は `integrity` で公開済みファイルの内容を確認します。自サイトから別の版を配信する場合は、その版のファイルに合う値に更新します。0.6.0のFlipやPDFの動作を試す場合は同じ版のCSSとJSを組み合わせてください。

| 紹介ページの実演 | コード |
| --- | --- |
| [子猫の絵](https://takeshiue.github.io/peellib/docs/pages-preview.html#start) | [サンプル1　写真をめくる](#サンプル1-最小構成) |
| [抽選券](https://takeshiue.github.io/peellib/docs/pages-preview.html#ticket-demo) | [サンプル2　めくる時間と効果音](#サンプル2-時間と音を指定する) |
| [海に潜る](https://takeshiue.github.io/peellib/docs/pages-preview.html#peel-demo) | [サンプル3　ページ番号](#サンプル3-ページ番号を表示する)・[サンプル4　前後の移動と先頭に戻る操作](#サンプル4-前へ次へを表示する) |
| [英単語カード](https://takeshiue.github.io/peellib/docs/pages-preview.html#word-demo) | [Flip で意味を見る](#flip-で一枚を裏返す) |

## 対応範囲

| できること | 組み込み側で用意するもの |
| --- | --- |
| 同じ位置で、画像・文章・表などを含むHTMLの面を切り替える | 表示順のHTMLと、紙面の幅・高さを決めるCSS |
| 折り目（Orime）で次へ進み、返し（Kaeshi）で前に戻る | 必要に応じて角の位置、時間、音を指定 |
| めくりの完了やページ変更を受け取る | カウンターの更新など、通知を受けたあとの処理 |

Peel の折り返しには文字と画像を投影できます。元のHTMLのレイアウトやフォームの操作は裏面に再現されません。各ページのHTMLにはフォームなどを置けます。ページの読み込み、ルーティング、データ保存は組み込み側で行います。

## Flip で一枚を裏返す

0.6.0の [無記入の台紙](site/flashcard-blank.html) と [記入例](site/flashcard.html) をブラウザで開いてみてください。手元のパッケージでは `site/flashcard-blank.html` と `site/flashcard.html` です。`site/` と `src/` を同じ階層に置いたまま使えます。

- 表と裏には、それぞれ `strong` と `span` が1組ずつあります。表の単語・発音、裏の意味・例文を入れ替えられます。裏の挿絵は任意です。
- 紙の罫線と穴は `site/flashcard.css`、カードの中央や外のボタンを押す処理は `site/flashcard.js`、完了音は `site/card-pop.wav` です。台紙と記入例はどちらも厚紙で650ミリ秒かけて裏返ります。
- 作例から読み込む値がテキストなら `textContent` で設定します。外部入力をHTMLとして挿入しないでください。

次は単語と意味だけの最小例です。罫線や効果音は省いています。0.6.0の [peellib.css](src/peellib.css) と [peellib.js](src/peellib.js) をHTMLの隣に置き、次のコードを `<body>` に貼り付けます。[ほかの4つの実演](site/flip.html)も同じライブラリを使います。

```html
<link rel="stylesheet" href="peellib.css">
<script src="peellib.js"></script>

<div id="card" style="max-width: 420px; text-align: center">
  <div data-peellib-page style="padding: 5rem 1rem">FLIP</div>
  <div data-peellib-page style="padding: 5rem 1rem">裏返す</div>
</div>
<script>
  const card = Peellib.mount(document.getElementById("card"), {
    mode: "flip", material: "cardstock", sound: false,
    orime: { label: "意味を見る" },
    kaeshi: { label: "単語に戻る" }
  });
</script>
```

表と裏はCSSで同じ大きさにします。右下の角をタップするかドラッグすると裏へ、左下の角で表へ戻ります。半分に届く前に離すと元の面に戻ります。`cardstock` は中央の縦軸で一枚ごと回転します。`material` を省くと薄紙になり、折り目がつきます。

`card.flip()` で両面を切り替え、`card.flip({ immediate: true })` で即時に切り替えます。`card.index` は表が 0、裏が 1 です。両面のHTML要素をそのまま使うので、入力値やボタンのイベントも残ります。2面目を裏面として使い、投影の指定と `wrapAround` は無視します。

親の直下の `data-peellib-page` は2面に限ります。面数が合わない場合は `peellib:error` に理由 `invalid-face-count` を通知します。初期化時は `undefined` を返し、`refresh()` 時は操作を解除して元のHTML表示に戻します。

## サンプル2 時間と音を指定する

抽選券の右上をタップすると、ドラムロールとともに1.56秒かけてめくれます。当選音は開き切ったときに鳴ります。ドラッグした場合は、指を離してから開き切るまでの時間を `settleMs` で指定します。左上から戻すときは無音です。

```html
<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>抽選券</title>
  <style>#book > [data-peellib-page] { min-height: 12rem; padding: 2rem; }</style>
</head>
<body>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/peellib@0.6.0/src/peellib.css" integrity="sha384-Q+lx6ErCCke7jPAdnjLI4B2fORc9tv1qDG8juqOtI8vvfrYd02J7kgri2Mohv6QA" crossorigin="anonymous">
  <script src="https://cdn.jsdelivr.net/npm/peellib@0.6.0/src/peellib.js" integrity="sha384-Uo5QgJSyLUTHLWBwomK019n8K5pP24one28e3TJGEw5HxCLpTjNq7w5dpTjD7+GG" crossorigin="anonymous"></script>

  <div id="book">
    <div data-peellib-page>抽選券</div>
    <div data-peellib-page>当選！</div>
  </div>
  <script>
    Peellib.mount(document.getElementById("book"), {
      material: "cardstock",
      backing: { color: "#efe0af" },
      orime: {
        label: "めくる", size: "24%",
        durationMs: 1560, settleMs: 1020,
        sound: "https://takeshiue.github.io/peellib/docs/reveal-demos/drum-roll.wav",
        completeSound: "https://takeshiue.github.io/peellib/docs/reveal-demos/winner.wav"
      },
      kaeshi: { label: "戻す", corner: "top-left", size: "24%", sound: false }
    });
  </script>
</body>
</html>
```

## サンプル3 ページ番号を表示する

海辺からウミガメまで、写真をめくるたびに `1 / 5` から `5 / 5` まで番号が変わります。`controls.pageStatus` に表示先を指定すると、最初の番号も移動後の番号も Peellib が更新します。

[写真のフォルダー](site/hero-photos)を `demo.html` の隣に `hero-photos` の名前で置くか、各 `src` と `alt` を自分の写真に合わせてください。

```html
<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>海に潜る</title>
  <style>#book img { width: 100%; aspect-ratio: 3 / 2; object-fit: cover; }</style>
</head>
<body>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/peellib@0.6.0/src/peellib.css" integrity="sha384-Q+lx6ErCCke7jPAdnjLI4B2fORc9tv1qDG8juqOtI8vvfrYd02J7kgri2Mohv6QA" crossorigin="anonymous">
  <script src="https://cdn.jsdelivr.net/npm/peellib@0.6.0/src/peellib.js" integrity="sha384-Uo5QgJSyLUTHLWBwomK019n8K5pP24one28e3TJGEw5HxCLpTjNq7w5dpTjD7+GG" crossorigin="anonymous"></script>

  <div id="book" style="max-width: 540px">
    <img data-peellib-page src="hero-photos/lagoon.webp" alt="上空から見た白い砂浜と青緑の海">
    <img data-peellib-page src="hero-photos/wave.webp" alt="波が目の前で砕けて白いしぶきが上がる">
    <img data-peellib-page src="hero-photos/rays.webp" alt="水中から見上げた水面に差し込む光">
    <img data-peellib-page src="hero-photos/shoal.webp" alt="サンゴ礁のそばを泳ぐオレンジ色の魚の群れ">
    <img data-peellib-page src="hero-photos/turtle.webp" alt="サンゴ礁の上で顔を上げるウミガメ">
  </div>
  <output id="peel-count" aria-live="polite"></output>
  <script>
    Peellib.mount(document.getElementById("book"), {
      controls: { pageStatus: "#peel-count" },
      backing: { mode: "front", opacity: 0.66, color: "#fffefa" },
      orime: { label: "めくる", size: "35%", durationMs: 820, settleMs: 320 },
      kaeshi: { label: "前の写真に戻る", size: "35%", durationMs: 620, settleMs: 320 }
    });
  </script>
</body>
</html>
```

## サンプル4 前へ・次へを表示する

サンプル3の写真はそのままに、`<output` から最後の `</script>` までを次のコードに置き換えます。前の写真に戻るボタンと番号は `controls` に接続します。最後の写真では「めくる」が「最初から」に変わり、押すと1枚目に戻ります。

```html
<button type="button" id="previous">前の写真に戻る</button>
<output id="peel-count" aria-live="polite"></output>
<button type="button" id="next">めくる</button>
<script>
  const next = document.getElementById("next");
  const reader = Peellib.mount(document.getElementById("book"), {
    controls: { previous: "#previous", pageStatus: "#peel-count" },
    backing: { mode: "front", opacity: 0.66, color: "#fffefa" },
    orime: { label: "めくる", size: "35%", durationMs: 820, settleMs: 320 },
    kaeshi: { label: "前の写真に戻る", size: "35%", durationMs: 620, settleMs: 320 },
    onPageChange({ to }) {
      next.textContent = to === reader.pageCount - 1 ? "最初から" : "めくる";
    }
  });
  next.addEventListener("click", () => reader.goTo((reader.index + 1) % reader.pageCount));
</script>
```

最初に戻る動作が不要なら、`controls` に `next: "#next"` を加え、`onPageChange` とクリック処理を省けます。標準のボタンを自動で作る場合は `controls: ["previous", "pageStatus", "next"]` を使います。

## PDFをめくる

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

- PDF.jsは同一オリジンに配置します。動作確認に使った版は **6.5.438** です。`pdfjs-dist` の `build/`、`cmaps/`、`standard_fonts/`、`wasm/`、`iccs/` とライセンスを元の構成で配置します。閲覧者が書き込めず外部にリダイレクトしない固定のフォルダーを指定してください。PDF.jsの版選択と更新は組み込み側で行います。[PDF.js公式のセットアップ](https://mozilla.github.io/pdf.js/getting_started/)
- 外部配信は `https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/` のみ受け付けます。本体・ワーカーに加え、必要な文字対応表（CMap）と標準フォントも使用前にSHA-384を検証します。CDNではWasmと外部ICCプロファイルを使わないため、一部の画像や色の再現に制限があります。CSPでBlobからのスクリプト読み込みを制限する場合も同一オリジンに配置してください。
- 補助データはページの描画時にも取得します。初期化成功後でも検証できなければ表示を停止し、画面と `peellib:error` で通知します。復旧後は `viewer.load(source)` で開き直せます。
- 紙をめくる効果の描画に失敗した場合は、現在の面を保ち、前後ボタンで直接切り替える方式に移ります。拡大も引き続き使えます。
- PDFは **50 MiB（52,428,800バイト）以下、500ページ以下** です。URLの場合も容量を確認しながら全体を取得してから開きます。別のサイトからPDFを取得する場合はCORSの許可が必要です。読み込みに失敗すると `ready` や `load()` は `false` を返し、画面と `peellib:error` には定型文が表示・通知されます。
- 既定の操作は `fitPage`、`fitWidth`、`zoomIn`、`zoomOut`、`previous`、`pageStatus`、`next` です。`controls` に配列か自作要素の対応表を渡せます。空配列では標準コントロールを省けます。数字キー 1〜4 は `numberedShortcuts: true` で有効になります。
- 初回は `sound: true` でオン、省略はオフです。`navigation` に `data-peellib-sound` 付きのチェックボックスを含む要素を渡すと、初回は設定値、次の `load()` では利用者の選択、`destroy()` 後は元のチェック状態になります。
- PDF版の `mount()` は表示先・配信元・操作要素の不備で `TypeError`、重複初期化や本体未読込で `Error` を同期的に投げます。セレクター自体の構文が不正な場合はブラウザの構文例外です。初期化は `try…catch` で扱います。
- 文書を開けないと `viewer.ready` または `viewer.load(source)` が `false` に解決します。表示先の `peellib:error` で `detail.phase` が `pdf-load` のとき、`detail.message` に案内が入ります。後から補助データの検証に失敗した場合も通知されます。原因を解消して `load()` を再実行できます。
- ボタンを使わない操作と拡大・移動については[PDFの仕様](SPECIFICATION.ja.md#pdfのページ)を参照してください。
- `viewer.ready` はPDFの初期化結果を `Promise<boolean>` で返します。選択したファイルを開くには `viewer.load(file)`、解放には `viewer.destroy()` を使います。URLで配信する例はHTTP(S)で開いてください。

[PDFデモのHTML](site/pdf-peel.html) · [見本PDF「Alder Bay」](site/pdf-peel-sample.pdf)。見本はオリジナルの文章と図版を収めた10ページの英語ガイドで、PDF内にMITライセンスを掲載しています。

## APIリファレンス

### 初期化とコントローラー

`Peellib.mount(element, options?)` に紙面の親要素を渡します。成功時はコントローラーを返し、条件を満たさなければ `undefined` を返します。同じ親を再設定する場合は、先に `reader.destroy()` を呼びます。

紙面は `.peellib-mounted > [data-peellib-page]` で枠を消して背景を設定します。単独のクラスよりこの指定が優先されます。紙色は親の `--peellib-paper` で変えられます。枠や背景画像を残すときは内側の要素に指定します。

ページのHTML、裏面画像、音源、PDFのURLには信頼できる値を指定してください。外部URLを指定すると、閲覧者のブラウザからその配信元へ通信します。利用者が選ぶ場合は自サイトで許可した素材に限定し、入力文字は `textContent` で表示します。 画像・音声の設定は相対URL、HTTP(S)、ファイル、Blob URL、用途に合ったデータURLに対応します。データURLは画像ならPNG、JPEG、WebP、GIF、AVIF、音なら音声形式です。`audioBase` はディレクトリです。ユーザー名やパスワードを含むURLは使えません。配信元そのものをライブラリが審査するわけではありません。

| API | 動作 |
| --- | --- |
| `reader.index` | 確定した現在ページの添字。読み取り専用で、最初の面は `0`。めくり途中と取り消し時は元の値を保持する。 |
| `reader.pageCount` | 初期化時または最後の `refresh()` で数えたページ数。読み取り専用。 |
| `reader.refresh()` | 親要素の直下にある `data-peellib-page` を読み直し、表示位置と操作ボタンを更新する。 |
| `reader.goTo(index, { immediate, returning }?)` | `index` の面へ移動。たとえば `goTo(1)` は2枚目。`immediate: true` で即時表示、`returning: true` で返しの向きを指定。 |
| `reader.flip({ immediate }?)` | Flip 専用。表裏を切り替える。引数を省くとアニメーション付き。 |
| `reader.setWrapAround(enabled)` | Peel の循環を切り替えます。Flip にもメソッドはありますが、循環は常に無効です。 |
| `reader.destroy()` | 操作、音声、監視を片付け、各ページの属性を元に戻す。追加・削除したページはそのまま残す。 |

`Peellib.attach(options)` は、角の要素を自前で用意する既存実装向けの低水準APIです。公開フック・完了音・複数角を設定する例では `mount()` を使います。

`attach()` では、渡した `pages` 配列を直接変更したら `refresh()`、別の配列に切り替えるときは `refresh(newPages)` を呼びます。以降の `refresh()` は最後に渡した配列を読み直します。更新時に要素以外の値や重複した要素を渡すと、表示を変えずに `TypeError` が発生します。

### ページの追加・削除・並べ替え

サンプル1の最後の `<script>` を次の内容に置き換えます。DOMの変更をまとめてから `refresh()` を1回呼びます。2枚目が表示されたまま、右上の角から3枚目へ進めます。

```js
const book = document.querySelector("#book");
const reader = Peellib.mount(book, { sound: false });
if (reader) {
  reader.goTo(1, { immediate: true });
  const page = document.createElement("article");
  page.dataset.peellibPage = "";
  page.textContent = "3枚目";
  book.append(page);
  reader.refresh(); // index = 1, pageCount = 3
}
```

- 表示中の要素が残っていれば、順番が変わっても同じ要素を表示します。削除された場合は、変更前の順で次に残っている面、なければ直前に残っている面を表示します。全ページを入れ替えた場合は元の添字を新しい範囲に収めます。
- Peel の初回の `mount()` には2枚以上必要です。更新後に1枚ならその面を表示し、0枚なら `index` は `-1`、ページ表示は空欄です。どちらも循環設定にかかわらず角を隠し、前後ボタンを無効にします。ページを追加して再び `refresh()` を呼ぶと操作を再開できます。
- 角や影などの操作用要素も親の直下にあるため、追加・削除はページ要素だけを対象にしてください。対象から外れた面の `hidden` と `inert` は元に戻ります。
- フォーカスのある面を削除したときや、0枚・1枚になって操作中の角や前後ボタンが使えなくなったときは、親要素にフォーカスを戻します。
- 目次を使う場合、更新で表示する面が変わると、履歴を増やさずにURLのハッシュを更新します。移動先に目次リンクがなければ元の面のハッシュを外します。無関係なハッシュは保持します。
- 更新自体では `onPageChange` は呼ばれません。独自のカウンターは更新後の `reader.index` と `reader.pageCount` で再表示してください。標準のページ表示は自動で更新されます。

### 折り目（Orime）と返し（Kaeshi）

折り目は次へ進む角で、オプション名は `orime` です。返しは前へ戻る角で、オプション名は `kaeshi` です。同じ方向の角は設定を共有します。表は Peel の既定値です。Flip は右下から始まり、返しは同じ高さの反対側、サイズは72px、往復とも660msです。英語では Back / Front、それ以外では裏へ / 表へと表示し、硬いカードは矢印を省きます。

| オプション | 値と動作 | 既定値 |
| --- | --- | --- |
| `corner` / `corners` | `top-left`、`top-right`、`bottom-left`、`bottom-right`。1か所は `corner`、複数は `corners`。両方指定すると `corners` が優先。 | 折り目は `"top-right"`。返しは `"auto"` で折り目の対角。 |
| `size` | CSS pxの数値・文字列、または紙面の短辺に対する割合。上限は短辺の半分。 | `"10%"` |
| `label` / `arrow` | 文字列と矢印の有無。矢印だけなら `label: ""`、`arrow: true`。矢印は厚紙のFlipだけ既定でオフ。 | 最も近い `lang` が `en` または `en-US` などなら、Peel は Peel／Back、Flip は Back／Front。それ以外は、めくる／貼り戻す、裏へ／表へです。 |
| `font` / `fontSize` / `textColor` | 書体、CSS pxでの文字サイズ、CSSの文字色。 | `"system-ui, sans-serif"` / `13` / `"#52625c"` |
| `durationMs` | クリック・タップ・キー操作、通常の `goTo()` によるめくりの時間。 `0` は即時切り替え。 | [素材別の既定値](#素材別の既定値) |
| `settleMs` / `cancelMs` | ドラッグ後の確定と取り消しにかける時間（ミリ秒）。`0` は即時。負数・数値以外・非有限値は各既定値に戻ります。 | `240` / `160` |
| `sound` | めくり中の音。 `true` は標準音、`false` は無音、文字列は音源URL。 | 全体の音設定に従う。 |
| `completeSound` | 完了音のURL。折り目と返しで個別に指定できる。 | `false` |

同じ角を `orime` と `kaeshi` の両方に設定することはできません。同じ方向で位置が重複した場合も初期化エラーです。`corners` は有効な位置を1〜4件含む配列で指定します。無効な単一の `corner` は既定位置に戻ります。

操作した角の相手側は、対角、同じ高さの角、設定順の先頭の順で選びます。APIで移動する場合は、その方向の先頭の角を使います。

### 紙面全体の設定

| オプション | 動作 |
| --- | --- |
| `mode` | `"peel"`（既定）は次のページに進む。`"flip"` は一枚を裏返す。 |
| `badge` | [厚紙のバッジ](SPECIFICATION.ja.md#厚紙のバッジ任意)の任意設定。背景、不透明度、枠線と丸み、余白、影、表示の有無を表裏共通で指定。 |
| `material` | `thinPaper`（既定）、`cardstock`、`sticker`、`cottonBroadcloth`。 |
| `wrapAround` | `true` で最初と最後をつなぐ。既定は `false`。 |
| `navigation` | ページ移動用のリンクなどを含む要素。移動先の各ページに `id` を付け、それに対応する `href="#id"`、ページ数表示の `data-peellib-status`、音の切り替えの `data-peellib-sound` チェックボックスを同期する。既定は未指定。 |
| `controls` | 表示する標準操作の配列、または既存要素を接続する対応表。HTMLの操作名は `previous`、`next`、`pageStatus`。既定は未指定。 |
| `buttonTurn` | `"immediate"` で前後ボタンによる移動を即時表示する。既定はめくり演出。 |
| `backing` | `mode` は `none`（透けなし）、`front`（表が透ける）、`next`（次の面が透ける）、`custom`（専用の裏面）。`color`、`image`、`textColor`、`content` で調整する。`content` の要素は文字と最大8枚の画像へ変換する。 |
| `showThrough` / `backing.opacity` | 透けの濃さ（0〜1）。`backing.opacity` が優先。モード未指定時は、透けが正の値なら `front`、0なら `none`。 |
| `shadows` | `castShadow`、`selfShadow`、`contactShadow` を個別に設定。`false` または `{ opacity, width }`。接触影は `height` も指定できる。既定は3種類とも有効。 |
| `edge` / `edgeColor` / `drape` / `lighting` | 断面の厚さ（CSS px）、断面色、たわみ、折り線の光。`lighting` は `{ highlight, spread }`。 |
| `sound` / `audioBase` | 全体の音と標準音源の基準ディレクトリ。初期状態はオン。標準音源はJSと同じ階層の `audio/` を参照する。 |

初期表示はURLのハッシュと一致する `id` があればその面を開きます。目次を渡した場合は履歴操作にも追従し、目次のリンクに対応する面へ移動すると、そのハッシュを履歴に追加します。

#### 素材別の既定値

表の時間と影は Peel の設定です。Flip は2面目を裏に使います。投影、たわみ、3種類の影は適用されず、`cardstock` だけが硬い動きになります。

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

### フック

フックは `mount()` の第2引数に関数として渡します。ページ番号を同期するなら `onPageChange`、特定の面へのめくりが完了したときだけ処理するなら `onTurnComplete` を使います。

角の操作と通常の `goTo(index)` は、めくりとして通知されます。目次・ブラウザー履歴・`goTo(index, { immediate: true })` は直接移動です。

| フック | 呼ばれるタイミング |
| --- | --- |
| `onTurnStart(info)` | 角や通常の `goTo()` からめくりを開始したとき。ドラッグでは、めくる方向に7 CSS px以上動いて折りを描き始めたとき。 |
| `onPageChange(info)` | 表示する面が変わり、`reader.index`、フォーカス、角のボタン、目次を更新したあと。 |
| `onTurnComplete(info)` | めくり先の面が確定したあと。 |
| `onTurnCancel(info)` | 開始済みのめくりを取り消し、折りとめくり中の音を片付けたあと。 |

#### 操作別の通知順

| 操作 | `animated` | 通知順 |
| --- | --- | --- |
| 角の操作または通常の `goTo(index)` でめくりを完了 | `true` | `onTurnStart` → `onPageChange` → `onTurnComplete` |
| 動きを減らす設定または `durationMs: 0` でめくりを即時完了 | `false` | `onTurnStart` → `onPageChange` → `onTurnComplete` |
| めくりを取り消し | `true` | `onTurnStart` → `onTurnCancel` |
| 直接移動で別の面を表示 | `false` | `onPageChange` |
| 初期表示、範囲外・整数以外の指定、同じ面への移動 | — | 新しい移動の通知なし |

動きを減らす設定（`prefers-reduced-motion`）ではドラッグ中の折りの描画も省きます。開始しためくり1回につき、完了または取り消しのどちらかを1回通知します。

#### フックに渡される値

| フィールド | 型と意味 |
| --- | --- |
| `from`, `to` | 0始まりの整数。元の面と移動先。取り消し時の `to` は予定していた移動先。 |
| `direction` | `"forward"`（前進）または `"back"`（後退）。 |
| `animated` | 真偽値。折りの描画を伴う操作は `true`、即時切り替えは `false`。 |
| `reason` | `onTurnCancel` だけに渡す取り消し理由。 |

| 操作 | `direction` の決まり方 |
| --- | --- |
| 角の操作 | 折り目（Orime）は `"forward"`、返し（Kaeshi）は `"back"`。循環時も同じ。 |
| 通常の `goTo()` で `returning` を指定 | `true` は `"back"`、`false` は `"forward"`。 |
| 直接移動、または `returning` を省略した `goTo()` | `to > from` なら `"forward"`、それ以外は `"back"`。 |

#### 取り消し理由

| `reason` | 条件 |
| --- | --- |
| `threshold` | 確定に必要な距離に達する前にドラッグを離した。 |
| `pointer-cancel` | ポインター操作が中断されたか、ポインターキャプチャーを失った。 |
| `resize` | ドラッグ中にウィンドウサイズが変わった。 |
| `superseded` | 別の有効な移動要求が、進行中のめくりを中断した。現在の面を指定する `goTo()` も含む。 |
| `refresh` | `reader.refresh()` で進行中のめくりを取り消し、紙面を更新した。 |
| `destroy` | `reader.destroy()` で進行中の操作を破棄した。 |
| `render-error` | 描画中のエラーにより中断した。 |

確定アニメーション中にウィンドウのサイズが変わった場合は、その場で完了を通知します。

#### フック内からの操作

- `goTo()` は実行中の通知が終わった後に処理します。同じ通知の組で複数回呼ぶと、最後の有効な要求を採用します。
- `refresh()` と `destroy()` も通知後に処理します。優先順は `destroy()`、`refresh()`、`goTo()` で、優先度の低い要求は破棄します。
- フックの戻り値は使いません。同期例外は [エラーイベント](#エラーイベント) で通知し、残りの処理を続けます。

### 音の再生条件

- カスタム音源の相対URLはHTML文書のベースURLから解決します。標準音源を別の場所に配置するなら `audioBase` を指定します。
- めくり中の音は動きに合わせて再生速度を調整します。完了音は表示が確定したあと、元の速度で1回鳴ります。アニメーションを省いためくりでも完了音は再生対象です。
- 初期表示・直接移動・取り消しでは完了音は鳴りません。同じ紙面で次のめくりを始める、消音する、または `destroy()` を呼ぶと完了音が止まります。
- 完了音は `data-peellib-sound` のチェック状態に従い、チェックボックスがない場合は全体の `sound` に従います。完了音が読み込めない場合も、ページ切り替えやフックは続行します。

### エラーイベント

`peellib:error` は紙面の親要素に直接リスナーを登録して受け取ります。初期化時のエラーも受け取るには `mount()` より先に登録します。

| 初期化結果 | 戻り値 | `detail.phase` |
| --- | --- | --- |
| 初期化成功、新規マウント | コントローラー | — |
| 対象がない、マウント済み、対応機能またはCSSがない、Peel のページが2面未満 | `undefined` | イベントなし |
| Flip の面数が2以外 | `undefined` | `"configuration"` |
| `controls` や `corners` が不正、または位置が重複 | `undefined` | `"configuration"` |
| マウント中の処理が失敗 | `undefined` | `"mount"` |

| `detail` | 内容 |
| --- | --- |
| `phase` | エラー箇所。上記に加え、フックの同期例外は `"hook"`、折りの描画に失敗した場合は `"render"`。 |
| `reason` | `"configuration"` で `"invalid-corners"`、`"duplicate-corner"`、`"invalid-controls"` または `"invalid-face-count"`。 |
| `count` | `"invalid-face-count"` のときの対象面数。 |
| `corner` | 位置の重複時に、その位置。 |
| `hook` | `"hook"` のときに、例外が起きたフック名。 |
| `message` | `invalid-controls` の設定不備、またはPDFの `pdf-load` の案内。 |

フックや描画のエラーには、元の例外オブジェクトを含めません。

補助処理の `phase` は音の準備 `sound-load`、開始 `sound`、停止 `sound-stop`、ポインター捕捉 `pointer`、履歴 `history`、表示同期 `change`、折り目の更新 `fold` です。

開始通知で `destroy()` を呼ぶと、進行中のターンを取り消し、音の再生と移動を止めます。取り消し通知で破棄を予約した場合も、次のターンは開始しません。描画開始時の失敗では、ページ変更・完了の通知と履歴追加を行いません。表示領域がまだゼロの場合は描画を省き、直接移動します。

## キーボード操作

| フォーカス位置 | 操作 |
| --- | --- |
| 折り目・返しの角 | `Tab` で角に移り、`Enter` または `Space` でその角を使う。 |
| 角または目次のリンク | `←` で戻り、`→` で進む。 |
| 目次のページリンク | `Enter` で指定ページを直接表示する。 |

循環がオフの場合、先頭と末尾では移動できない角を隠します。フォーカス中の角が隠れたら、操作できる角にフォーカスを移します。

## 対応ブラウザー

初期化には JavaScript、Pointer Events、`AbortController`、CSS の `clip-path: polygon()`、`peellib.css` が必要です。`ResizeObserver` が使えない場合は、ウィンドウのリサイズ時に角を更新します。JavaScriptが無効、または初期化できない場合、元のHTMLをそのまま読めます。

| 検証環境 | 確認範囲 |
| --- | --- |
| Windows版 Chrome 158・Edge 158 | キー操作、ドラッグ、次ページの透け、JavaScript無効時の表示。 |
| Windows版 Firefox 161.0.1 | 3つの発表デモのクリック、完了音、抽選券の返しとドラムロール。 |
| Android相当の画面幅・タッチ | Windows版Chromeでのエミュレーション。Android実機とSafariは未検証。 |

## 変更履歴

- **0.6.0** — 2面のHTMLを使って一枚を裏返す Flip を追加。薄紙と硬いカードに対応し、既定の Peel の動作を維持しました。

- **0.5.4** — 標準のREADMEを英語にし、日本語版を分けました。AI向けの導入手順と、実演からコピーできる短いコード例を追加しました。ライブラリ本体の変更はありません。
- **0.5.3** — CDNのCMapと標準フォントの検証を追加。めくりの描画失敗後もPDFの前後移動と拡大を維持。
- **0.5.2** — PDF.jsの配信元と完全性の検証、PDFの容量・ページ数の上限、エラー表示の保護を追加。
- **0.5.1** — 更新時のフォーカスとURL履歴、`attach()` に渡した配列を直接変更したときの表示位置を修正。
- **0.5.0** — HTMLのページを追加・削除・並べ替えしたあとに表示位置を維持する `reader.refresh()` を追加。
- **0.4.0** — HTMLの前後ボタンとページ番号の接続、PDF用の追加機能と見本PDFを追加。
- **0.3.1** — npm向けの配布設定と導入手順を追加。
- **0.3.0** — フック、完了音、現在位置と総ページ数を追加。Pagesに当選・新商品・クイズの発表デモを追加。ライブラリをMITに変更。
- **0.2.0** — 折り目と返しの角を、それぞれ複数指定できるように変更。
- **0.1.0** — 初版。

ライブラリは同梱の標準音（`src/audio/`）を含め、0.3.0から [MIT](LICENSE) で配布します。
