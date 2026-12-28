# muse-space-sdk-shim

Muse の TypeScript Space を Muse 環境の外（ローカルMacや最小VM）で
**型チェックとビルド** できるようにするための、`@hatch/space-sdk` の
ローカル代替実装です。公式SDKではありません。

公式SDKはnpm未公開で、Museランタイム内の
`/opt/hatch/skills/spaces/ts-runtime/dist/space-sdk.tgz` にしか存在しないため、
Spaceのソースを外へ持ち出すと `bun install` も `bun run typecheck` も通りません。
このシムは「型が本物に近い代替」を提供し、外からでも
`bun run typecheck` / `bun run build` が回るようにします。

## スコープ

- 対象: 型チェックとビルドのみ
- 対象外: ランタイムの完全再現（blob保存の中身、cron、配信、AI呼び出し等）。
  `makeCtx` の `blobs` / `executePrivileged` / `agent.spawnTask` は
  明示的なエラーで落ちるスタブです。実行環境としては使えません。

## 使い方

消費側プロジェクトで、一時コピー（またはローカルチェックアウト）上の
`package.json` の依存先をこのリポジトリに向けるだけです。
Muse へデプロイするときは、元の `file:/opt/hatch/...` に戻してください。

```json
"dependencies": {
  "@hatch/space-sdk": "file:../muse-space-sdk-shim"
}
```

前提（peerDependencies）: `zod`、`drizzle-orm`、`@tanstack/react-query`、`react`。
`buildClient` を使う場合は、消費側に `bun-plugin-tailwind` のdevDependencyが必要です
（公式SDKは独自に同梱しています）。

## APIカバレッジ

公開されている複数のMuse Spaceソース（yuqtai/deal-radar、
tangentstorm/muse-gtd、charry99/christmas-kingdom、
LucasSwitz/muse-terminal-demo、Doctor-Hand/Muse-Job-Hunter、
tanak/thread-audio-player）で実際に使われていた面を実装しています。

サーバー (`@hatch/space-sdk`):
- `z`（zodの再エクスポート）
- `defineAction` / `ActionDef` / `ActionsModule` / `Ctx`
- `Ctx.db<S>()` — 本物のDrizzle `BunSQLiteDatabase<S>` を返し、`batch()` も型に含む
- `Ctx.blobs` — `getUrl` / `put` / `delete`
- `Ctx.viewer` / `Ctx.slug` / `Ctx.inference.complete` / `Ctx.tool.web_search`
- `Ctx.invalidateQueries()`
- `Ctx.executePrivileged(contract, args)`
- `Ctx.agent.spawnTask(prompt, opts?)`
- `definePrivilegedContracts` / `definePrivilegedHandlers`
- `refreshStatusSchema` / `refreshStatus` / `refreshData` / `startBackgroundRefresh` / `finishBackgroundRefresh`（型のみ、実行時スタブ）

クライアント (`@hatch/space-sdk/client`):
- `createActionClient` — `./actions` へPOSTするProxy
- `ApiRequest` / `ApiResponse` — zod input/outputを保持
- `spaceQueryClient`
- `SafeAreaTopScrim`
- `setFailureNoticeText` / `bytesToBase64` / `RefreshStatusLine`

アイコン (`@hatch/space-sdk/icons`):
- `Icon` / `IconGlyph` — `viewBox` と `paths` を持つプレーンなデータのグリフをSVGで描く

その他:
- `@hatch/space-sdk/fields` の `actionFields` — 型のみ保持。
  実物はビルド時マクロですが、シムは型情報をランタイムで持たないため
  空オブジェクトを返します。型チェックとバンドルは通りますが、
  ローカルでビルドしたクライアントは `actionFields` を使うフォームを
  描画する時点で例外になります（ローカル実行は対象外）
- `@hatch/space-sdk/build` の `buildClient` — `client/index.html` を
  `client/dist` へバンドル

未対応として既知のもの:
- 実SDKの `Ctx` にあるかもしれないその他のフィールド
  （例: `emit` や各種メタ情報）。使用箇所が見つかれば追加します。

## 検証

このシムを差し替えて型チェック＋ビルドが通ることを実証済みのスペース:
- tanak/thread-audio-player — typecheck / build（server+client）通過
- tangentstorm/muse-gtd — typecheck通過（特権契約を使用）
- tanak/muse-spaces の12スペース全部 — typecheck通過（GitHub Actionsでも実行）

Doctor-Hand/Muse-Job-Hunter でも `ctx.agent.spawnTask` の使用箇所は
型が通り、残るエラーは未使用importとハンドラ戻り値の不一致（いずれも
シム起因ではなく、本来のSDKでも出る性質のものでした）。

## 設計の参考

型の付け方（zodスキーマを保持する `defineAction`、Drizzleを返す `Ctx.db`、
Proxyの `createActionClient`）は、同じ問題を解いた
[yuqtai/deal-radar の `standalone/space-sdk/`](https://github.com/yuqtai/deal-radar/tree/main/standalone/space-sdk)
（MIT）を参考にしています。本リポジトリは複数スペースで共有できる形に切り出し、
`blobs` / `fields` / 特権契約 / `agent.spawnTask` の面を足したものです。

## ライセンス

MIT
