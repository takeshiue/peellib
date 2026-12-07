# peellib 全体仕様書

- 作成日　2026-12-07
- 状態　公開前の最新版。制作者向けの設定形式や既定値で未確定の項目は末尾に記載。
- 対象　ブラウザー向けのめくりライブラリ `peellib`

公開前は、新しく合意した仕様を優先し、この仕様書を更新する。現行の試作・デモとの互換性は維持し、新しい仕様で影響を受ける既存の呼び出し方やデモの動作は変更時に確認する。

## 1. 目的と対象

制作者が用意した画像・文章・リンクなどのHTMLを、紙やシールのようにめくって次の内容を見せる。めくった後も紙の端をつかむように元へ戻せる。画像1枚、カード、複数ページのコンテンツに共通して使える構成とする。

最初に見せるのは制作者が置いたイラスト・写真・ページ本文。初期表示では角だけがわずかに浮いて見え、閲覧者が端の変化に気づけるようにする。案内の矢印と文字は角の近くに置く。

制作者は各ページの中身、素材、操作や裏面の設定を決める。閲覧者はマウス、タッチ、キーボードで操作する。次のページに見える色や画像はそのページ自身のHTMLで指定する。カード全体を背景から浮かせる影は設置先のCSSで調整できる。

## 2. 用語

| 用語 | 意味 |
| --- | --- |
| 折り目（`orime`） | 次のページへめくる起点となる角。 |
| 返し（`kaeshi`） | 前のページへ貼り戻す起点。めくった後に残した角を操作する。 |
| 表 | めくる紙の表側。制作者が配置したページ内容。 |
| 裏面 | めくっている紙の裏側。地色、光、透け、専用の内容を表示できる。 |
| 次のページ | めくった領域の奥から見える、次のHTML要素。複数ページでは現在位置によって変わる。 |

## 3. 操作と機能要件

| ID | 要件 | 完了条件 |
| --- | --- | --- |
| FR-01 | めくる | 折り目のクリック・タップで次のページへ進む。ドラッグではポインターの移動量と方向に沿って折り線の向きと開きが変わる。 |
| FR-02 | 途中で止める・取り消す | 押したまま止めるとその位置を保つ。ドラッグ中に戻すと紙も戻る。浅い位置で離すか操作がキャンセルされると元のページを維持し、十分に引いて離すとめくりが完了する。 |
| FR-03 | 貼り戻す | 次のページを見せた後も指定位置に小さな返しを残す。返しをクリック・タップするか、つかんで貼り戻すと前のページへ戻る。返しは、紙の端と淡い案内文字・矢印が目印。矢印は返しの外へ少し出せる。 |
| FR-04 | 複数ページと循環 | ページを指定順に表示する。ページ番号などのUIから直接移動できる。循環を有効にすると、末尾から先頭、先頭から末尾へ移動できる。無効時は範囲外へ進めない。 |
| FR-05 | キーボード操作 | Tabで操作に移動し、Enter・Spaceで実行できる。折り目・返し・ページ番号にフォーカスがある間は、左右キーで前後に移動できる。 |
| FR-06 | 裏面と影 | 裏面の配色や内容を指定でき、折り返しに応じて3種類の影が追従する。素材を変えても制作者が置いた表と次のページの内容は維持される。 |
| FR-07 | 素材プリセット | 4素材を選べる。選ぶと、断面、たわみ、裏面の質感、光と影、動きの初期値をまとめて設定できる。制作者が個別に指定した値を優先する。 |
| FR-08 | 音 | 折り目・返しごとに無音、標準音、指定音源を選べる。確定しためくりの残り時間に応じて音の再生速度を調整し、動作と音が同じタイミングで終わるようにする。 |
| FR-09 | めくりが使えない場合の切り替え | 必要な機能に対応していない、または初期化に失敗した場合は、自動で簡易表示に切り替える。閲覧者はクリック・タップ・キーボードで同じ画像やページを前後に切り替えられる。 |

## 4. 制作者が設定する項目

### 4.1 ページとめくり全体

