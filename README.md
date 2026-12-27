# VJ System

**あなたなら、どんなVJ卓を作る？**

左右のジョグで映像のタイミングを合わせる。サビで6層の映像を一気に重ねる。

VJ System は、演奏に合わせてパネルを並べ替え、欲しい機能を AI と一緒にアドオンとして作れる Windows 用 VJ ソフトです。

**[Windows x64 版をダウンロード（ZIP・約400 MB）](https://github.com/stangun1024/VJSystem-Releases/releases/download/v0.1.0-preview.3/VJSystem-v0.1.0-win-x64.zip)**　·　[紹介動画（70秒・音あり・MP4）](https://raw.githubusercontent.com/stangun1024/VJSystem-Releases/main/preview.mp4)　·　[リリース情報](https://github.com/stangun1024/VJSystem-Releases/releases/tag/v0.1.0-preview.3)

[![紹介動画の抜粋。左から2デッキのクロスフェード、MATRIX 6での映像合成、音に合わせて映像を切り抜くVideo Spectrum](guide/showcase.gif)](https://raw.githubusercontent.com/stangun1024/VJSystem-Releases/main/preview.mp4)

**Developer Preview 3 で試せること**　2DECK VDJ、MATRIX 6、ページ編集、アドオンの自作。練習映像30本付きで、AI や外部機材がなくても演奏できます。

> 右の **Video Spectrum** は追加アドオンの作例です。Preview 3 の ZIP には Video Spectrum と MCP サーバーは含まれません。動画では会話と操作を一部再現し、導入手順を短縮しています。

## 青いリングと橙の格子で、最初のミックス

1. [本体 ZIP](https://github.com/stangun1024/VJSystem-Releases/releases/download/v0.1.0-preview.3/VJSystem-v0.1.0-win-x64.zip) と [照合用の .sha256](https://github.com/stangun1024/VJSystem-Releases/releases/download/v0.1.0-preview.3/VJSystem-v0.1.0-win-x64.zip.sha256) を保存します。PowerShell で `Get-FileHash .\VJSystem-v0.1.0-win-x64.zip` を実行し、値を照合します。GitHub の「Source code」には実行環境が含まれません。
2. ZIP をすべて展開し、**はじめに.html** を開きます。**VJSystem.cmd** をダブルクリックして「取得して起動」を選びます。初回は [FFmpeg 9.0.1 と FFprobe](https://github.com/GyanD/codexffmpeg/releases/tag/9.0.1) を取得します（約111 MB）。手動配置の手順もガイドにあります。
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
| **0:52　AI との連携** | 開発版では MCP 経由で AI にパネルの配置や素材のタグ付けを頼めます。Preview 3 では「ページ編集」と「素材管理」から手動で操作できます。 |

## AI と一緒に、切替卓にボタンを足す

展開先の `Samples/switcher` をコピーして、コードを編集できる AI にそのフォルダと [SDK ガイド](sdk/GUIDE.md)を渡してみてください。

> CUT の隣に AUTO ボタンを追加して。A と B の割合はそのまま表示して、独立したパネルとして「ページ編集」から追加できるようにしてほしい。登録方法と元に戻す手順も教えて。

[元のパネル](Samples/switcher/main.mjs)と[完成例](Samples/complete/main.mjs)を見比べると、違いは `makeButton('AUTO', 'auto')` の1行です。**はじめに.html** の「CUTボタンを改造する」に沿って、コピーに独自の ID を付け、開発フォルダとして登録します。作ったパネルは ZIP に書き出して共有できます。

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

**自宅で試してくださる方を募集中です。** [作例・機材の報告](https://github.com/stangun1024/VJSystem-Releases/issues/new?template=feedback.md)や[不具合の報告](https://github.com/stangun1024/VJSystem-Releases/issues/new?template=bug.md)で、作った卓や最初につまずいた操作を教えてください。投稿は公開されるので、個人情報、パス、素材名、接続トークンは除いてください。

- **ノイズ・稲妻・レーザーなどの練習映像には強い明滅があります。**
- アドオンは本体と同じ権限で動きます。信頼できるコードだけを導入し、事前にバックアップを取ってください。起動できないときは **SafeMode.cmd** を使います。
- 同一 Windows PC の隔離環境、模擬 MIDI、同一 PC 内の OSC 通信で検証しました。別 PC、初見での所要時間、自作機材との実接続、LAN 経由の動作、長時間の本番運用は未検証です。
- Spout は同梱しています。NDI® を使う場合は [NDI 6 Runtime](https://ndi.link/NDIRedistV6) を別途導入してください。外部映像機器との動作は環境に依存します。NDI® is a registered trademark of Vizrt NDI AB. [NDI](https://ndi.video/)
- 本体・SDK・作例の独自コードは 0BSD、練習映像は CC0 1.0 です。第三者の利用条件は配布 ZIP の `THIRD-PARTY.txt` と `runtime/electron` 内のライセンスをご覧ください。

[SDK・機材接続](sdk/GUIDE.md)　·　[AI エージェント向けガイド](AGENTS.md)　·　[復旧とバックアップ](RECOVERY.md)　·　[変更履歴](CHANGELOG.md)　·　[利用条件](LICENSE.txt)
