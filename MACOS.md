# Mac で Preview 6 の起動を試す

macOS 版は開発協力者を募集中です。配布中のアプリは Windows x64 用で、Mac 実機での動作は未確認です。最初の目標は空の卓の表示と再起動です。

## 最初の確認

Node.js 24 系と Git を用意し、ターミナルで実行します。Apple Silicon では使用した Node.js のアーキテクチャも記録してください。

```sh
git clone https://github.com/stangun1024/VJRIG.git
cd VJRIG
node -p "process.version + ' ' + process.arch"
npm ci
npm run test:core
npm start
```

1. 起動したら 2DECK VDJ と PROGRAM の表示を確認します。画面の配置を変えて終了し、再起動後にも残っているか確かめてください。
2. 起動しない場合も、どのコマンドで止まったかが役立ちます。[Issues](https://github.com/stangun1024/VJRIG/issues) に macOS の版、CPU、Node.js の版、最初のエラーを添えてください。ユーザー名やパスは伏せてください。

## 移植に取り組む方へ

- **素材の読み込み**　[media-tools.cjs](desktop/media-tools.cjs) の `bin()` は Windows の .exe を参照します。Mac では FFmpeg と FFprobe の実行パスを解決する処理が必要です。録画でも実行ファイルの存在を検査します。Windows 専用の `npm run setup:media` は使いません。[素材テスト](tests/library.test.cjs) も同じパス解決に切り替えると、テストを共有できます。
- **最初の演奏**　短い MP4 を A と B へ読み込み、サムネイル、再生、シーク、クロスフェード、PROGRAM の外部画面表示を順に確認します。音声、MIDI、OSC は別々に結果を記録してください。
- **機材と入出力**　[video-io.cjs](desktop/video-io.cjs) と [native](native/CMakeLists.txt) は Windows の実装です。Spout、NDI、Syphon への対応は初回起動の確認から切り離せます。カメラ・画面収録・マイクは必要な機能ごとに権限と動作を確認してください。

[開発手順と Pull Request の送り方](CONTRIBUTING.md)も参照してください。
