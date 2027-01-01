# VJRIG

**どんなリグを作りますか？**

左右のジョグで映像のタイミングを合わせる。サビで6層の映像を一気に重ねる。

VJRIG は、演奏に合わせてパネルを並べ替え、欲しい機能を AI と一緒にアドオンとして作れる Windows 用 VJ ソフトです。

**[Windows x64 版をダウンロード（ZIP）](https://github.com/stangun1024/VJRIG/releases/download/v0.1.0-preview.6/VJRIG-v0.1.0-win-x64.zip)**　·　[紹介動画（70秒・音あり・MP4）](https://raw.githubusercontent.com/stangun1024/VJRIG/main/preview.mp4)　·　[リリース情報](https://github.com/stangun1024/VJRIG/releases/tag/v0.1.0-preview.6)　·　[公式プラグイン集](https://github.com/stangun1024/VJRIG-Plugins)

[![紹介動画の抜粋。左から2デッキのクロスフェード、MATRIX 6での映像合成、音に合わせて映像を切り抜くVideo Spectrum](guide/showcase.gif)](https://raw.githubusercontent.com/stangun1024/VJRIG/main/preview.mp4)

**Developer Preview 6 ｜ 本体ソース公開・お知らせ機能を追加**　練習映像30本付き。AI や外部機材がなくても演奏できます。

> 動画では会話と操作を一部再現し、導入手順を短縮しています。右の **Video Spectrum** は同梱の追加アドオンです。AI からの配置編集やタグ操作には [Codex 連携の設定](sdk/CODEX.md)が必要です。

VJ System は VJRIG に改名しました。旧版を終了してデータをバックアップし、新しいフォルダに展開して **VJRIG.cmd** を起動してください。素材ライブラリ、キュー、卓の保存先は従来と同じです。OBS の「VJ System PROGRAM」、Spout・NDI の「VJ System」、Codex の登録名 `vjsystem` も引き続き使えます。

## Preview 6 の新機能

歯車 →「アプリの更新」→「更新を確認」で、最新バージョンとお知らせを確認できます。起動時の自動確認は同じ画面でオフにできます。再生・録画・外部出力中は自動通知を表示しません。

[本体ソース](https://github.com/stangun1024/VJRIG/blob/v0.1.0-preview.6/desktop/main.cjs)・[開発手順](https://github.com/stangun1024/VJRIG/blob/v0.1.0-preview.6/CONTRIBUTING.md)・[macOS 移植メモ](https://github.com/stangun1024/VJRIG/blob/v0.1.0-preview.6/MACOS.md)

**Mac で起動を試してくれる方を募集しています。** macOS 版はまだ実機未検証です。空の卓が開くかどうかだけでも、[Issues](https://github.com/stangun1024/VJRIG/issues) でお知らせください。

## 青いリングと橙の格子で、最初のミックス

1. [本体 ZIP](https://github.com/stangun1024/VJRIG/releases/download/v0.1.0-preview.6/VJRIG-v0.1.0-win-x64.zip) と [照合用の .sha256](https://github.com/stangun1024/VJRIG/releases/download/v0.1.0-preview.6/VJRIG-v0.1.0-win-x64.zip.sha256) を保存します。PowerShell で `Get-FileHash .\VJRIG-v0.1.0-win-x64.zip` を実行し、値を照合します。GitHub の「Source code」には実行環境が含まれません。
2. ZIP を新しいフォルダにすべて展開し、**はじめに.html** を開きます。**VJRIG.cmd** をダブルクリックして「取得して起動」を選びます。初回は [FFmpeg 9.0.1 と FFprobe](https://github.com/GyanD/codexffmpeg/releases/tag/9.0.1) を取得します（約111 MB）。手動配置の手順もガイドにあります。
3. 左下の **First Mix** で **A-Orbit** を選び、右下の「A にロード」を押します。次に **B-Grid** を「B にロード」します。
4. **PROGRAM** の下のフェーダーを左から右へ。中央で青と橙が重なります。端まで動かしたら、**CUT** で瞬時に、**AUTO** でゆっくり切り替えてみてください。

![2DECK VDJ で左右のデッキに A-Orbit と B-Grid を読み込んだ画面](guide/mix.png)

## 自分の演奏に合わせて卓を組む

| PV の見どころ | 試してみること |
| --- | --- |
| **0:12　2DECK VDJ** | 再生中のジョグを回してタイミングを微調整。曲の頭で出したい場面は、空の HOT CUE パッドに登録して呼び出せます。 |
| **0:19　ページ編集** | パネルの境界をドラッグしてプレビューを大きく。ブランクのページを追加すれば、同じ映像を流したまま、演奏用と素材探し用の画面を切り替えられます。 |
| **0:25　MATRIX 6** | 下の段に **Chrome Knot**、上の段に **Star Dust** を置き、合成を **Screen** に。上の段の不透明度を上げると、立体の上に光の粒が浮かびます。 |
| **0:32　アドオン制作** | 「映像そのものをスペクトラムにしたい」から生まれたのが **Video Spectrum**。音の帯域ごとに映像を細く切り抜き、低音から高音までの強さを帯の高さで見せます。 |
| **0:52　AI との連携** | [Codex 連携](sdk/CODEX.md)を設定して、パネルの配置や素材のタグ付けを頼めます。最初は「青のタグが付いた素材を探して」と声をかけてみてください。 |

### PV の演出を試す

**[Video Spectrum](Samples/video-spectrum/README.md)** は新規環境で初回起動時に登録されます。「アドオン」→「アドオン管理」→「導入済み」で `vj.spectrum` が有効か確認します。既存環境で未導入なら「ZIPをインストール」で [video-spectrum.zip](Samples/video-spectrum.zip) を選び、再起動します。同じ管理画面で無効化・削除もできます。

1. 「ページ編集」でデッキ A を右クリックし、「新規モジュールを追加」→「エフェクト」→ **Video Spectrum Mask** をデッキ A と A/B MIX の間に挿入します。
2. もう一度右クリックし、「既存モジュールを追加」→ **Video Spectrum** を配置して保存します。
3. 同梱映像は無音です。「音声設定」で音の出ている解析入力を選び、パネルの「開始」を押します。帯域数やミラーを変え、「停止」で元の映像に戻せます。

[定義](Samples/video-spectrum/addon.json)　·　[操作パネル](Samples/video-spectrum/panel.mjs)　·　[映像マスク](Samples/video-spectrum/mask.mjs)　·　[AI と登録・配線を確認する](Samples/video-spectrum/README.md)

### Codex で素材を探す・卓を編集する

Codex は別途必要です。展開先で **Setup-Codex.cmd** を実行し、そのフォルダを Codex で開きます。VJRIG の「アドオン」→「入出力・連携」→「外部ツール連携」→「接続設定」で **Codex 連携を開始**。最初は「AIに直接操作を許可」をオフにして、変更を保存する前に提案を確認できます。[初回設定・接続確認・解除の手順](sdk/CODEX.md)

## AI と一緒に、切替卓にボタンを足す

展開先の `Samples/switcher` をコピーして、コードを編集できる AI にそのフォルダと [SDK ガイド](sdk/GUIDE.md)を渡してみてください。

> CUT の隣に AUTO ボタンを追加して。A と B の割合はそのまま表示して、独立したパネルとして「ページ編集」から追加できるようにしてほしい。登録方法と元に戻す手順も教えて。

[元のパネル](Samples/switcher/main.mjs)と[完成例](Samples/complete/main.mjs)を見比べると、違いは `makeButton('AUTO', 'auto')` の1行です。**はじめに.html** の「CUTボタンを改造する」に沿って、コピーに独自の ID を付け、開発フォルダとして登録します。作ったパネルは ZIP に書き出して共有できます。

### 公式プラグイン集

[**VJRIG-Plugins**](https://github.com/stangun1024/VJRIG-Plugins) では、映像エフェクトや音声解析、外部機器との連携に使えるアドオンを順次公開する予定です。現在は初回公開の準備中です。オンラインカタログの登録方法もこちらで確認できます。

### もっと試すなら

- **音で FX を動かす**　[Audio Reactive](Samples/audio-reactive.zip) をアドオン管理から導入して再起動。音声設定で音の出ている解析入力を選び、パネルで変調先を指定して「開始」を押します。同梱映像は無音です。
- **手元の機材で操る**　MIDI のボタンを CUT に、つまみをフェーダーに割り当てます。OSC は Python 3.10 以降で[送受信サンプル](Samples/osc.py)を試せます。
- **ミキサーから作り替える**　[Three Bus](Samples/stage/addon.json) は3デッキ・16列のクリップと3つの送出バスを使う作例です。[標準アドオン58件のソース](Samples/standard/addon.json)と[改造・復旧手順](sdk/STANDARD.md)も公開しています。

<details>
<summary>練習映像30本の内訳と、既存ライブラリでの使い方</summary>

新規ライブラリには5つのプレイリストがタグ付きで登録されます。

| プレイリスト | 本数 | 使い方 |
| --- | ---: | --- |
| First Mix | 2 | 青いリングと橙の格子で切り替えを練習 |
| テストトーン | 8 | カラーバーや波形で出力を確認 |
| 白黒マスク | 8 | Multiply で下の映像を模様に沿って切り抜く |
| オーバーレイFX | 8 | Screen や Add で粒子や光を重ねる |
| 3Dモデル | 4 | 立体のループを背景に使う |

First Mix 以外の PHASE 28 はフルHD・30fps・8秒の MP4 です。120 BPM の16拍分でループします。素材管理で「六角形」「粒子」などを検索できます。

既存ライブラリでは「＋ 素材」から `Samples/Videos` を追加してください。手動追加では初回用のタグとプレイリストは付きません。再生時に元ファイルを参照するため、展開先に映像を残してください。

</details>

## 試用にあたって

**自宅で試してくださる方を募集中です。** [作例・機材の報告](https://github.com/stangun1024/VJRIG/issues/new?template=feedback.md)や[不具合の報告](https://github.com/stangun1024/VJRIG/issues/new?template=bug.md)で、作った卓や最初につまずいた操作を教えてください。投稿は公開されるので、個人情報、パス、素材名、接続トークンは除いてください。

- **ノイズ・稲妻・レーザーなどの練習映像には強い明滅があります。**
- アドオンは本体と同じ権限で動きます。信頼できるコードだけを導入し、事前にバックアップを取ってください。起動できないときは **SafeMode.cmd** を使います。
- 同一 Windows PC の隔離環境、模擬 MIDI、同一 PC 内の OSC 通信で検証しました。別 PC、初見での所要時間、自作機材との実接続、LAN 経由の動作、長時間の本番運用は未検証です。
- Spout は同梱しています。NDI® を使う場合は [NDI 6 Runtime](https://ndi.link/NDIRedistV6) を別途導入してください。外部映像機器との動作は環境に依存します。NDI® is a registered trademark of Vizrt NDI AB. [NDI](https://ndi.video/)
- 本体・SDK・作例の独自コードは 0BSD、練習映像は CC0 1.0 です。第三者の利用条件は配布 ZIP の `THIRD-PARTY.txt` と `runtime/electron` 内のライセンスをご覧ください。

[SDK・機材接続](sdk/GUIDE.md)　·　[AI エージェント向けガイド](AGENTS.md)　·　[復旧とバックアップ](RECOVERY.md)　·　[変更履歴](CHANGELOG.md)　·　[利用条件](LICENSE.txt)
