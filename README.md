# peellib

**日本語** · [English](README.en.md)

開発版 0.1.0

peellibは、画像やリンクからページ全体まで、指定範囲を紙のようにめくれるブラウザー向けJavaScriptライブラリです。CSSとJavaScriptを読み込み、 `data-peellib-page` を付けたページの親要素を `Peellib.mount` に渡します。

きっかけは、音声ウィジェットに話しかける前に、シールをめくって設置先のドメインを確かめられたら、という発想です。めくる方向や音、その後の動作は使う側が選べる設計にします。シールをめくって確認ページを開くことも、絵本のページをめくって同じ画面で続きを見せることも想定しています。

ライセンスは GNU General Public License v3.0（GPL-3.0-only）です。

4コマ漫画、作品証明書、料理特集、カメラの構造紹介などは、[GitHub Pagesのデモ一覧（日本語）](https://takeshiue.github.io/peellib/docs/pages-preview.html#examples)で試せます。

`Peellib.attach({ …, previousCorner })` に左上のボタンを渡すと、クリックまたは右向きのドラッグで前の紙を貼り直すように戻れます。1ページ目では戻る操作が無効になります。

`Peellib.mount` は標準で表の文字と画像を裏面に18%の濃さで表示します。 `backing.mode` で表、次のページ、専用の内容、無地を選べます。元のHTMLを複製せず、静的な文字と読み込み済み画像から一時表示を作ります。

折り返した裏面には `backColor`（地色）、`backTextColor`（裏面に置いた文字が継承する色）、`backImage`（地色に重ねるCSS背景画像。例 `url("lining.png")`）を指定できます。画像の透明な部分には地色が見えます。色の値にはCSSの色を使えます。

ローカル配布用のファイルは `npm pack` でまとめられます。展開後は `src/peellib.js`、`src/peellib.css`、`src/audio/` の相対位置を保って読み込んでください。

ライブラリのバージョンは、不具合修正や小さな修正でPATCHを1増やし、機能追加でMINORを1増やしてPATCHを0に戻します。MAJORは明示指示がある場合のみ上げます。各桁の10の次は11です。
