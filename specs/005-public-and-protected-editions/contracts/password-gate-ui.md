# Contract: 研究版のパスワード入力画面

研究版でのみ表示される。公開版のバンドルには含まれない。

## 表示要素

| 要素 | 日本語 | English |
|---|---|---|
| 見出し | 能登半島DEM断面図ビューア(研究版) | Noto Peninsula DEM Profile Viewer (Research Edition) |
| 説明 | この版は共同研究者向けです。共有されたパスワードを入力してください。 | This edition is for research collaborators. Enter the shared password. |
| パスワード欄 | `<input type="password" autocomplete="current-password">`、ラベル「パスワード」 | "Password" |
| ボタン | 開く | Open |
| 処理中 | 確認しています… | Checking… |
| 誤パスワード | パスワードが正しくありません。 | Incorrect password. |
| 読込失敗 | 研究版の設定を読み込めませんでした。ページを再読み込みしてください。 | Could not load the research configuration. Please reload the page. |
| 利用条件の注意書き(FR-010) | 豪雨後DEM(国土交通省北陸地方整備局提供)およびその派生物は、研究目的に限り利用を許諾されたデータです。再配布・公開はできません。 | The post-rainfall DEM (provided by the Hokuriku Regional Development Bureau, MLIT Japan) and its derivatives are licensed for research use only. Redistribution or publication is not permitted. |
| 言語切替ボタン | 既存と同じ(`?lang=` / localStorage) | same |

## 振る舞い

- Enterキーでも送信できる。処理中はボタンと入力欄を無効化する。
- 成功時: パスワード画面を取り除き、既存のアプリ画面を構築する。アプリ画面のヘッダーに「研究版」バッジを表示し、
  利用条件の注意書きをコントロール欄の末尾に常時表示する。
- 誤パスワード時: 入力欄を空にしてフォーカスを戻し、エラーを表示する。回数制限は設けない(静的サイトでは
  意味を持たないため。総当たり耐性は鍵導出の反復回数とパスワード強度で確保する)。
- `<title>` は「能登半島DEM断面図ビューア(研究版)」/ "... (Research Edition)"。
- 公開版の画面・文言は変更しない(研究版バッジ・注意書きは研究版のみ)。
