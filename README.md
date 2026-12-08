# feedback-skill-creator

Googleフォームの事前入力URL（`?usp=pp_url&entry.XXX=...`）を活用し、**AIエージェントとの会話からフィードバックを収集・構造化する `SKILL.md` と Googleフォーム一式**を数クリックで生成できる Google スプレッドシートテンプレート＆Apps Script です。

## コンセプト

- **Conversational Feedback**: フォームへの手入力をAIとの自然な会話に置き換える
- **Context-aware**: 会話履歴・実行ログ・閲覧中の画面URLをAIが自動補完する
- **Zero Backend**: 専用サーバーや認証基盤は不要。Googleフォーム＆スプレッドシートをそのまま利用
- **Self-contained Skill**: 生成される `SKILL.md` は外部スクリプト不要の単体ファイル。Claude Code / Codex / Gemini in Chrome など幅広いエージェントで動作

```mermaid
flowchart LR
  subgraph Setup["初回セットアップ（数クリック）"]
    T["スプレッドシートテンプレートをコピー"] --> G["GASで自動生成"]
    G --> F["Googleフォーム作成"]
    G --> S["回答シート連携（同一スプレッドシート）"]
    G --> M["SKILL.md / Chrome用 .zip 生成"]
  end

  subgraph Daily["日常のフィードバック収集（GAS不要）"]
    U["利用者: 問題をAIに話す"] --> A["AIエージェント + SKILL.md"]
    A --> L["事前入力済みGoogleフォームURL生成"]
    L --> U2["利用者が内容確認して送信"]
    U2 --> S
  end
```

## クイックスタート（テンプレートを使う）

> **テンプレートスプレッドシート（コピー用URL）**:
> [テンプレートをコピーして作成](https://docs.google.com/spreadsheets/d/1K-YjyzXSG-Vyz9amG5feKMM199meTalv4jjH6qYK9xc/copy)

1. **テンプレートをコピー**: 上のリンクから自分のGoogleドライブにスプレッドシートをコピーします。
2. **設定を入力して実行**:
   - `Setup` シートの `B5:B11`（フォーム名、収集対象、スキル名、種別、メール収集有無、言語など）を編集します。
   - 上部メニュー **「Feedback Skill」→「1. フォームとスキルを生成」** をクリックします（初回のみGoogleの権限許可画面が表示されます）。
3. **スキルを配布・インポート**:
   - 生成完了ダイアログから **「Chrome用 .zip をダウンロード」** または **「SKILL.md をダウンロード」** をクリックします。
   - 回答はコピーしたスプレッドシート内に自動追加される `フォームの回答 1` シートに蓄積されます。
- Google Workspace アカウントで生成したフォームは、組織ポリシーにより既定で組織内限定になる場合があります。外部からも回答を受け付ける場合は、生成後の「フォーム編集画面」から回答制限を変更してください。

### 生成したスキルのインポート方法

- **Gemini in Chrome**: `chrome://skills` を開き、ダウンロードした `<skill-name>.zip`（ルート直下に `SKILL.md` のみを格納）をインポートします。
  - ※ Gemini in Chrome のサイドパネルではセキュリティ仕様により事前入力URLがクリック可能なリンクにならない場合があります。スキルが出力するコードブロック内のプレーンテキストURLをコピーし、ブラウザのアドレスバーに貼り付けて開いてください。
- **Claude Code / Codex / Antigravity 等**: `<skill-name>/SKILL.md` としてスキルディレクトリに配置します。

※ 生成完了後、日常的なフィードバック収集では GAS の実行は不要です。

## テンプレートを自分で構築する（ソースから再現）

公開テンプレートを使わず、自分で新規スプレッドシートから構築する場合:

1. 新規 Google スプレッドシートを作成します。
2. メニュー **「拡張機能」→「Apps Script」** を開きます。
3. プロジェクト設定（歯車アイコン）で **「`appsscript.json` マニフェストファイルをエディタで表示する」** を有効にします。
4. このリポジトリの `gas/` 配下の4ファイルを同名のファイルとして貼り付けます:
   - `gas/appsscript.json`
   - `gas/Code.gs`
   - `gas/SkillTemplate.gs`
   - `gas/Dialog.html`
5. エディタ上で `initializeTemplate` 関数を1回実行すると、`Setup` / `Output` シートが自動構築されます。
6. スプレッドシートを再読み込みすると、上部メニューに **「Feedback Skill」** が表示されます。

## 権限とセキュリティ

GAS の初回実行時に求められる OAuth スコープは `gas/appsscript.json` で最小限に限定しています（Google Drive 全体へのアクセス権限は要求しません）。

| スコープ | 用途 |
| --- | --- |
| `https://www.googleapis.com/auth/forms` | フィードバック用 Google フォームの作成、質問追加、事前入力URL生成、回答先スプレッドシートの設定 |
| `https://www.googleapis.com/auth/spreadsheets.currentonly` | コピーしたこのスプレッドシート自身の `Setup` 読み取りと `Output` 書き込み |
| `https://www.googleapis.com/auth/script.container.ui` | カスタムメニューと `SKILL.md` ダウンロード用モーダルダイアログの表示 |

- スプレッドシートをコピーするとスクリプトは利用者自身の所有となり、外部サーバーへデータは一切送信されません。
- 初回実行時、Googleの「このアプリはGoogleで確認されていません」警告が表示される場合があります（個人所有の未審査スクリプトの標準動作です）。「詳細」→「（プロジェクト名）に移動」で実行できます。

## リポジトリ構成

```text
feedback-skill-creator/
├── gas/
│   ├── appsscript.json        # Apps Script マニフェスト（最小スコープ定義）
│   ├── Code.gs                # テンプレート初期化・フォーム作成・Entry ID抽出・出力
│   ├── SkillTemplate.gs       # 設定バリデーション・URL解析・SKILL.md生成（純粋関数）
│   └── Dialog.html            # 完了ダイアログ（コピー / SKILL.md DL / Chrome用 .zip DL）
├── examples/
│   ├── skill-feedback/SKILL.md
│   └── webapp-feedback/SKILL.md
├── tests/
│   └── skill-template.test.mjs
├── LICENSE
└── README.md
```

## 開発・テスト

Node.js 標準のテストランナーのみで動作します（外部パッケージ不要）:

```bash
node --test tests/skill-template.test.mjs
```

## ライセンス

[MIT License](LICENSE)
