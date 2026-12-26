# 標準アドオンを改造する

**機能を追加するときは、[右クリックで追加・取り外しできる独立モジュール](GUIDE.md)を原則とします。** 例えば「ビート検出を追加して」なら、独自IDのパネルを用意します。「テンポパネルに BEAT ボタンを付けて」のように既存UIの変更を明示された場合に、以下の差し替え手順を使います。同じIDを差し替えると、そのパネルを配置済みの別のページやワークスペースにも変更が及びます。

VJ System v0.1.0 の `Samples/standard` は API 1 の外部パッケージです。[定義一覧](../Samples/standard/addon.json)と[公開ヘルパー](../Samples/standard/sdk.mjs)を含みます。標準の58件を一括で試すことも、1件だけ改造して差し替えることもできます。起動に必要な本体ファイルは編集せず、別の作業フォルダにコピーしてください。

## まずステータス表示だけを変える

1. `Samples/standard` をフォルダごとコピーします。コピーの `addon.json` で、最上位の `id` を `mydesk.status`、`title` を「自分のステータス表示」にします。
2. `addons` 配列に `id` が `dock.status` の項目だけ残します。項目側の `id` と `"replaces": true` は維持し、項目の `title` を「選択・再生状況（改造版）」にします。使わないファイルは配布前に整理できます。
3. [docks/status.mjs](../Samples/standard/docks/status.mjs) の `root.append(external)` の直前に `root.append('自分のステータス表示')` を追加します。
4. 「アドオン管理」から「開発フォルダを登録」でコピー先を指定します。確認画面の差し替え対象が `dock.status` だけであることを確認し、「標準版を差し替えて導入」を選びます。送出を止めてから再起動します。
5. ページ編集で「選択・再生状況（改造版）」を置きます。配置済みのものは同じ ID を引き継ぎます。追加した文字が出れば成功です。
6. 「アドオン管理」で無効化または登録解除し、再起動します。標準版の表示に戻り、配置は残ります。起動できない場合は [復旧手順](../RECOVERY.md) を使います。

標準版と両方を置きたい場合は、登録前に項目側も `mydesk.status` に変え、`replaces` を削除します。通常の追加登録ではパッケージ ID と同じ ID か、その後にピリオドと名前を続けた ID を使います。

## 何を差し替えられるか

| 種類 | 件数 | 入口と確認ポイント |
| --- | ---: | --- |
| dock | 35 | `activate(ctx)`。表示先は `ctx.root`。メニューは `ctx.links.menus`、機器は `ctx.sdk.library.device` と `onDevice` |
| panel | 6 | `activate(sdk,spec)`。共通画面の機能を `sdk.shell` から利用。標準枠の差し替えでは `standard/panels.mjs` と各 create 関数の返り値を維持 |
| ui | 3 | `activate(sdk)`。独自の画面は `sdk.root` に描画。共通ページを使うときは `sdk.workspace()`。従来画面のパーツは `sdk.consolePanels` |
| mixer | 2 | `activate(sdk)` で Mixer を返す。チャンネル対応には `channelMixer: true` を宣言。独自モデルには `providers: ["channelModel"]` を追加。可変入力の下限は `minInputs` |
| video | 6 | `create` を返す。ライブ入力は `liveInput`、MIX の経路を保つ処理は `mixThrough`。FX とブレンドは `frame.liveValue` に追従 |
| layer | 2 | `draw` または `bindLayers`。映像配線は `layerInput` に `deck` または `video` を指定。手動配線時は draw の第4引数で画像を受け取る |
| overlay | 1 | `pip.mjs` のウィンドウ入力。プレビュー対応の video・layer・overlay は `preview: true` を宣言 |
| output | 3 | 出力用の `program()` と `pixels()`、`videoIO`、`recording`、`onFinishRecording` を利用。状態は `ioStatus()` と `active` から通知 |

`sdk.mjs` は公開ヘルパー `globalThis.vjTools` の ES モジュール版です。レイアウト、FX、合成、クリップ処理などを名前付きで import できます。型は [renderer.ts](renderer.ts) の RendererTools、EngineSDK、PerformanceSDK、PanelShell、AddonProviders を参照してください。Node、アプリ内部のファイル、非公開のブリッジを読み込む必要はありません。

## 実行のタイミング