| 設定 | 値と動作 |
| --- | --- |
| `pages` | 表紙から順に渡すHTML要素の配列。各要素内に画像、文章、リンクなどを配置できる。最初のページは配列の先頭。 |
| `material` | 素材プリセット。未指定時の製品仕様は `thinPaper`（薄い紙）。指定値と各素材の初期値は第5節を参照。 |
| `edge`、`edgeColor`、`drape` | 素材の断面の厚み（px）、断面色、たわみを個別に上書きする。 |
| `lighting` | `{ highlight, spread }` で折り線から光が強くなる位置と弱まる位置（px）を設定する。 |
| `wrapAround` | 循環のオン・オフ。 `mount` の既定は `false`。旧 `attach` を直接使う場合は `true` または `false` を明示する。 |
| `remainingCorner` | 完了時に残す紙の角の大きさ。`size` と同じ形式で指定でき、製品仕様では指定を省くと `kaeshi.size` と同じ値を使う。 |
| `showThrough` | ページの表が裏に透ける濃さ。範囲は `0`〜`1`。素材を指定しない標準設定では表の透けを `0.18` で有効にする。現行の低水準API単体では既定が `0`。 |
| `backing.color` | 折り返す紙の裏面の地色。折り目・返しの静止表示にも同じ地色を使う。指定を省くと素材の地色を使う。 `attach` での名前は `backColor`。 |
| `backing.textColor` | 折り返す紙の裏面に置いた文字が継承する色。 `attach` での名前は `backTextColor`。 |
| `backing.image` | 地色に重ねる画像のURL。 `url("lining.png")` の形式も使える。画像に透明部分があれば地色が見える。 `attach` での名前は `backImage`。 |

裏面の内容は `backing.mode` で選ぶ。

1. **`none`（無地）**。裏面の地色と陰影を表示する。
2. **`front`（表が透ける）**。めくっているページの表の文字と画像を裏面に表示する。
3. **`next`（次のページが映る）**。次のページの文字と画像を折り返した裏面に表示する。
4. **`custom`（専用の内容）**。 `backing.content` に文字列またはHTML要素を渡す。その中の静的な文字と読み込み済み画像を表示する。文字列はテキストとして扱う。

`front` と `next` の濃さは `backing.opacity` または `showThrough` で設定する。範囲は `0`〜`1`。

### 4.2 折り目・返し

`orime` と `kaeshi` は別々の設定オブジェクトとする。右上からめくって左下で返す形を標準の見本とする。

| 設定 | 値と動作 |
| --- | --- |
| `corner` | `top-left`、`top-right`、`bottom-left`、`bottom-right`。返しの `auto` は折り目の対角。 |
| `size` | 角の見た目の大きさ。数値の `12` と文字列の `"12px"` は12 CSS px。 `"10%"` は紙面の短辺の10%。紙面サイズが変わると再計算し、上限はその短辺の半分。 |
| `label` | 表示する文言。矢印のみ、「次へ」、「Next」、「貼り戻す」、表示なしなどを選べる。 |
| 書体 | ラベルに使うフォントを指定できる。 |
| 文字サイズ | ラベルの文字の大きさを指定できる。角の大きさ `size` とは個別に調整できる。 |
| `textColor` | 操作ラベルの文字色。裏面の本文の色は `backTextColor` で設定する。見本は淡い色とし、ラベルは丸みのある角の紙面の内側に置く。サイズが小さい場合は文字を縮小し、読み上げ用の名前には全文を使う。 |
| 影 | 折り目と返しの各動作で調整できる。写真デモは `cast` と `tone` を使用する。 |
| `durationMs` | 自動でめくる、または貼り戻す時間。単位はms。現行ライブラリでは `0` で即時切り替え。 |
| `settleMs`、`cancelMs` | ドラッグを離した後、確定または取り消しの見た目が収まるまでの時間。単位はms。 |
| `sound` | `orime.sound` と `kaeshi.sound` を個別に設定できる。 `true` は標準音、 `false` は無音、文字列は指定音源のURL。共有の既定値はトップレベルの `sound` で設定する。 |

| 共通の初期値 | 折り目 `orime` | 返し `kaeshi` |
| --- | --- | --- |
| 位置 | 右上（`top-right`） | 折り目の対角（`auto`、初期状態では左下） |
| 見た目の大きさ `size` | **短辺の10%**。 | **短辺の10%**。次のページを見せた後に残る角。 |
| 表示ラベル | 「↙ めくる」。方向は角の位置に合わせる。 | 「↗ 貼り戻す」。方向は角の位置に合わせる。 |
| 文字 | システムのサンセリフ、13 CSS px、`#52625c`。表示する場合に適用。 | 同左。 |
| 音 | オン。標準の紙のめくり音。 | オン。標準の紙の貼り戻し音。 |

