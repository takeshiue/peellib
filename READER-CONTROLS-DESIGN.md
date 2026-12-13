# peellib 操作コントロールの設計

- 状態：0.4.0で初版実装
- 対象：HTMLリーダー、PDFリーダー、組み込み用サンプル
- 参照：[現行API](README.ja.md#apiリファレンス) · [PDF試作](site/pdf-peel.html) · [週刊漫画誌の試作メモ](WEEKLY-MANGA-NOTES.md)

## 1. 方針

PDFは、表示先、PDF、組み込み先が用意したPDF.jsの配置先を指定するだけで読み始められるようにする。既定の操作には「ページ全体」「幅に合わせる」「さらに拡大する」「一段戻す」「前へ」「次へ」と、ページ番号の7項目を含める。画面に出す項目、位置、見た目を変えたい制作者は、それぞれ必要な範囲で変更できる。

HTMLリーダーでは「前へ」「次へ」「ページ番号」を共通機能とする。PDFの拡大、紙面移動、高解像度での再描画は、PDFリーダーの入口に置く。

## 2. 呼び出し方

PDFリーダーのスクリプトと標準CSSを読み込んだページで使う。配布ファイルと最短構成は[README](README.ja.md#pdfをめくる)を参照。

### PDF.jsを用意する

| 方法 | 制作者の手順 | `pdfjsBaseUrl` の例 |
| --- | --- | --- |
| 互換用のCDNを使う | 右記の固定版に限り本体・ワーカー・CMap・標準フォントのSHA-384を検証する。Wasmと外部ICCは無効。 | `https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/` |
| 自サイトに配置する | 対応する修正版の `pdfjs-dist` をnpmから取得し、`build/`、`cmaps/`、`standard_fonts/`、`wasm/`、`iccs/` を元の構成で置く。配布時のライセンス文面と該当する表示も保持する。 | `/assets/pdfjs/` |

0.5.2から `pdfjsBaseUrl` は同一オリジンまたは上記固定版に限定する。HTTP(S)のデモは `site/pdfjs/`（Pagesでは `docs/pdfjs/`）を使う。Pagesの準備時にアーカイブのSHA-256を検証して展開する。ローカルでHTMLを直接開く場合は上記CDNを使う。

0.5.3から互換用のCDNでは、PDF.jsの `BinaryDataFactory` を通してCMapと標準フォントを取得する。固定版を更新するときは、検証済みアーカイブ内の本体・ワーカーと `cmaps/*.bcmap`、`standard_fonts/*.pfb`、`standard_fonts/*.ttf` のSHA-384を `src/peellib-pdf.js` の `integrityByPath` に反映する。検証できないリソースがあれば文書の表示を止める。めくり効果自体が描画できない場合は、現在位置を保ったまま直接移動へ切り替える。

`source` はPDF.jsの取得先とは独立して指定する。FileとURLの上限は50 MiB、500ページ。URLは応答ヘッダーと受信したバイト数を確認し、取得が完了してからPDF.jsに渡す。エラー表示とイベントには固定文言を使う。

PDF.jsのバージョン選択と更新は組み込み側が担当し、peellibの案内には動作を確認した版と配置手順を載せる。サイトを訪れる読者は、サイト側に用意されたPDFを開く操作だけを行う。 [PDF.js公式の導入案内](https://github.com/mozilla/pdf.js/wiki/Setup-pdf.js-in-a-website#npm)

### 既定の7項目を使う

```html
<div id="catalog"></div>
<script>
  PeellibPdf.mount("#catalog", {
    source: "./catalog.pdf",
    pdfjsBaseUrl: "/assets/pdfjs/",
  });
</script>
```

標準の配置では、PDFの上に拡大の4操作、下に「前へ」「現在ページ / 総ページ数」「次へ」を置く。操作は紙面の枠の外側にあり、PDFと一緒に拡大・スクロールしない。標準コントロールの位置をCSSで調整できる。

### 標準のうち表示する項目だけ指定する

```js
PeellibPdf.mount("#catalog", {
  source: "./catalog.pdf",
  pdfjsBaseUrl: "/assets/pdfjs/",
  controls: ["fitWidth", "zoomIn", "previous", "pageStatus", "next"],
});
```

配列には表示したい操作名だけを書く。各領域内では指定順に並ぶ。空配列 `[]` で操作表示を省き、公開メソッドで操作できる。拡大を提供する場合は「ページ全体」か「一段戻す」など、元の表示へ戻る手段を設ける。

### 好きな位置に置いた既存のボタンを使う

```html
<aside class="document-tools" aria-label="PDFの操作">
  <button type="button" id="catalog-zoom">拡大する</button>
  <button type="button" id="catalog-reset">ページ全体</button>
</aside>
<div id="catalog"></div>
<nav aria-label="ページ移動">
  <button type="button" id="catalog-prev">前へ</button>
  <output id="catalog-position"></output>
  <button type="button" id="catalog-next">次へ</button>
</nav>
```

```js
PeellibPdf.mount("#catalog", {
  source: "./catalog.pdf",
  pdfjsBaseUrl: "/assets/pdfjs/",
  controls: {
    zoomIn: "#catalog-zoom",
    fitPage: "#catalog-reset",
    previous: "#catalog-prev",
    pageStatus: "#catalog-position",
    next: "#catalog-next",
  },
});
```

オブジェクト形式では接続する要素を操作ごとに指定する。指定値はCSSセレクターまたはDOM要素。ヘッダー、サイドバー、下部の固定バーなど、同じHTML文書内の任意の場所に置ける。接続された自作要素は作者のCSSで色、形、寸法、位置を変えられる。

## 3. 操作と状態

| 画面の表示 | 指定名 / 呼び出し | 動作 |
| --- | --- | --- |
| ページ全体 | `fitPage` / `viewer.fitPage()` | 現在ページの全体を表示し、角からのドラッグめくりに戻す。 |
| 幅に合わせる | `fitWidth` / `viewer.fitWidth()` | 現在ページの幅をPDF表示枠に合わせる。縦に収まらない部分は枠内でスクロールする。 |
| さらに拡大する | `zoomIn` / `viewer.zoomIn()` | 1段上げる。基準は幅合わせの100%。試作と同じ125%、150%、200%、250%、300%を使う。ページ全体から直接押したときは125%を表示する。 |
| 一段戻す | `zoomOut` / `viewer.zoomOut()` | 1段下げる。幅合わせからはページ全体へ戻る。最小では無効。 |
| 前へ | `previous` / `viewer.previous()` | 前のページへ進む。先頭では無効。 |
| 次へ | `next` / `viewer.next()` | 次のページへ進む。末尾では無効。 |
| ページ番号 | `pageStatus` / `viewer.index`、`viewer.pageCount` | 確定した位置を `3 / 12` の形式で表示する。APIの添字は0始まり。 |

- ドラッグ中、取り消したとき、倍率だけを変えたときは、ページ番号を進めない。ボタン、角、目次、公開APIからのページ移動は確定後に同じ表示へ同期する。HTMLリーダーで循環設定を有効にした場合は、先頭・末尾でも移動できる。
- ページ全体からボタンで前後に移動すると、標準サンプルではめくり演出を使う。制作者は `buttonTurn: "immediate"` でボタン移動を即時にできる。即時移動の通知は既存の `goTo(..., { immediate: true })` と同じ扱いにする。
- PDFの拡大中はドラッグやスクロールで紙面を動かす。前後ボタンは倍率を保ち、移動先の上端から表示する。再描画を待つ間は前後ボタンとページ番号を使え、同じページをさらに拡大するときは視野の中心を保つ。
- 読み込み中は操作ボタンを無効にし、読み込みに成功した時点で状態を反映する。1ページだけのPDFでも拡大の4操作は利用できる。前後ボタンは無効とする。
- 標準ボタンはネイティブの `button` を使い、ページ番号は `output` で通知する。使えない操作は `disabled`、現在の表示方式は該当するボタンの `aria-pressed` で示す。ページ切り替えで押したボタンが無効になる場合は、利用できる反対側のボタンへフォーカスを移せるようにする。
- 数字キー `1`〜`4` は `numberedShortcuts: true` で有効にする。ビューアー内か接続した操作要素にフォーカスがあるときに限り、フォーム入力中は処理しない。番号の見せ方とキーヒントはサンプルのHTMLで変更できる。

## 4. 既存ライブラリとの接続

| 入口 | 制作者が指定するもの | ライブラリが担当するもの |
| --- | --- | --- |
| `Peellib.mount(paper, options)` | 今までどおり紙面要素を渡す。追加で `controls` に `previous`、`next`、`pageStatus` を指定できる。 | 既存のめくりエンジン、移動、ページ状態の同期。標準要素の配列指定では紙面直後にナビゲーションを置く。 |
| `PeellibPdf.mount(root, options)` | 表示先セレクターまたは要素、`source`、`pdfjsBaseUrl` を渡す。PDFはURLまたは `File`。 | 指定先にあるPDF.jsでの読み込み、PDFの表示枠、既定の7操作、拡大と再描画。内部のページ移動にはpeellibを使う。 |

- 既存の `navigation` と `data-peellib-status` は従来どおり動作する。新しい `controls.pageStatus` と同じ要素を参照する場合は、一度だけ同期する。既存の `Peellib.mount()` 呼び出しでは、追加コントロールの表示は `controls` で有効にする。
- PDFの `mount()` はコントローラーを返す。準備状態は `viewer.ready` で確認できる。利用者にPDFを選ばせる場合は `viewer.load(file)` を呼び、表示を差し替える。再読み込みで前の描画を打ち切り、古い結果で現在の画面を上書きしない。
- 同一文書に複数のリーダーを置ける。標準操作は各リーダーのルート内に作り、自作要素は1つのリーダーに接続する。見つからないセレクター、複数に一致するセレクター、重複して割り当てた要素は、初期化時に対象の操作名付きで報告する。ページ番号には `output` などの専用の要素を指定する。
- `destroy()` で追加したイベント、描画処理、標準コントロールを片付け、自作要素の元の状態とページ番号表示を復元する。操作の接続中も、自作要素のDOM上の位置、ボタンの文言、クラスは作者が管理する。
- 標準CSSは対象リーダーのクラスに限定する。標準ボタンの配色と角の丸みはCSSで上書きできる。配置の変更にはHTMLとCSSを使い、位置や色の個別のJavaScript設定を増やさない。
- peellib本体とPDF用の追加機能はPDF.jsの配布ファイルを持たない。PDF.jsの取得先は `pdfjsBaseUrl` で必ず指定する。未指定や不正な指定は `mount()` の設定エラーとして通知する。PDF.jsやPDFの読み込みに失敗した場合はビューアーに理由を表示し、URL指定のPDFには「PDFを開く」リンクを出す。選択した `File` はブラウザー内で読み込む。

## 5. 実装順と確認条件

1. HTMLリーダーに前後ボタンとページ番号の接続を追加する。既存の目次、角操作、循環、通知順、再初期化を回帰確認する。
2. PDF試作の読み込みと拡大をPDF用の入口へ移し、既定の7項目と公開メソッドを接続する。手順どおりに配置したPDF.jsで見本PDF、自分のPDF、1ページのPDFを確認する。未指定や配置ミスのときに原因を特定でき、設定を直して再試行できることも確認する。
3. 既定の全項目、一部だけ、すべて省略、サイドバーの自作ボタンという4つの呼び出し例を用意する。同じ画面上の2つのリーダーで、クリックとショートカットが独立して働くことを確認する。
4. PC幅とスマホ幅で、倍率を変えても有効なナビゲーション、ページ番号、元の表示へ戻る手段が使えることを確認する。スマホ実機でのタッチ操作と、高倍率時の描画待ちも確認する。

この設計は7項目の組み込みと状態同期を対象とする。ピンチ拡大、PDF内検索、文字選択、フォーム操作、見開き表示は後続の検討事項。