- `addon.json` に関数のコードは書きません。`providers` はエントリーの名前付き export を列挙します。検出だけでは実行されません。承認後、操作画面が必要な関数を読み込みます。
- ui の `templates` は `defaults` 関数と任意の `presets` を持つオブジェクトです。`sessionPresenter(sdk, session)` はクリップ操作をセッションに接続します。dock の `grid(sdk, links)` は従来の2入力画面にもクリップを提供します。`managed` は共通ページでの利用、`clips` はクリップ配置先を示します。
- 非表示の間も動かす接続は dock から `{keepRunning: () => connected}` を返します。削除・終了時には `ctx.signal` または `dispose` で必ず解放します。
- 複数の表示で処理を共有する場合は `service` と `providers: ["serviceFactory"]` を宣言します。サービス名は項目 ID の先頭の `dock.` を取り除いた値です。`sdk.modules.acquire('サービス名:インスタンスID', settings)` で共有し、`bind` で購読、`update` で設定を更新します。例は `automation/panel.mjs` と `automation/runtime.mjs` です。
- 描画の下書きプレビューは本番の出力機器を起動しません。処理側でもプレビューのために機器を開いたり、再生状態を変えたりしないでください。

## 独自の画面とミキサーを試す

[Three Bus](../Samples/stage/addon.json) は新しい ID を持つ UI とミキサーの組です。標準アドオンの差し替えはありません。

1. ライブラリに練習映像があることを確認し、アドオン管理で `Samples/stage` を開発フォルダとして登録し、再起動します。
2. ワークスペースを新規作成し、テンプレートで **Three Bus** を選びます。A・B・C の3枚の操作パネルと各16枠が開きます。
3. 上部で素材を選び、C の16番を押して登録します。もう一度押してロードし、Blue ボタンで送出します。デッキ管理で並べ替えても、再起動しても枠はデッキ C に残ります。各バスで最も手前のデッキを採用し、空なら黒画面です。

### [画面の実装](../Samples/stage/ui.mjs)

- `templates.setup` の `mixer`、`decks`、`buses` で初期構成を指定します。共通ページを使う UI は `sdk.workspace()` と `templates.defaults` で初期配置を作ります。`templates.page` でページ追加の候補、`variants` で別の初期配置も登録できます。
- `sdk.mountPanel('deck', parent, {deck:'c'})` は接続済みの要素にデッキ ID で操作パネルを配置します。標準の操作パネルは各 ID につき1枚です。画面終了時に自動で外れます。独自の panel も `activate` の戻り値で `mount(parent, settings, signal)` を提供できます。終了処理は signal に登録します。旧画面の左右位置から取得する `consolePanels.deck('a'|'b')` も残っています。

### [ミキサーの実装](../Samples/stage/mix.mjs)

- `channelModel` は操作画面と映像エンジンの両方で読み込みます。初期化時に DOM や機器を操作せず、どちらでも同じ定義を返してください。`input` は操作対象の端子数です。実際の合成順は `graph.channels` で決まります。
- `vjTools.createChannelModel` の `buses` に重複のないバス名、`columns` に1台あたりの枠数（0〜4096）を指定します。追加時の送り先は `defaultBus`（省略時は先頭）、自動配線から外すバスは任意の `disconnected` で指定します。`fade: true` にする場合はフェーダーと切替処理も実装します。
- `initial` は `graph.mixState`、`channel` は各チャンネルの `state` の初期値です。JSON で保存できる値を使います。`sdk.saveGrid({slots})` には合成順に全行を渡します。枠は空の `null`、素材 ID、または `{assetId,cueId}` です。設定を変えるときは最新の graph を複製して `sdk.configure(next)` に渡します。
- 独自形式には [ChannelModel](renderer.ts) の `route`（再配置時のデータ）、`validate`（不正な構成で例外）、`describe`（デッキ管理の表示）、任意の `saveGrid` を実装できます。`previous[i]` は移動前の行番号で、新規デッキは −1 です。既存データの列数を変える場合は移行処理が必要です。
- 標準の A/B 合成と MATRIX の12枠は [標準モデル](../Samples/standard/layer-model.mjs) が従来の `matrixSix` 形式で保存します。API 1 の `channelMixer: true` でモデル指定のない2入力ミキサーもこの契約を使います。独自ミキサーに標準の合成・クリップ操作は自動で付きません。

## 登録と復旧

API 1 は1パッケージに最大64件です。差し替えでは標準枠の種類、入出力、コマンド、依存、複数配置、機能フラグ、providers を維持します。設定値や保存済みデータの互換性は作者が確認してください。同一枠に複数の差し替えを同時に有効化できません。登録の有効・無効は全ワークスペースに共通です。開発フォルダの登録でも ZIP の導入でも、確認画面で対象を承認してから再起動します。開発フォルダで差し替える ID を増減するときは、フォルダを再登録して承認します。

`replaces: true`、`providers`、`optional: true`、または dock 以外の項目を含むパッケージは再起動で反映されます。開発フォルダは起動時に再読込されるので、自分が管理する場所だけを登録してください。信頼できるコードだけを使用し、本番前に別のワークスペースで動作を確認してください。無効化はアドオンの実装を元に戻します。素材や保存設定に加えた変更は残ります。