タップできる範囲は幅・高さとも48 CSS px以上を目安に確保する。短辺480pxなら折り目・返しともに48px。サイズを紙面に比例させたいときは%を、一定にしたいときはpxを指定できる。

ドラッグを離した後の製品仕様の既定値は、操作を確定する場合の残り時間が240ms、取り消して元に戻す時間が160ms。クリック・タップによる自動操作には、素材ごとの `durationMs` を使う。

### 4.3 影

| 番号 | 設定名 | 役割 |
| --- | --- | --- |
| 01 | `castShadow` | 下の面への落ち影。折り目に近い部分を濃くし、折り目が動くと追従する。 |
| 02 | `selfShadow` | 折り返し面の陰影。紙の裏面に出て、面の曲がりと光の当たり方を見せる。 |
| 03 | `contactShadow` | 先端の近接影。浮いた先端が近づく面に出て、先端の移動に追従する。 |

3種類とも `mount` の標準設定で有効。`shadows` に各影の名前を指定し、値を `false` にするとその影を消せる。 `{ opacity, width }` で濃さ（0〜1）と広がり（px）を変え、 `contactShadow` には `height`（px）も指定できる。カード全体の外側の影は設置先の `box-shadow` で表現する。

## 5. 素材プリセット

| 日本語名 | 英語名 | `material` の値 | 視覚的な特徴 |
| --- | --- | --- | --- |
| 薄い紙 | Thin Paper | `thinPaper` | 細い断面、淡い陰影、表の絵や文字がうっすら透ける。 |
| 厚紙 | Cardstock | `cardstock` | 厚い断面、折り線沿いに広がる深い陰影。 |
| シール | Sticker | `sticker` | 細い光沢、折り返しの根元に集中する影。 |
| 綿ブロード | Cotton Broadcloth | `cottonBroadcloth` | 細かな平織り、淡く広がる光、めくった縁の軽いたわみ。 |

布の標準プリセットは綿ブロード1種類。3案の中で質感の違いが比較的わかりやすかったため採用した。絹の両面サテンと羊毛フェルトの試作、参考資料、再比較の条件は[布の比較記録](material-design.md)に残す。

| 素材 | 断面の厚み | たわみ `drape` | `showThrough` | 自動でめくる | 自動で貼り戻す |
| --- | ---: | ---: | ---: | ---: | ---: |
| 薄い紙 | 0.5 CSS px | 0 | 0.18 | 360ms | 300ms |
| 厚紙 | 3 CSS px | 0 | 0 | 440ms | 360ms |
| シール | 1 CSS px | 0 | 0 | 300ms | 240ms |
| 綿ブロード | 1 CSS px | 22 | 0 | 400ms | 320ms |

光沢、繊維の質感、断面色、3種類の影の濃さ・広がりは[素材比較見本](material-comparison.html)の各素材の設定を初期値に使う。制作者が値を明示した場合はその値を優先する。角の寸法は素材に共通。

## 6. 品質と復旧

- めくり中の紙と影は対象の描画範囲に収める。隣のカードの位置や表示状態を変えない。
- 表示ラベルを省いてもボタンに読み上げ用の名前を付ける。ページ移動後は表示中の操作へフォーカスを移せるようにする。
- 背面には元のDOMを複製せず、文字と読み込み済みの画像から操作できない一時表示を作る。フォーム、カスタム要素、動画、外部フレームは透けの対象から外す。
- 動きを減らす設定ではアニメーションを省いてページを切り替える。動作が取り消された場合やアニメーションを省く場合は、めくり音を鳴らさない。音源が再生できない場合もページ操作は続けられる。
- 構成は制作者が渡すHTMLとブラウザー側設定で完結する。標準音はライブラリ側で用意する。

### 6.1 めくりが使えない場合の簡易表示

同じ画像やページを、最初から通常のHTMLリンクでたどれるようにする。めくりの読み込み・初期化が成功し、必要な描画・入力機能を使えると確認してから演出を有効にする。対応状況はブラウザー上で `clip-path: polygon(...)` などの機能を直接確認する。端末やブラウザーのバージョン一覧を取得する仕組みは不要。 [MDNの機能検出の解説](https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Testing/Feature_detection)

