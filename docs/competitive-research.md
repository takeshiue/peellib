# peellib の競合調査

2026年12月6日調査。公式資料・公開コードに基づく11件の比較。Markdown版を正本とし、HTML版には操作できるサンプルを添えた。

**操作の比較基準は Peel.js、音は Sticker Forge、見た目は GSAP Vault の Sticker Peel。** Peel.js の公式デモには、押すと1.5秒かけてめくれ、もう一度押すと戻る例がある。Sticker Forge では、ゆっくり剥がす音、手を止めたときの静けさ、貼り戻すときの弱い音まで作り分けている。GSAP Vault は、四隅からめくった裏に元の絵柄が薄く反転して見える。いずれも peellib の構想に直接重なる。[Peel.js の公式例](https://andrewplummer.github.io/peel-js/)・[Sticker Forge の音の仕様](https://github.com/CatsJuice/sticker-forge#api)・[GSAP Vault のデモと仕様](https://gsapvault.com/effects/sticker-peel)

**peellib が優位を狙えるのは、既存のリンクやウィジェットに、この一連の操作を少ない変更で組み込める点だ。** 最初の採用例には「音声ウィジェットのシールを少しめくる → 設置先ドメインを読む → 貼り戻す、または確認ページへ進む」が適している。見た目、操作の取り消し、リンクの意味を保つことを一度に示せる。これは調査から得た提案で、競合より優れているかは試作後に比較する。

## ブラウザーで試す

| 試したいこと | HTML版のサンプル | 作者のデモ |
|---|---|---|
| 四隅を切り替えてクリックでゆっくりめくる。ドラッグ中に手を戻して折り目を観察する | [Peel.js を試す](competitive-research.html#live-peel) | [Peel.js の「Dragging」と「Animating a peel path」](https://andrewplummer.github.io/peel-js/) |
| シールの端をゆっくり引く、止める、貼り戻す。音をオン・オフして違いを聴く | [Sticker Forge を試す](competitive-research.html#live-sound) | [Sticker Forge の制作画面](https://sticker.oooo.so/) |
| ページの端をクリックして送る。浅く引いたまま端へ戻してから手を離す | [StPageFlip を試す](competitive-research.html#live-book) | [StPageFlip の本](https://nodlik.github.io/StPageFlip/) |

HTML内の3例はいずれも各作者のライブラリを使用している。Peel.js と StPageFlip はオフラインで操作できる。Peel.js のサンプルは折り返しをライブラリで描画し、クリック時の1.2秒の補間を作例側で行う。Sticker Forge は「デモを読み込む」を押したときに限り、jsDelivrから音源込みの固定版（約0.84 MB）を取得する。WebGL 2が必要で、読み込み直後は無音。

裏写りを見比べるなら GSAP Vault、ドラッグせずタップだけで下地を見せる例なら Ruji Labs、ページ全体をめくる例なら HTML-in-Canvas が分かりやすい。[GSAP Vault のシール](https://gsapvault.com/effects/sticker-peel)・[Ruji Labs の割引シール](https://motion.rujilabs.com/patterns/sticker-peel/)・[ページ全体をめくる実験](https://html-in-canvas.page/view-source/)

## シールや任意の要素をめくる5件

「四隅」は始点を指す。四隅のどこでもつかめることと、設置者が特定の一角を指定できることは区別した。「裏写り」は元の絵や文字が裏に薄く見えることを指す。裏面に別の絵を置く機能、光沢や影とは分けている。「未確認」は、調べた資料に明示がなかった項目。

| 対象・利用条件 | めくり方・貼り戻し | 裏面・音 | 導入・用途 |
|---|---|---|---|
| **Peel.js**（Andrew Plummer）／MIT | 四隅を指定可。マウス・タッチの座標に追従し、途中で戻せる。公式例は外部の TweenLite で押下時に1.5秒再生し、再押下で逆再生 | 表・裏・下地を別要素で構成。反射・影あり。元の文字の自動裏写りと内蔵音は未確認 | 依存のないJS本体とCSS。層の準備、経路や押下時の動作は組み込む側が設定。[公式デモ・API](https://andrewplummer.github.io/peel-js/)・[ソースとライセンス](https://github.com/andrewplummer/peel-js) |
| **React Peel**／MIT | Peel.js のReact向け実装。角、ドラッグ、進捗通知に加え、ボタンから時間を指定して自動でめくれる | 表・裏・下地をReact要素で指定。内蔵音は未確認 | npm、型、用途別プリセットあり。React利用者にとっては、動きを自作せずに始められる直接の選択肢。[コンポーネントAPI](https://iqbal-rashed.github.io/react-peel/api/components.html)・[時間指定の例](https://iqbal-rashed.github.io/react-peel/guide/animations.html)・[ソース](https://github.com/iqbal-rashed/react-peel) |
| **Sticker Forge**／MIT（本体） | 画像の透明部分を除いた実際の輪郭からドラッグし、貼り戻せる。公開型には開始・目標座標と進捗の指定もある。1クリックで全行程を時間指定する標準操作は未確認 | 裏材の色・光沢・粗さを設定。速度・加速度で剥離音が変わり、停止で無音、貼り戻しで弱い音。音量・ミュート・音源交換に対応 | 文字、画像、SVGをWebGLで描画。Web Component、JS、TS型と制作アプリがある。入力は描画素材なので、既存のリンクのクリックやフォーカスを保つ用途とは条件が違う。[公式仕様](https://github.com/CatsJuice/sticker-forge#api)・[進捗を指定する型](https://github.com/CatsJuice/sticker-forge/blob/main/lib/types.ts) |
| **Sticker.js**（Jongmin Kim）／MIT | 円形のシールにマウスが入った辺からホバーでめくれ、外へ出ると戻る。起点は進入方向。押したまま四隅から動かす操作とは異なる | 表と同じ背景画像を反転し、白地に不透明度40%で描く。対象コードに再生音は見当たらない | JSを読み込み、対象のクラスを指定する。背景画像の裏写りを少ない設定で作る先例。[README](https://github.com/cmiscm/stickerjs)・[描画・入力の実装](https://raw.githubusercontent.com/cmiscm/stickerjs/master/sticker.js) |
| **GSAP Vault – Sticker Peel**／有償コード | 四隅のどこでもつかめる。浅く引いて離すと戻り、一定以上で離すと剥がれる。Enter／Spaceで自動めくりと復帰のプレビュー | 裏側には元の柄の薄い鏡像が見える。影と光沢も追従。音やクリックで1〜1.5秒の標準設定は未確認 | GSAP本体とデータ属性でHTML・SVG・画像に適用。任意の要素・薄い裏写り・導入の短さを同時に比較すべき有償の競合。[作者の仕様・購入条件・ライブプレビュー](https://gsapvault.com/effects/sticker-peel) |

## 絵本・冊子をめくる3件

| 対象・利用条件 | 操作と時間 | 裏面・音・導入 |
|---|---|---|
| **StPageFlip**／MIT | HTML・画像の本をクリックまたはドラッグで送れる。押したまま逆に動かせる。上／下の指定と、進む／戻る方向で角が決まる。時間設定の既定値は1,000ms、実際の補間時間は移動距離にもよる | 紙の反対面に別ページを描く。公開設定で内蔵音は未確認。npm名は `page-flip`。React用の `react-pageflip` は同じエンジンなので別件に数えていない。[公式資料](https://github.com/Nodlik/StPageFlip)・[めくりの実装](https://github.com/Nodlik/StPageFlip/blob/master/src/Flip/Flip.ts)・[設定](https://github.com/Nodlik/StPageFlip/blob/master/src/Settings.ts) |
| **grabfold**／MIT | ページ上のつかんだ位置から折り目が動く。浅く引くと元へ、所定の距離を越えたり速く払ったりすると次へ。ボタンやAPIでの送りと時間設定もある | HTMLの各面、画像用の曲面描画、紙・表紙・逆方向の音、着地タイミングとの同期、消音・差し替え。音は任意で追加できる。設定を変えて利用コードを取得できる。[ジェスチャー・音の仕様](https://github.com/javocsoft/grabfold)・[公式設定デモ](https://javocsoft.github.io/grabfold/) |
| **Turn.js 第4版**／非商用版・商用版 | jQueryでHTMLの本を構成。四隅、角だけを少しめくる操作、前後送り、時間指定を提供。公開コードの既定は600ms | ページ単位の構成。表柄の自動裏写りと内蔵音は未確認。コードの閲覧可否と商用利用条件は別なので、利用する版を確認する。[第4版コード](https://github.com/blasten/Turn.js-4th-release/blob/master/lib/turn.js)・[作者の版別条件](http://turnjs.com/licenses.pdf) |

絵本を作る人には、見開きや前後のページを管理する既存製品が有力になる。一方、1個のリンクの下にドメインを表示したい人にとっては、冊子のページ構成を用意する手間が選定を左右する。

## ライブラリ以外の3例

| 公開物・利用条件 | 何を試せるか | peellib に関係する点 |
|---|---|---|
| **Page Peel**／WordPressプラグイン、GPL-2.0-or-later | ページ端の広告を左右に置き、展開速度とリンクを管理画面で設定。タッチ時は1回目で開き、2回目で遷移する | 2.1の変更履歴に、iOS SafariとFirefox Androidで初回タップが展開と遷移の両方を起こした修正記録がある。確認前にリンクを開かないことを試験する具体的な理由になる。[公式機能・変更履歴](https://wordpress.org/plugins/page-peel/)・[2.1公式配布物とライセンス表記](https://downloads.wordpress.org/plugin/page-peel.2.1.zip) |
| **Ruji Labs – Sticker peel**／MITのCSS・JSデモ | 割引シールを右下からめくる。ホバー・フォーカスで少し見え、クリック・タップで開いた状態を維持し、再操作で閉じる | ボタンと開閉状態を支援技術に伝える実装例。動きを減らす設定でも結果を読める。公開例の操作は状態切替で、指の距離への追従や音は含まれない。[デモと実装](https://motion.rujilabs.com/patterns/sticker-peel/)・[コードのライセンス](https://github.com/rujilabs/motion-patterns/blob/main/LICENSE) |
| **HTML-in-Canvas – View source**／公開技術デモ、再利用条件は未確認 | スクロール可能なページ全体を右上から剥がし、下にHTMLソースを表示する。ドラッグまたはボタンでめくり、Enter／Escapeでも戻せる | 文字の動くページを反転・減色して裏に映す先例。めくった領域で下の文字選択やスクロールを通す処理まで公開。作者の測定はChromiumのソフトウェア描画で、手元のスマホでの滑らかさは別途確認が必要。[作者のデモ・描画方法・測定条件](https://html-in-canvas.page/view-source/) |

## peellib が選ばれるための優先順位

**最初に確かめるのは、既存のHTMLを少ない設定でめくり、下地のリンクを通常どおり使えること。** この調査HTMLでは、右上の角をクリックまたはドラッグして、各タブの本文をめくる。次の採用例は、設置先の表示とリンクを開く操作を分けたドメイン確認。導入の手数、誤遷移、スマホのスクロールを比較し、その後に裏写りや効果音を評価する。

| 優先 | 提案 | 比較するときの判定条件 |
|---|---|---|
| 1 | **既存のリンク1個で導入を完結させる。** 元のリンクと下地を指定すると、裏面・影・操作の配線まで用意される形を目指す。最初のタップで設置先を表示し、遷移は利用者が選べるようにする。 | リンクのHTMLを書き直す量、追加要素数、初期化コードの行数を Peel.js と GSAP Vault の例と比較する。PC・タッチ・キーボードのいずれでも、途中の貼り戻しによる意図しない遷移が0回であることを確かめる。 |
| 2 | **クリックとドラッグの感触を揃える。** 標準例では指定した角から1.2秒で自動めくり。ドラッグでは進める・止める・戻すを手の位置に合わせる。元の文字・画像を薄く裏に映し、裏と下地を見分けられるようにする。 | 同じ文字入りの札を四隅すべてで試し、戻したときの折り目の連続性、文字の鏡像、露出した下地を比較する。自動動作は設定値と実時間を区別して記録する。指を離した後に保持・復帰・完了のどれを選ぶかは、まだ仕様上の判断が必要。 |
| 3 | **音は短い設定で有効化し、静かなサイトでも使えるようにする。** 無音を初期値の候補とし、まずオン・オフと音源差し替えを提供する。手を止めたときや貼り戻すときの鳴り方は Sticker Forge と聴き比べる。 | 操作前は音が出ず、ミュートやブラウザーの音声再生制限下でもめくりが完了する。音声ウィジェットの設置先確認だけを試せるサンプルにする。[MDNの音声再生条件](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay) |
| 4 | **触って確認した設定をそのまま使えるようにする。** ビルド不要のHTMLとnpm＋TypeScriptの例を用意し、デモの角・時間・音を変えるとコピー用の設定も変わるようにする。 | ライブラリを初めて使う人がガイドだけで既存リンクに組み込む時間を比較する。サンプルは「設置先の確認」と「絵本の次ページ」の2用途で、完了時に何が起きるかを明示する。[grabfold の設定デモ](https://javocsoft.github.io/grabfold/) |

採用前に確認される条件には、スマホで指を外した後も本文をスクロールできること、キーボードで同じ情報を読めること、端末の「動きを減らす」設定への対応がある。特にタップでの展開は、ドラッグが難しい利用者にも有効だ。ライセンスは現行READMEの **GPL-3.0-only** を前提とし、導入例の近くに条件とソースの入手先を明記すると利用側が判断しやすい。[W3Cのドラッグ代替操作の解説](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html)・[MDNの動きの軽減設定](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion)・[GNUのGPLv3ガイド](https://www.gnu.org/licenses/quick-guide-gplv3.html)

## 確認方法と限界

- **選定範囲**　Web上でシールを剥がす、ページをめくる、またはその下の情報を見せる公開例から、目的の異なる11件を選んだ。公式API・ソース・ライセンスを優先した。普及率や全製品に対する順位を示す調査ではない。
- **Peel.js の実測**　WindowsのChromium系ブラウザーで、公式デモの「Animating a peel path」をマウスで押した。押下から折り返し要素の変形が最後に変わるまで、往路1,452ms、復路1,504ms（各1回）。復路の最終位置と角度は初期値に一致した。別の「Dragging」例では押したまま引き返すと折り目が戻った。[測定した公式デモ](https://andrewplummer.github.io/peel-js/)
- **StPageFlip の実測**　WindowsのChromeヘッドレスで公開版2.0.7、8ページのHTML見開きを操作した。右上クリックでページ番号の内部値が0から2へ進んだ。次の右上を押したまま逆へ動かすと折れ進捗が24%から7%に減り、手を離しても同じ見開きに留まった。[確認した2.0.7配布物](https://cdn.jsdelivr.net/npm/page-flip@2.0.7/dist/js/page-flip.browser.js)
- **Sticker Forge のサンプル**　WindowsのChromium系ブラウザーでシールを23%まで引き、貼り戻した。音を有効にすると、ドラッグ中にWeb Audioの発音処理が呼ばれた。これはブラウザー内部の再生処理の確認であり、スピーカーからの聞こえ方は評価していない。[サンプルが使用する固定版](https://github.com/CatsJuice/sticker-forge/tree/068caa49eef69745564a5debbc01bab3fcd31042)
- **比較の限界**　スマートフォン実機での操作感、すべての製品の所要時間、スピーカーで聴いた音質、開発者による導入時間は未測定。上の優先順位は、次の試作で何を競合と比較すべきかという提案である。
