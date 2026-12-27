# VJ System v0.1.0 Developer Preview 3

自分専用の映像切替卓を作ってみませんか。VJ Systemは、AI開発時代のカスタマイズ可能なVJ基盤システムです

![青いリングと橙の格子を左右のデッキにロードした画面](guide/mix.png)

## ダウンロード

1. このリポジトリの [Developer Preview 3](https://github.com/stangun1024/VJSystem-Releases/releases/tag/v0.1.0-preview.3) の **Assets** で **VJSystem-v0.1.0-win-x64.zip** を選びます。GitHub の Source code には実行環境が含まれません。30秒の無音の紹介映像は公開リポジトリ直下の preview.mp4 です。
2. 同じ場所にある .sha256 と照合し、ZIPをすべて展開します。開発用Node.jsは不要です。
3. 展開した **はじめに.html** をブラウザーで開き、**VJSystem.cmd** を実行します。初回は素材処理用のFFmpeg 9.0.1とFFprobeを [Gyanの配布元](https://github.com/GyanD/codexffmpeg/releases/tag/9.0.1) から直接取得します（約111 MB）。オフライン用の手動配置もガイドに記載しています。
4. 初回は左下のプレイリスト **First Mix** を開き、A-Orbit を A に、B-Grid を B にロードします。CUT で切り替えてみてください。

## 同梱の映像で遊ぶ

ライブラリには、30本の動画がタグ付きで登録されています。

| プレイリスト | 本数 | 試し方 |
| --- | ---: | --- |
| First Mix | 2 | 青いリングと橙の格子 |
| テストトーン | 8 | テスト信号をモチーフにしたカラーバーや波形|
| 白黒マスク | 8 | マスク処理の実装に最適な二値動画 |
| オーバーレイFX | 8 | Screen や Add で粒子や光を重ねる |
| 3Dモデル | 4 | 立体のループ映像を背景に使う |


PHASE 28 はフルHD・30fps・8秒・無音の MP4 です。120 BPM の16拍分です。**ノイズ・稲妻・レーザーなどには強い明滅があります。** 素材管理で「六角形」「粒子」などを検索できます。

既存のライブラリは自動登録の対象外です。必要な場合は「＋ 素材」から `Samples/Videos` を追加してください。手動で読み込んだ場合、初回用タグとプレイリストは追加されません。映像を参照するため、展開したフォルダ内に素材を残してください。

## どこから試す？

- **音に合わせて FX を動かす**　[Audio Reactive](Samples/audio-reactive.zip) を導入し、[SDKガイド](sdk/GUIDE.md)に沿って解析入力と変調先を選びます。
- **パネルを自作**　[切替卓](Samples/switcher/main.mjs)の文字を変え、[完成例](Samples/complete/main.mjs)を見ながらAUTOを追加。アドオンとしてZIPに書き出して再配布も可能です。
- **MIDIで操作**　ボタンをCUT、つまみをフェーダーに割り当て、LEDやメーターに値を返します。
- **OSCで接続**　機材がなくてもPython 3.10以降で[送受信サンプル](Samples/osc.py)を実行できます。

[Three Bus の作例](Samples/stage/addon.json) では、3枚のデッキ操作パネル、16列のクリップ、独自のバスを使えます。[導入手順](sdk/STANDARD.md)に沿って、新規ワークスペースで試してください。

標準機能を改造するには、[標準アドオン58件のソース](Samples/standard/addon.json)を含む `Samples/standard` フォルダをコピーします。[改造ガイド](sdk/STANDARD.md)では、1件だけを選び、標準版と並べる方法と、同じIDで差し替えて元に戻す方法を説明しています。

[SDK・機材接続ガイド](sdk/GUIDE.md) ／ [復旧とバックアップ](RECOVERY.md) ／ [変更履歴](CHANGELOG.md) ／ [利用条件](LICENSE.txt)

## 試用時の注意

- 現在開発中であり、自宅試用を想定しています。アドオンを追加すると、操作画面と映像エンジンと同じ権限で動きます。信頼できる作例だけを導入し、大切なデータは事前にバックアップしてください。起動できない場合は SafeMode.cmd を開いてください。
- 検証範囲は同一Windows PCの隔離環境、模擬MIDI、同一PC内のOSC通信です。別PC、初見の方の所要時間、自作機材の実機接続、LAN経由の動作、長時間の本番運用は未検証です。画面例は試用手順の目安です。
- NDI® ランタイムは含みません。利用時は [NDI 6 Runtime](https://ndi.link/NDIRedistV6) を別途インストールしてから本体を起動します。Spoutは同梱しています。外部映像機器との動作は環境に依存します。NDI® is a registered trademark of Vizrt NDI AB. [NDI](https://ndi.video/)
- 本体・SDK・作例の独自コードは0BSD、練習映像はCC0 1.0です。第三者の素材や依存ライブラリの条件は配布ZIPの THIRD-PARTY.txt と runtime/electron 内のライセンスを参照してください。

## 試した結果を教えてください

Issues の「作例・機材の報告」または「不具合」から、作れたもの、最初に詰まった手順、欲しかったAPIを教えてください。公開されるため、個人情報、パス、素材名、接続トークンは除いてください。

[AIエージェント向けガイド](AGENTS.md)