| 状況 | 閲覧者の操作 |
| --- | --- |
| JavaScriptは動くが、めくりに必要な描画やドラッグが使えない | 通常のHTMLを表示する。もともとの目次や「次へ」「前へ」があればクリック・タップ・キーボードでたどれる。 |
| JavaScriptが無効、読み込めない、または簡易表示も初期化できない | 通常のHTMLリンクやページ内の目次で、同じ内容に進む・戻る。 |
| めくりの描画中に演出を継続できない | 演出を解除して通常のHTMLに戻し、もともとのリンクを使える状態にする。 |

マウスを載せたときのプレビューは追加できる。プレビューが使えない端末でも、クリック・タップ・キーボードで確定できるようにする。簡易表示でもページ順を維持し、画像や本文を読めるようにする。

### 6.2 ブラウザーの設定と動作

| 設定・状態 | 結果 |
| --- | --- |
| **JavaScriptを無効にする** | めくりの処理と音は動作しない。HTMLの本文と既存のリンクをそのまま読める。WindowsのChromeでは、DevToolsで `Ctrl+Shift+P` を押し `Disable JavaScript` を選んで再読み込みすると確認できる。 |
| CSSファイルを読み込めない、 `clip-path: polygon(...)` が使えない、またはPointer Eventsが使えない | 初期化を中止して通常のHTMLを表示する。Pointer Eventsはめくりを始める前にブラウザー内で自動判定する。 |
| **動きを減らす**（`prefers-reduced-motion`） | ページの切り替えはできる。アニメーションとめくり音は省く。 |
| ページの音がミュート、音源が読み込めない、または再生速度を合わせられない | 音を省いてめくりを続ける。 |

