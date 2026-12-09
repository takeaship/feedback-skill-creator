/**
 * Pure functions for config validation, prefilled URL parsing, and SKILL.md generation.
 * Compatible with both Google Apps Script (global scope) and Node.js (CommonJS tests).
 */

var DEFAULT_CATEGORIES_JA = ['不具合', '改善要望', '質問・その他', '良かった点'];
var DEFAULT_CATEGORIES_EN = ['Bug', 'Improvement', 'Question / Other', 'Positive Feedback'];

var FIELD_LABELS = {
  ja: {
    target: { title: 'フィードバック対象', help: '対象のスキル名・サービス名・ツール名など' },
    category: { title: '種別', help: 'フィードバックの分類' },
    summary: { title: 'タイトル', help: 'フィードバックの要点を1行で' },
    body: { title: 'フィードバック本文', help: 'やりたかったこと・期待した結果・実際の結果・影響など' },
    reference: { title: '関連URL・ファイルパス', help: '該当画面のURLやファイルパス（任意）' },
    environment: { title: '環境・バージョン', help: '利用したAIエージェント、ブラウザ、OSなど（任意）' },
  },
  en: {
    target: { title: 'Target', help: 'Skill name, web app, or tool name' },
    category: { title: 'Category', help: 'Type of feedback' },
    summary: { title: 'Summary', help: 'One-line summary of the feedback' },
    body: { title: 'Details', help: 'Goal, expected behavior, actual behavior, and impact' },
    reference: { title: 'Related URL / File Path', help: 'Page URL or relevant file path (optional)' },
    environment: { title: 'Environment / Version', help: 'AI agent, browser, OS, or version (optional)' },
  },
};

function getFieldLabels(language) {
  return language === 'en' ? FIELD_LABELS.en : FIELD_LABELS.ja;
}

function normalizeLanguage(value) {
  var normalized = String(value || '').trim().toLowerCase();
  if (normalized === 'en' || normalized === 'english' || normalized === '英語') {
    return 'en';
  }
  return 'ja';
}

function parseBooleanSetting(value) {
  if (typeof value === 'boolean') return value;
  var normalized = String(value || '').trim().toLowerCase();
  return (
    normalized === 'true' ||
    normalized === 'yes' ||
    normalized === 'on' ||
    normalized === '1' ||
    normalized === 'はい' ||
    normalized === '収集する'
  );
}

function parseCategories(value, language) {
  var raw = Array.isArray(value) ? value.join(',') : String(value || '');
  var parts = raw
    .split(/[,、\n]/)
    .map(function (item) {
      return item.trim();
    })
    .filter(function (item) {
      return item.length > 0;
    });

  var unique = [];
  for (var i = 0; i < parts.length; i++) {
    if (unique.indexOf(parts[i]) === -1) {
      unique.push(parts[i]);
    }
  }

  if (unique.length === 0) {
    return language === 'en' ? DEFAULT_CATEGORIES_EN.slice() : DEFAULT_CATEGORIES_JA.slice();
  }
  return unique;
}

function normalizeConfig(raw) {
  var input = raw || {};
  var language = normalizeLanguage(input.language);
  var formTitle = String(input.formTitle || '').trim();
  var targetDescription = String(input.targetDescription || '').trim();
  var skillName = String(input.skillName || '').trim().toLowerCase();
  var categories = parseCategories(input.categories, language);
  var collectEmail = parseBooleanSetting(input.collectEmail);
  var extraInstructions = String(input.extraInstructions || '').trim();

  var errors = [];
  if (!formTitle) {
    errors.push(language === 'en' ? 'Form title is required.' : 'フォーム名は必須です。');
  }
  if (!targetDescription) {
    errors.push(
      language === 'en' ? 'Target description is required.' : '収集対象の説明は必須です。'
    );
  }
  if (!skillName) {
    errors.push(language === 'en' ? 'Skill name is required.' : 'スキル名は必須です。');
  } else if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(skillName)) {
    errors.push(
      language === 'en'
        ? 'Skill name must contain only lowercase letters, numbers, and hyphens (e.g. feedback-collector).'
        : 'スキル名は英小文字・数字・ハイフンのみで指定してください（例: feedback-collector）。'
    );
  }

  if (errors.length > 0) {
    throw new Error(errors.join('\n'));
  }

  return {
    formTitle: formTitle,
    targetDescription: targetDescription,
    skillName: skillName,
    categories: categories,
    collectEmail: collectEmail,
    language: language,
    extraInstructions: extraInstructions,
  };
}

