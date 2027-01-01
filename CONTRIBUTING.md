# VJRIG 本体の開発

Windows x64 用 Developer Preview 6 の本体をソースから実行できます。アドオンから試す方には [SDK ガイド](sdk/GUIDE.md)、Mac で試す方には [macOS 移植メモ](MACOS.md)があります。

## Windows で起動する

Git と Node.js 24 系（npm 付き）を用意し、PowerShell で次を実行します。初回は npm と GitHub に接続して依存パッケージと Electron 44.4.1 を取得します。

```powershell
git clone https://github.com/stangun1024/VJRIG.git
cd VJRIG
npm ci
npm start
```

最初に空の卓が開きます。終了後、動画の取り込みや録画を試す前に次を実行します。

```powershell
npm run setup:media
npm test
npm start
```

- `setup:media` は Windows x64 専用です。[Gyan の FFmpeg 9.0.1 essentials](https://github.com/GyanD/codexffmpeg/releases/tag/9.0.1)（約111 MB、GPL v3）を取得し、ZIP と実行ファイルの SHA-256 を検証します。手動の場合は同じ版の ffmpeg.exe と ffprobe.exe を `runtime/ffmpeg/` に置きます。
- 「＋ 素材」で短い MP4 を2本選択し、A と B にロードしてフェーダーで切り替えます。素材は元のファイルを参照します。
- 保存先は既定で `.runs/dev/` です。環境変数 `VJ_DATA` を設定するとそちらが優先されます。配布版と同じ保存先は避けてください。復旧画面は `npm start -- --vj-recovery` で開けます。
- `npm run test:core` は FFmpeg や機材なしで配線・ミックス・標準アドオンなどを確認します。`npm test` は FFmpeg を使う素材テストも実行します。

## 配布版との関係

[Preview 6](https://github.com/stangun1024/VJRIG/releases/tag/v0.1.0-preview.6) の Windows ZIP に含まれる `desktop/` の全ファイルを収録しました。開発用 package.json と起動スクリプト、テスト、ネイティブヘルパーのソースを追加しています。Preview 5 以前のリリースタグに本体ソースは含まれません。

練習映像30本と Video Spectrum の初回登録は配布版の機能です。ソース版では [Video Spectrum](Samples/video-spectrum.zip) をアドオン管理から導入できます。配布版向けの Setup-Codex.cmd は同梱ランタイムを参照するため、ソース版では使用しません。

Spout と NDI のヘルパーは任意です。[CMake 定義](native/CMakeLists.txt) は Windows の C++ ビルド環境と Spout SDK のパス `SDK` を使用します。NDI は追加で `NDI_SDK` が必要です。実行先は `runtime/spout/` です。外部 SDK とランタイム、配布用 ZIP の作成環境は含みません。

## 変更を提案する

1. Fork したリポジトリの main から作業ブランチを作ります。OS 依存の変更は [メディア処理](desktop/media-tools.cjs) や [映像入出力](desktop/video-io.cjs) など、該当する部分にまとめてください。
2. 変更に対応するテストを追加します。本体のファイルを増減した場合は [標準アドオンの抽出用一覧](release/desktop-files.txt) も確認してください。
3. Pull Request に目的、再現手順、OS・CPU、テスト結果、確認できなかった項目を記載してください。実機での報告だけでも [Issues](https://github.com/stangun1024/VJRIG/issues) で歓迎します。

個人のパス、素材、DB、接続トークン、外部 SDK、実行バイナリはコミットしないでください。[利用条件](LICENSE.txt) と [配布版の第三者表記](THIRD-PARTY.txt) を参照してください。
