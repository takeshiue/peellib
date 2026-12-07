# peellib 配布候補の検査結果

対応する計画は[配布候補の検査計画](peellib-package-test-plan.md)。WindowsのPython 3.11、Node.js 26.12.1、npm 12.2.1で確認した。

| ID | 判定 | 結果 |
| --- | --- | --- |
| PACKAGE-01 | PASS | `python src/audio/generate.py` で再生成し、2ファイルとも再生成前後でSHA-256が一致。WAVの形式はPCM、16ビット、22,050 Hz、モノラル。紙をめくる音は0.3400秒、戻す音は0.2700秒。 |
| PACKAGE-02 | PASS | `npm pack --ignore-scripts --json --pack-destination <一時ディレクトリ>` で `peellib-0.0.0.tgz` を作成。tarの実ファイル9件を許可リストと照合し、GPL本文、JS、CSS、標準音2本、音源合成元、設定、README、配布説明の一致を確認。MP3、デモHTML、秘密情報のファイルは含まれない。 |

公開レジストリーへの送信は実施していない。
