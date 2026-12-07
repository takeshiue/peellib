# peellib

開発版 0.1.0

peellibは、画像やリンクからページ全体まで、指定範囲を紙のようにめくれるブラウザー向けJavaScriptライブラリです。CSSとJavaScriptを読み込み、 `data-peellib-page` を付けたページの親要素を `Peellib.mount` に渡します。

きっかけは、音声ウィジェットに話しかける前に、シールをめくって設置先のドメインを確かめられたら、という発想です。めくる方向や音、その後の動作は使う側が選べる設計にします。シールをめくって確認ページを開くことも、絵本のページをめくって同じ画面で続きを見せることも想定しています。

ライセンスは GNU General Public License v3.0（GPL-3.0-only）です。

[競合調査HTML](docs/competitive-research.html)の右上をクリックまたはドラッグすると、peellib の試作で次のタブの本文にめくれます。試作はブラウザーで直接読み込める [JavaScript](src/peellib.js) です。

`Peellib.attach({ …, previousCorner })` に左上のボタンを渡すと、クリックまたは右向きのドラッグで前の紙を貼り直すように戻れます。1ページ目では戻る操作が無効になります。

`Peellib.mount` は標準で表の文字と画像を裏面に18%の濃さで表示します。 `backing.mode` で表、次のページ、専用の内容、無地を選べます。元のHTMLを複製せず、静的な文字と読み込み済み画像から一時表示を作ります。

折り返した裏面には `backColor`（地色）、`backTextColor`（裏面に置いた文字が継承する色）、`backImage`（地色に重ねるCSS背景画像。例 `url("lining.png")`）を指定できます。画像の透明な部分には地色が見えます。色の値にはCSSの色を使えます。画像からの自動抽出は行いません。[素材と裏面の比較見本](docs/material-comparison.html)の「4 専用の内容」で試せます。

[peellib 全体仕様書](docs/specification.md)に、操作、設定項目、4素材のプリセット、試作の対応状況をまとめています。布3種類の調査経緯と参照資料は[布の比較記録](docs/material-design.md)を参照してください。

[ある女優の4ページ](docs/portrait-pages-demo.html)では、同じ人物の写真4枚をめくりながら素材、折り目と返し、裏面、影、音を調整できます。

[ある女優の一日](docs/editorial-pages-demo.html)は、本文、見出し、複数の写真、イラスト、表を載せたページをめくる見本です。[仕様書の組み込み例](docs/specification.md#7-htmlとjavascriptの書き方)からHTMLとJavaScriptの記述方法を参照できます。

[配布手順](docs/distribution.md)に、ローカルのパッケージ作成方法と標準音の取り扱いを記載しています。