[Chrome DevToolsでJavaScriptを無効にする方法](https://developer.chrome.com/docs/devtools/javascript/disable)

## 7. HTMLとJavaScriptの書き方

### 7.1 ページに置ける内容

`pages` に、各ページのルートとなるDOM要素を順番に渡す。たとえば `<article>` 1個を1ページとし、その中に見出し・文章・複数の `<figure>`・写真・イラスト・表・リンクを組み合わせられる。peellibはルート要素を一枚ずつめくる。紙面が枠に収まらない場合は、各ページのルートに `overflow: auto` を指定して本文をスクロールできるようにする。

| 内容 | 現行試作での扱い |
| --- | --- |
| 見出し、本文、画像、表、リンク | ページのHTMLとして表示できる。表示中のページのリンクを使える。 |
| フォーム、動画、音声、`iframe`、`canvas` など | 表や次のページは制作者のDOMをそのまま使う。タップ・スクロール・キーボード操作がめくり用の角と干渉しない配置にし、要素の操作は組み込み先で確認する。 |
| 裏面の透け | 表の静的な文字と、元ページで読み込んだ画像を描いたキャンバスから一時表示を構成する。フォーム値、元のキャンバス、外部フレーム、動画などは取得しない。一時表示はクリック・フォーカス・読み上げの対象外。 |

[4章のWeb特集見本](editorial-pages-demo.html)には、本文、見出し、同じページ内の写真2枚、イラスト、表を入れている。紙面の高さは内容に合わせ、画面に収まらない分はブラウザー全体をスクロールして読む。章移動の目次は紙面の外にある。同じファイルをエディターで開くと、複数要素を含むページのHTMLと操作のコードを参照できる。

同じ見本の第1章では、左側の写真にも個別に `mount` している。写真の角は写真だけを切り替え、紙面の角は章全体を切り替える。各 `mount` は自分の枠の直下にある `data-peellib-page` の要素を使う。

### 7.2 最小の組み込み例

CSSとJavaScriptを読み込み、`data-peellib-page` を付けたページをまとめて `Peellib.mount` に渡す。折り目・返しの角、矢印と文字、サイズの再計算、標準の紙の音はライブラリが扱う。ファイルは、このリポジトリの `docs` に別名で保存して開ける。

```html
<!doctype html>
<html lang="ja">
<meta charset="utf-8">
<title>peellibの組み込み例</title>
<link rel="stylesheet" href="../src/peellib.css">

<div id="book" style="max-width: 32rem; min-height: 22rem">
  <article data-peellib-page><h2>撮影の日</h2><p>午前の窓辺で撮影します。</p></article>
  <article data-peellib-page><h2>カフェ</h2><p>午後は窓辺で待ち合わせます。</p></article>
</div>

<script src="../src/peellib.js"></script>
<script>Peellib.mount(document.querySelector("#book"));</script>
</html>
```

引数を追加して必要な箇所だけ変えられる。以下は、外側の目次を連動させて音をオフにする例。

```js
Peellib.mount(document.querySelector("#book"), {
  navigation: document.querySelector("#contents"),
  sound: false,
  orime: { size: "10%", label: "めくる" },
});
```

目次は各ページのIDに対応する通常のアンカーリンクで構成する。`mount` の機能判定でめくれない場合は、紙面を通常のHTMLとして表示し、リンクで読み進められる。読み込み時は `src/peellib.js`・`src/peellib.css`・`src/audio/` を同じ配置関係で置く。[4章のWeb特集見本](editorial-pages-demo.html)では、初期化のコードを同じ `mount` にまとめている。

### 7.3 現行APIと設定を変える例

| 呼び出し | 役割 |
| --- | --- |
| `Peellib.attach({ stage, pages, corner, previousCorner, fold, onChange, ... })` | DOMと操作を接続する。 `previousCorner` を省略できる。 `onChange(index)` は初期化時とページ確定時に呼ばれる。 |
| `controller.goTo(index, { immediate, returning })` | 指定ページへ移動。 `immediate: true` で即時移動。 `returning: true` で貼り戻す向き。範囲外の番号は画面の状態を変えない。 |
| `controller.setWrapAround(boolean)` | 循環を切り替える。端でボタンを見せるかどうかは組み込み側の表示と同期する。 |
| `controller.setShowThrough(number)` | 次のめくりから透けを変える。 `0`〜`1`。 |
| `controller.setImprintSource(mode)` | 次のめくりで裏面に使う内容を `front`、`next`、`none`、`custom` から選ぶ。 |
| `controller.setRemainingCorner(size)`、`controller.setDrape(number)` | 次のめくりから返しの残り寸法と縁のたわみを変える。寸法は数値・px・%を指定できる。 |
| `Peellib.resolveCornerSize(size, width, height)` | 角の寸法をCSS pxに換算する。静止時の角の寸法も共通の比率で表示する場合に使う。 |
| `controller.destroy()` | イベントと監視、アニメーションと音を停止し、生成した操作部品を取り除いて元の表示に戻す。呼び出した後は同じ枠に再度 `mount` できる。 |
| `onFold(frame)` | 描画中に折り線の向き・範囲や先端位置の計算に使う値を渡す。折り返しが消えるときは `null`。影や裏面の専用内容の位置合わせに使える。 |
| `onTurn({ from, to, returning, durationMs, completesAt })` | 確定したアニメーションの開始時に呼ばれる。返した関数は動作終了や中断時の音声停止などに使える。 |

作品に裏面の色や画像を指定する場合は、`attach` に渡すオブジェクトに以下の項目を追加する。背景画像のパスは組み込み先の画像に置き換える。

```js
const backing = {
  showThrough: 0.18,
  backColor: "#f8f1e1",
  backTextColor: "#52625c",
  backImage: 'url("lining.png")',
};
```

`Peellib.attach` のオプションに `...backing` を加える。動作中に設定を変える場合は、同じ `controller` を使う。

```js
controller.setImprintSource("next");
controller.setShowThrough(0.25);
controller.setRemainingCorner(10);
controller.goTo(1, { immediate: true });
```

`mount` は第5節のプリセットを使い、指定した項目で上書きできる。 `attach` は角や音を組み込み側で扱う低水準APIで、従来の既定値を維持している。

```js
const reader = Peellib.mount(document.querySelector("#book"), {
  material: "cottonBroadcloth",
  backing: { mode: "custom", color: "#eedac3", content: "掲載情報" },
  shadows: { contactShadow: false },
  orime: { sound: "sounds/open.wav" },
  kaeshi: { sound: false },
});
// Call reader?.destroy() when removing the component.
```

### 7.4 音の設定と同期

標準のめくり音と貼り戻し音には、ライブラリに同梱した合成WAVを使う。音は既定でオンになり、利用者が操作を確定したときに再生する。ブラウザー側で音を有効にできない場合や、時間に合わせる再生速度が範囲外の場合は無音で進む。バンドルなどで標準音の場所を指定する場合は `audioBase` に音源フォルダーのURLを渡す。ElevenLabsで生成した音は写真のローカルデモで試せる。 [標準音と配布条件](distribution.md)

制作者が音を使う場合は、クリックやタップなどの利用者の操作で `AudioContext` を有効にし、事前にデコードした音を `onTurn` に接続する。以下は `attach` に渡すコールバックの例。`sounds.open`、`sounds.close` はデコード済みの `AudioBuffer`。

```js
function onTurn({ returning, completesAt }) {
  const buffer = returning ? sounds.close : sounds.open;
  const remaining = (completesAt - performance.now()) / 1000;
  if (!buffer || remaining <= 0 || audioContext.state !== "running") return;

  const source = audioContext.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = buffer.duration / remaining;
  source.connect(audioContext.destination);
  const start = audioContext.currentTime;
  source.start(start);
  source.stop(start + remaining);

  let ended = false;
  source.onended = () => { ended = true; };
  return () => { if (!ended) source.stop(); };
}
```

## 8. 試作との対応と確認

| 対象 | 現行の試作・証跡 |
| --- | --- |
| 共通のめくり処理 | [JavaScript試作](../src/peellib.js)の `Peellib.attach`。ページ番号UIは返り値の `goTo(index, { immediate })` を使い、表示と `aria-current` はデモが同期する。添字は0始まり。 |
| 折り目・返し、カード内への収まり | [操作比較](orime-demo.html)、[操作比較のテスト結果](tests/orime-demo-test-results.md)。 |
| ページ送り・貼り戻し、透け | [競合調査のページめくり](competitive-research.html)、[ページめくりのテスト結果](tests/report-page-turn-test-results.md)。 |
| 位置、ラベル、キーボード、循環、音 | [写真を使った設定デモ](object-shadow-demo.html)、[設定デモのテスト結果](tests/object-shadow-demo-test-results.md)。 |
| 4素材、3種類の影、裏面4案 | 共通APIの `mount` から設定できる。[素材と裏面の比較](material-comparison.html)、[比較のテスト結果](tests/material-comparison-test-results.md)。 |
| 簡易表示への自動切り替え | `mount` でブラウザーの対応、CSSの読み込み、初期化に失敗したときは通常HTMLで表示する。 |
| 写真4ページとその場での設定変更 | [4ページのサンプル](portrait-pages-demo.html)、[テスト結果](tests/portrait-pages-test-results.md)。簡易表示はこのサンプル側で実装。付属の紙の音2つはElevenLabsで生成。 |
| 長文と複数要素を含むページ | [4章のWeb特集見本](editorial-pages-demo.html)、[テスト結果](tests/editorial-pages-test-results.md)。ブラウザー全体をスクロールして読み進め、角を使って複数の写真・イラスト・表を含むHTML全体をめくる。 |
| 初期化・音・裏面・共通APIのレビュー対応 | [再検証結果](tests/peellib-remediation-test-results.md)と[パッケージ検査結果](tests/peellib-package-test-results.md)。 |

Windows Chromeでは上記テスト結果の範囲で、マウス、キーボード、タッチエミュレーションを確認済み。公開前の動作確認はWindowsのChromeとスマートフォンのChromeを基本とする。スマートフォンはAndroidとiPhoneの実機で、タップ、ドラッグとスクロール、貼り戻し、描画、音の同期を確認する。スマートフォン実機の結果はタッチエミュレーションの結果と分けて記録する。

Chrome以外も公開時の利用対象に含める場合は、iPhoneのSafariを優先して確認する。Safari、Edge、Firefoxを正式な検証対象に加えるかは、配布先に応じて決める。[Chromeの端末エミュレーションの制約](https://developer.chrome.com/docs/devtools/device-mode)

## 9. 未確定事項

| 項目 | 確定する内容 |
| --- | --- |
| 長い紙面での前後移動 | [料理特集デモ](dining-pages-demo.html)で、本文の途中から前の章へ貼り戻すには左下まで、次の章へめくるには右上までスクロールが必要になる。記事を最後まで読まずに移りたいときも操作できる方法を検討する。 |
| 配布と追加の確認環境 | 正式公開時の版数、配布先、Chrome以外の正式な検証対象。ローカルで作成するパッケージは[配布手順](distribution.md)を参照。 |
