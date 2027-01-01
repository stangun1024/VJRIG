# 変更履歴

## v0.1.0 Developer Preview 6

- 歯車 →「アプリの更新」→「更新を確認」で、最新バージョンとお知らせを確認できます。起動時の自動確認は同じ画面でオフにできます。再生・録画・外部出力中は自動通知を表示しません。
- 「今後表示しない」で個別のお知らせを非表示にできます。
- Windows 版と同じ本体ソース、テスト、開発手順を公開しました。[本体ソース](https://github.com/stangun1024/VJRIG/blob/v0.1.0-preview.6/desktop/main.cjs)・[開発手順](https://github.com/stangun1024/VJRIG/blob/v0.1.0-preview.6/CONTRIBUTING.md)・[macOS 移植メモ](https://github.com/stangun1024/VJRIG/blob/v0.1.0-preview.6/MACOS.md)

## v0.1.0 Developer Preview 5

- VJ System は VJRIG に改名しました。旧版を終了してデータをバックアップし、新しいフォルダに展開して **VJRIG.cmd** を起動してください。素材ライブラリ、キュー、卓の保存先は従来と同じです。OBS の「VJ System PROGRAM」、Spout・NDI の「VJ System」、Codex の登録名 `vjsystem` も引き続き使えます。
- 設定の「アプリの更新」から GitHub の配布版を確認できます。Preview 4 からは新しい ZIP を手動で取得してください。

## v0.1.0 Developer Preview 4

- PV の [Video Spectrum](Samples/video-spectrum/README.md) を登録済み外部アドオンとして追加しました。初期レイアウトや既存環境は変更しません。[手動導入用 ZIP](Samples/video-spectrum.zip) とソースも同梱しています。
- MCP サーバーと、展開先専用の Codex 設定を作る `Setup-Codex.cmd` を追加しました。[接続手順](sdk/CODEX.md)に沿って、素材の検索や配置変更を依頼できます。初期設定では、変更は VJ System 上で確認してから保存します。
- [紹介動画（70秒・音あり）](https://raw.githubusercontent.com/stangun1024/VJRIG/main/preview.mp4)と初回ガイドを更新しました。

## v0.1.0 Developer Preview 3

- MATRIX 6 の LAYERS で MIX または A/B MIX を選び、入力ごとに不透明度、ミュート、ソロを操作できます。MIX の入力は矢印で重なり順を変更できます。
- ページ追加時の初期配置に「ブランク」を選べるようになりました。空のページからパネルを配置できます。
- MIDI の不透明度・ミュート・ソロはミキサーの入力ごとに割り当てます。従来の配線で接続先が複数ある場合は「要再割り当て」の項目を解除し、対象の入力に割り当て直してください。

## v0.1.0 Developer Preview 2

- Windows の録音デバイスを選べる音声入力と、音量や帯域に合わせて FX を動かす Audio Reactive の作例を追加しました。
- 映像ノードで MIX の入力ごとに不透明度や合成方法を設定できます。A/B の切り替えにはフェーダーを使えます。
- [SDKガイド](sdk/GUIDE.md)に音声解析を利用するモジュールの作り方を追加しました。

### この版で使える機能

- 2DECK VDJの2デッキ、HOT CUE、A/B合成、MATRIX 6、ページ編集、映像ノードを使えます。
- アドオン API 1 のパネルを開発フォルダから読み込み、再読み込みしてZIPに書き出せます。
- [標準アドオン58件のソースと改造手順](sdk/STANDARD.md)を収録しました。API 1 で UI・ミキサーも追加できます。標準版を同じIDで差し替えるときは、対象を確認して承認し、アプリを再起動します。
- 独自のバスとクリップ列数を指定できる channelModel と、デッキ ID で操作パネルを配置する mountPanel を追加しました。[Three Bus](Samples/stage/addon.json) を同梱しています。
- PHASE 28 の28本と入門用の2本を収録。新規ライブラリにはタグ付きの映像30本と5つのプレイリストを登録します。
- 切替卓の開始例と完成例、BPM・拍カウンター、MIDI割り当て例、Python OSC送受信例を用意しました。
- 通常起動とセーフモードを分け、アドオンごとの無効化と読み込み記録の書き出しに対応しました。

対応範囲と既知の制約は [README](README.md) で確認できます。
