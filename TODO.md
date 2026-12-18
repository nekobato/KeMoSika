# TODO

最終同期日: 2026-07-15

## 現在地

同期確認時点のローカル`main`は`989ccce`で、この文書以外の未コミット差分はなく、保存済みの`origin/main`より10 commit遅れている。
`origin/main`にはSentry導入とElectron、Vite、TypeScript等のdependency updateがmerge済みである。

## 最優先

- [ ] ローカル`main`を`origin/main`へ安全にfast-forwardし、10 commit分の変更を現在地にする。
- [ ] Sentry merge時のGitHub ActionsとReleaseを確認し、意図しないartifact公開がなかったか記録する。
- [ ] dependency update後のmacOSとWindows packageをsmoke testする。

## Runtimeとsecurity

- [ ] `uiohook:start`と`visualizer:start`のruntime戻り値`{ started, reason }`をpublic API型と一致させる。
- [ ] preloadの`openUrl`をmain handlerへ接続するか、dead APIとして削除する。
- [x] Sentryの送信方針を確定（2026-09-10）。初期OFF・任意ONを維持し、アプリversion・OS・例外・stack traceを送信する。ユーザー固有のローカルpathは伏せ、key input・layout・component props・breadcrumbs・添付ファイルは送らない。既存SDKの自動例外捕捉と`reportError`を対象にmainの送信前フィルターで適用する。
- [ ] layout import rollback、IPC sender validation、uiohookとglobal shortcutのlifecycle testを追加する。

## UIと初期データ

- [ ] [エディタの実装計画](./plans/editor-ui/README.md) に沿って画面を移行し、[段階別のQA](./plans/editor-ui/qa.md) を実施する。
- [ ] キャンバスサイズをdragで変更できるようにする。
- [ ] `onRotateGroup`がgroupの中心を基準に回転するようにする。
- [ ] MacBook Airのkeyboard layoutを追加する。
- [ ] NuPhy Air75のkeyboard layoutを追加する。

## 文書

- [ ] README、既存TODO、versionとtagを現在の実装へ同期する。