/**
 * Extracts base viewform URL and entry.<digits> parameter key from a Google Forms prefilled URL.
 */
function parsePrefilledEntryId(prefilledUrl) {
  var url = String(prefilledUrl || '').trim();
  var queryIndex = url.indexOf('?');
  if (queryIndex === -1) {
    throw new Error('Prefilled URL has no query string: ' + url);
  }

  var baseUrl = url.slice(0, queryIndex);
  var query = url.slice(queryIndex + 1);
  var match = query.match(/(?:^|&)(entry\.\d+)=/);
  if (!match) {
    throw new Error('Could not find entry.<id> parameter in prefilled URL: ' + url);
  }

  return {
    baseUrl: baseUrl,
    entryKey: match[1],
  };
}

function yamlQuote(str) {
  return (
    '"' +
    String(str || '')
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"')
      .replace(/\r?\n/g, ' ')
      .trim() +
    '"'
  );
}

function truncateDescription(text, maxLength) {
  var limit = maxLength || 1000;
  var clean = String(text || '')
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length <= limit) return clean;
  return clean.slice(0, limit - 3).trim() + '...';
}

function buildSkillDescription(config) {
  if (config.language === 'en') {
    return truncateDescription(
      'Collects structured feedback about ' +
        config.targetDescription +
        ' through natural conversation and generates a pre-filled Google Forms link (' +
        config.formTitle +
        '). Use when the user reports a bug, shares an improvement request, or asks to send feedback.',
      1000
    );
  }
  return truncateDescription(
    config.targetDescription +
      'に関する不具合報告・改善要望・感想を会話から整理し、入力済みのGoogleフォームURL（' +
      config.formTitle +
      '）を生成するスキル。ユーザーが「フィードバックして」「不具合を報告したい」「改善要望を送りたい」などと依頼したときに使用する。',
    1000
  );
}

