# peellib の配布

配布候補を端末内で作成するには、プロジェクトのルートで `npm pack` を実行する。ブラウザーで使うときは、アーカイブの `src/peellib.js`、`src/peellib.css`、`src/audio/` の位置関係を保ち、HTMLからJavaScriptとCSSを読み込む。配布候補に含まれるライブラリと音源は、同梱の GNU General Public License v3.0 only に従う。

標準音はライブラリ用に新たに合成した `paper-lift.wav` と `paper-laydown.wav`。合成元は同梱の `src/audio/generate.py` にあり、実行すると両方のWAVを再生成できる。既存デモのElevenLabs音源、デモHTML、個人用設定と認証情報は、パッケージの許可リストから外している。

ElevenLabs Sound Effectsの一般条件では、他の素材と組み合わせた制作物での利用と、単体音源としての配布は区別される。このプロジェクトに対する個別の書面許諾は確認できていない。 [ElevenCreative Terms、Exhibit 4](https://elevenlabs.io/creative-terms#exhibit-4-sound-effects)