function buildSkillMarkdown(config, formMeta) {
  var labels = getFieldLabels(config.language);
  var description = buildSkillDescription(config);
  var entries = formMeta.entries;
  var baseUrl = formMeta.prefilledBaseUrl;
  var categoriesList = config.categories
    .map(function (c) {
      return '`' + c + '`';
    })
    .join(', ');

  if (config.language === 'en') {
    var enLines = [
      '---',
      'name: ' + config.skillName,
      'description: ' + yamlQuote(description),
      '---',
      '',
      '# ' + config.formTitle + ' — Conversational Feedback Collector',
      '',
      'Collect feedback about **' + config.targetDescription + '** through conversation and output a pre-filled Google Forms URL that the user can review and submit.',
      '',
      '## Principles',
      '',
      '1. **Use existing context first**: Infer target, page URL, commands, errors, and environment from the current conversation or active browser tab. Do not ask the user to repeat information you already have.',
      '2. **Ask only for missing essentials**: Ask at most 1–2 concise follow-up questions only when critical context (such as expected behavior or impact) is missing.',
      '3. **Separate facts from guesses**: Never fabricate root causes, reproduction steps, or requirements the user did not state.',
      '4. **Protect sensitive data**: Never include personal data, credentials, API keys, tokens, session cookies, or confidential customer data in the URL.',
      '5. **User stays in control**: Present a clear summary and the pre-filled link; let the user review, edit, and submit the form themselves.',
      '',
      '## Workflow',
      '',
      '1. Identify what the user wants to report from the conversation and current context.',
      '   - If there are multiple topics, handle each one separately (one pre-filled URL per topic).',
      '   - Do not create a form for topics outside **' + config.targetDescription + '**; tell the user it is out of scope and ask how to proceed.',
      '2. If essential details are missing, ask 1–2 brief clarifying questions.',
      '3. Draft the structured feedback fields:',
      '   - **' + labels.target.title + '** (required): Specific skill, feature, or service name.',
      '   - **' + labels.category.title + '** (required): Must match one of the exact options: ' + categoriesList + '.',
      '   - **' + labels.summary.title + '** (required): Concise one-line title.',
      '   - **' + labels.body.title + '** (required): Structured body (Goal / Expected / Actual / Impact).',
      '   - **' + labels.reference.title + '** (optional): Relevant page URL, file path, or task.',
      '   - **' + labels.environment.title + '** (optional): AI agent, browser, OS, or version if known.',
      '4. Build the pre-filled Google Forms URL using the field mapping below.',
      '5. Output the feedback summary and the pre-filled URL (both as a clickable Markdown link and as a plain-text URL inside a code block so it can be copied in environments where links are disabled).',
      '',
      '## Google Form Definition',
      '',
      '- **Base URL**: `' + baseUrl + '`',
      '- **Query prefix**: `?usp=pp_url`',
      '',
      '| Field | Parameter | Required | Notes |',
      '| --- | --- | --- | --- |',
      '| ' + labels.target.title + ' | `' + entries.target + '` | Yes | Short text |',
      '| ' + labels.category.title + ' | `' + entries.category + '` | Yes | Exact match: ' + categoriesList + ' |',
      '| ' + labels.summary.title + ' | `' + entries.summary + '` | Yes | One-line summary |',
      '| ' + labels.body.title + ' | `' + entries.body + '` | Yes | Multi-line text (`%0A` for newlines) |',
      '| ' + labels.reference.title + ' | `' + entries.reference + '` | No | URL or file path |',
      '| ' + labels.environment.title + ' | `' + entries.environment + '` | No | Agent / browser / OS |',
      '',
      '## URL Construction Rules',
      '',
      '- **Format**:',
      '  ```text',
      '  ' + baseUrl + '?usp=pp_url&' + entries.target + '=...&' + entries.category + '=...&' + entries.summary + '=...&' + entries.body + '=...',
      '  ```',
      '- **If you have a shell/code tool**: Always URL-encode every parameter value programmatically (e.g., `urllib.parse.quote(val, safe="")` or `encodeURIComponent(val)`) and verify total URL length. Pass values via a heredoc or stdin; do not create script files (never write into the skill directory).',
      '- **If you cannot run code (e.g., Gemini in Chrome)**: Encode special characters (`%` -> `%25`, `&` -> `%26`, `#` -> `%23`, `+` -> `%2B`, `=` -> `%3D`, `?` -> `%3F`, space -> `%20`, `(` -> `%28`, `)` -> `%29`, newline -> `%0A`).',
      '- **URL length limit**: Google Forms rejects URLs longer than about 8,000 characters. Keep the full encoded URL under **7,500 characters**. If you cannot measure it, keep all fields together under about 2,000 characters of plain ASCII text (about 600 characters of CJK text).',
      '- If staying within the limit means dropping specifics (numbers, error messages, steps), put a summary in the URL and also print the full, unabridged text in chat for the user to paste into the form.',
      '- Omit optional parameters when empty.',
    ];

    if (config.extraInstructions) {
      enLines.push('', '## Additional Guidelines', '', config.extraInstructions);
    }

    enLines.push(
      '',
      '## Output Format',
      '',
      'Present the summary in plain text, followed by the clickable link and a top-level code block containing the plain-text URL (do NOT nest the code block inside a bullet list, so environments like Gemini in Chrome render the copy button):',
      '',
      '[Open pre-filled feedback form](<GENERATED_URL>)',
      '',
      'If the link above is not clickable (e.g., in Gemini in Chrome), copy the URL below and paste it into your browser address bar:',
      '',
      '```text',
      '<GENERATED_URL>',
      '```',
      '',
      '- Review and edit the pre-filled content in the form before submitting.',
      '- If the form asks whether to use a previous draft, continue with the current pre-filled content instead.'
    );

    return enLines.join('\n') + '\n';
  }

  // Japanese template (default)
  var jaLines = [
    '---',
    'name: ' + config.skillName,
    'description: ' + yamlQuote(description),
    '---',
    '',
    '# ' + config.formTitle + ' — 会話型フィードバック収集スキル',
    '',
    '**' + config.targetDescription + '** に関するフィードバックを会話を通じて整理し、そのまま確認・提出できる入力済みGoogleフォームのURLを生成します。',
    '',
    '## 基本原則',
    '',
    '1. **既存コンテキストを優先する**: 現在の会話履歴、実行ログ、エラー内容、閲覧中のページURLなどから情報を補完し、ユーザーに同じ説明を繰り返させない。',
    '2. **不足情報だけ最小限に質問する**: 改善に不可欠な情報（期待した動作や業務への影響など）が足りない場合のみ、1〜2問だけ簡潔に確認する。',
    '3. **事実と推測を分ける**: ユーザーが述べていない原因・再現手順・要望を捏造しない。推測を含む場合は「推測」と明記する。',
    '4. **機密情報をURLに含めない**: 個人情報、パスワード、APIキー、アクセストークン、顧客の機密情報などは必ず除外またはマスクする。',
    '5. **最終確認と提出はユーザーに委ねる**: 生成した内容のサマリーと入力済みフォームURLを提示し、送信はユーザー自身が行う。',
    '',
    '## ワークフロー',
    '',
    '1. 会話や現在の画面・作業コンテキストから、フィードバック対象と内容を把握する。',
    '   - 話題が複数ある場合は、1件ごとに分けて項目整理とURL生成を行う（1件につきURLを1つ）。',
    '   - **' + config.targetDescription + '** に当てはまらない話題はフォームにせず、対象外であることを伝えて扱いをユーザーに確認する。',
    '2. 重要な情報が不足していれば、1〜2問だけ簡潔に質問する。',
    '3. 以下の項目を整理する:',
    '   - **' + labels.target.title + '**（必須）: 対象のスキル名・サービス名・画面名など',
    '   - **' + labels.category.title + '**（必須）: 次のいずれかと**完全一致**させる → ' + categoriesList,
    '   - **' + labels.summary.title + '**（必須）: 要点を1行で簡潔に',
    '   - **' + labels.body.title + '**（必須）: 「やりたかったこと」「期待した結果」「実際の結果」「影響」などを見出し付きで構造化',
    '   - **' + labels.reference.title + '**（任意）: ページURL、ファイルパス、実行したタスクなど',
    '   - **' + labels.environment.title + '**（任意）: 利用したAIエージェント、ブラウザ、OSなど（分かる場合のみ）',
    '4. 下のフォーム定義を使って事前入力URLを生成する。',
    '5. フィードバック内容のサマリーと事前入力URLを提示する（リンクが無効化される環境でも開けるよう、Markdownリンクに加えてコードブロック内のプレーンテキストURLも出力する）。',
    '',
    '## Googleフォーム定義',
    '',
    '- **ベースURL**: `' + baseUrl + '`',
    '- **クエリ先頭**: `?usp=pp_url`',
    '',
    '| 項目 | パラメータ名 | 必須 | 備考 |',
    '| --- | --- | --- | --- |',
    '| ' + labels.target.title + ' | `' + entries.target + '` | 必須 | 短文 |',
    '| ' + labels.category.title + ' | `' + entries.category + '` | 必須 | 完全一致: ' + categoriesList + ' |',
    '| ' + labels.summary.title + ' | `' + entries.summary + '` | 必須 | 1行要約 |',
    '| ' + labels.body.title + ' | `' + entries.body + '` | 必須 | 複数行可（改行は `%0A`） |',
    '| ' + labels.reference.title + ' | `' + entries.reference + '` | 任意 | URL・ファイルパス等 |',
    '| ' + labels.environment.title + ' | `' + entries.environment + '` | 任意 | 環境・バージョン |',
    '',
    '## URL生成ルール',
    '',
    '- **URL形式**:',
    '  ```text',
    '  ' + baseUrl + '?usp=pp_url&' + entries.target + '=...&' + entries.category + '=...&' + entries.summary + '=...&' + entries.body + '=...',
    '  ```',
    '- **シェル / コード実行ツールが使える環境（Claude Code / Codex 等）**:',
    '  - 必ず `python3` や `node` などで各値を完全URLエンコード（`urllib.parse.quote(v, safe="")` / `encodeURIComponent(v)`）し、URL全体の文字数を確認してから出力する。',
    '  - 値はヒアドキュメントや標準入力で渡し、スクリプトファイルを作成しない（スキルのディレクトリには何も書き込まない）。',
    '- **コード実行ができない環境（Gemini in Chrome 等）**:',
    '  - 記号と改行は必ずエンコードする（`%` → `%25`, `&` → `%26`, `#` → `%23`, `+` → `%2B`, `=` → `%3D`, `?` → `%3F`, 半角スペース → `%20`, `(` → `%28`, `)` → `%29`, 改行 → `%0A`）。',
    '  - 日本語を手計算でUTF-8パーセントエンコードすると文字化けしやすいため、上記記号・改行のみ確実にエンコードする。',
    '- **URL長の上限対策**:',
    '  - Googleフォームは約8,000文字を超えるURLを受け付けない。エンコード後のURL全体を **7,500文字以内** に収める（日本語1文字はエンコード後9文字になる）。',
    '  - 文字数を計測できない環境では、全項目の合計を日本語 **約600文字以内** に収める。',
    '  - 上限に収めるために数値・エラーメッセージ・手順などの具体的な情報を省いた場合は、URLには要約を入れ、省略前の全文を「フォーム貼り付け用の詳細テキスト」としてチャットにも出力する。',
    '- 空の任意項目はクエリパラメータから省略する。',
  ];

  if (config.extraInstructions) {
    jaLines.push('', '## 追加の指示', '', config.extraInstructions);
  }

  jaLines.push(
    '',
    '## 出力フォーマット',
    '',
    '整理した内容のサマリーを提示したうえで、以下の形式でリンクとコピー用のプレーンテキストURLを出力してください（Gemini in Chrome 等でコピーボタンを表示させるため、コードブロックは箇条書きにネストせず、必ずトップレベルで出力してください）。',
    '',
    '[入力済みフィードバックフォームを開く](<生成したURL>)',
    '',
    'リンクが開けない場合（Gemini in Chrome 等）は、下のURLをコピーしてブラウザのアドレスバーに貼り付けて開いてください:',
    '',
    '```text',
    '<生成したURL>',
    '```',
    '',
    '- フォームを開いたら内容を確認・必要に応じて修正のうえ送信してください。',
    '- 以前の下書きを使うか確認された場合は、下書きではなく今回の内容で続行してください。'
  );

  return jaLines.join('\n') + '\n';
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    DEFAULT_CATEGORIES_JA: DEFAULT_CATEGORIES_JA,
    DEFAULT_CATEGORIES_EN: DEFAULT_CATEGORIES_EN,
    getFieldLabels: getFieldLabels,
    normalizeLanguage: normalizeLanguage,
    parseBooleanSetting: parseBooleanSetting,
    parseCategories: parseCategories,
    normalizeConfig: normalizeConfig,
    parsePrefilledEntryId: parsePrefilledEntryId,
    yamlQuote: yamlQuote,
    truncateDescription: truncateDescription,
    buildSkillDescription: buildSkillDescription,
    buildSkillMarkdown: buildSkillMarkdown,
  };
}
