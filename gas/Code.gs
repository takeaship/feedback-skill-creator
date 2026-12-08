/**
 * Feedback Skill Creator — Google Apps Script entrypoints.
 *
 * Creates a Google Form, links its responses to this spreadsheet,
 * extracts prefilled URL entry IDs via FormResponse.toPrefilledUrl(),
 * and generates a self-contained SKILL.md for AI agents.
 */

var SETUP_SHEET_NAME = 'Setup';
var OUTPUT_SHEET_NAME = 'Output';

var SETUP_CELLS = {
  formTitle: 'B5',
  targetDescription: 'B6',
  skillName: 'B7',
  categories: 'B8',
  collectEmail: 'B9',
  language: 'B10',
  extraInstructions: 'B11',
};

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Feedback Skill')
    .addItem('1. フォームとスキルを生成', 'generateFeedbackSkill')
    .addItem('2. 生成済みスキルを表示・ダウンロード', 'showGeneratedSkillDialog')
    .addSeparator()
    .addItem('テンプレートを初期化（Setup / Output）', 'initializeTemplate')
    .addToUi();
}

/**
 * Initializes Setup and Output sheets with layout, default values, and data validation.
 * Run this once when creating a template spreadsheet from scratch.
 */
function initializeTemplate() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var setupSheet = ss.getSheetByName(SETUP_SHEET_NAME);
  if (!setupSheet) {
    setupSheet = ss.insertSheet(SETUP_SHEET_NAME, 0);
  }
  setupSheet.clear();

  // Banner
  setupSheet.getRange('A1:C1').merge();
  setupSheet
    .getRange('A1')
    .setValue('Feedback Skill Creator')
    .setFontSize(16)
    .setFontWeight('bold')
    .setFontColor('#ffffff')
    .setBackground('#1a73e8')
    .setVerticalAlignment('middle');
  setupSheet.setRowHeight(1, 38);

  setupSheet.getRange('A2:C2').merge();
  setupSheet
    .getRange('A2')
    .setValue('設定を入力し、上部メニュー「Feedback Skill」→「1. フォームとスキルを生成」を実行してください。')
    .setFontSize(10)
    .setFontColor('#3c4043')
    .setBackground('#e8f0fe')
    .setVerticalAlignment('middle');
  setupSheet.setRowHeight(2, 26);

  // Table header
  setupSheet
    .getRange('A4:C4')
    .setValues([['設定項目', '入力値', '説明・入力例']])
    .setFontWeight('bold')
    .setBackground('#f1f3f4')
    .setBorder(true, true, true, true, true, true, '#dadce0', SpreadsheetApp.BorderStyle.SOLID);

  var rows = [
    ['フォーム名（必須）', 'フィードバック収集', '作成するGoogleフォームのタイトル（例: 社内AIスキル フィードバック）'],
    ['収集対象の説明（必須）', '社内AIスキルおよびWebツール', '何に対するフィードバックか（生成されるスキルの説明文に使われます）'],
    ['スキル名（必須）', 'feedback-collector', '英小文字・数字・ハイフンのみ（例: my-app-feedback）'],
    ['種別の選択肢', '不具合, 改善要望, 質問・その他, 良かった点', 'カンマ区切りで指定。空欄の場合はデフォルトを使用'],
    ['メールアドレス収集', 'しない', '回答者のメールアドレスをフォームで収集するか'],
    ['生成言語', '日本語', 'フォーム項目と生成される SKILL.md の言語'],
    ['追加のカスタム指示（任意）', '', 'スキルに追記したい独自ルールがあれば記入（例: 社内用語の補足など）'],
  ];

  var dataRange = setupSheet.getRange(5, 1, rows.length, 3);
  dataRange
    .setValues(rows)
    .setVerticalAlignment('middle')
    .setWrap(true)
    .setBorder(true, true, true, true, true, true, '#dadce0', SpreadsheetApp.BorderStyle.SOLID);

  setupSheet.getRange('A5:A11').setFontWeight('bold').setBackground('#f8f9fa');
  setupSheet.getRange('B5:B11').setBackground('#ffffff');
  setupSheet.getRange('C5:C11').setFontColor('#5f6368');

  // Data validations
  var emailRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['しない', '収集する'], true)
    .setAllowInvalid(false)
    .build();
  setupSheet.getRange(SETUP_CELLS.collectEmail).setDataValidation(emailRule);

  var langRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['日本語', 'English'], true)
    .setAllowInvalid(false)
    .build();
  setupSheet.getRange(SETUP_CELLS.language).setDataValidation(langRule);

  // Usage guide
  setupSheet.getRange('A13:C13').merge();
  setupSheet
    .getRange('A13')
    .setValue('使い方（3ステップ）')
    .setFontWeight('bold')
    .setBackground('#f1f3f4');

  var guide = [
    ['Step 1', '上の「入力値」（B5〜B11）を用途に合わせて編集します。'],
    ['Step 2', '上部メニュー「Feedback Skill」→「1. フォームとスキルを生成」をクリックします（初回のみGoogleの権限許可が必要です）。'],
    ['Step 3', '表示されるダイアログから SKILL.md（または Chrome 用 .zip）をダウンロードし、利用するAIエージェントにインポートします。'],
    ['補足', 'フォームの回答はこのスプレッドシートに追加される「フォームの回答 1」シートに自動蓄積されます。'],
  ];
  for (var i = 0; i < guide.length; i++) {
    var rowNum = 14 + i;
    setupSheet.getRange(rowNum, 1).setValue(guide[i][0]).setFontWeight('bold').setBackground('#f8f9fa');
    setupSheet.getRange(rowNum, 2, 1, 2).merge().setValue(guide[i][1]).setWrap(true);
    setupSheet
      .getRange(rowNum, 1, 1, 3)
      .setBorder(true, true, true, true, true, true, '#dadce0', SpreadsheetApp.BorderStyle.SOLID);
  }

  setupSheet.setColumnWidth(1, 210);
  setupSheet.setColumnWidth(2, 320);
  setupSheet.setColumnWidth(3, 440);
  for (var r = 5; r <= 11; r++) {
    setupSheet.setRowHeight(r, 30);
  }
  setupSheet.setRowHeight(11, 52);

  // Output sheet
  var outputSheet = ss.getSheetByName(OUTPUT_SHEET_NAME);
  if (!outputSheet) {
    outputSheet = ss.insertSheet(OUTPUT_SHEET_NAME, 1);
  }
  outputSheet.clear();
  outputSheet.getRange('A1:C1').merge();
  outputSheet
    .getRange('A1')
    .setValue('生成結果 (Output)')
    .setFontSize(14)
    .setFontWeight('bold')
    .setFontColor('#ffffff')
    .setBackground('#188038')
    .setVerticalAlignment('middle');
  outputSheet.setRowHeight(1, 34);
  outputSheet.setColumnWidth(1, 210);
  outputSheet.setColumnWidth(2, 460);
  outputSheet.setColumnWidth(3, 280);

  // Remove default empty Sheet1 / シート1 if present and unused
  var defaultNames = ['Sheet1', 'シート1'];
  for (var d = 0; d < defaultNames.length; d++) {
    var defaultSheet = ss.getSheetByName(defaultNames[d]);
    if (defaultSheet && ss.getSheets().length > 2 && defaultSheet.getLastRow() === 0) {
      ss.deleteSheet(defaultSheet);
    }
  }

  ss.setActiveSheet(setupSheet);
}

function readSetupConfig_(setupSheet) {
  return normalizeConfig({
    formTitle: setupSheet.getRange(SETUP_CELLS.formTitle).getValue(),
    targetDescription: setupSheet.getRange(SETUP_CELLS.targetDescription).getValue(),
    skillName: setupSheet.getRange(SETUP_CELLS.skillName).getValue(),
    categories: setupSheet.getRange(SETUP_CELLS.categories).getValue(),
    collectEmail: setupSheet.getRange(SETUP_CELLS.collectEmail).getValue(),
    language: setupSheet.getRange(SETUP_CELLS.language).getValue(),
    extraInstructions: setupSheet.getRange(SETUP_CELLS.extraInstructions).getValue(),
  });
}

function extractEntryMeta_(form, itemResponse) {
  var prefilledUrl = form.createResponse().withItemResponse(itemResponse).toPrefilledUrl();
  return parsePrefilledEntryId(prefilledUrl);
}

/**
 * Main workflow: creates the Google Form, links responses to this spreadsheet,
 * extracts entry IDs, builds SKILL.md, writes Output sheet, and opens the download dialog.
 */
function generateFeedbackSkill() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var ui = SpreadsheetApp.getUi();

  var setupSheet = ss.getSheetByName(SETUP_SHEET_NAME);
  if (!setupSheet) {
    ui.alert('Setup シートが見つかりません。先に「テンプレートを初期化」を実行してください。');
    return;
  }

  var outputSheet = ss.getSheetByName(OUTPUT_SHEET_NAME) || ss.insertSheet(OUTPUT_SHEET_NAME);
  var existingFormUrl = String(outputSheet.getRange('B7').getValue() || '').trim();
  if (existingFormUrl) {
    var confirm = ui.alert(
      '再生成の確認',
      'すでに生成済みのフォームがあります。\n新しいGoogleフォームを作成し、Outputシートを上書きしますか？',
      ui.ButtonSet.YES_NO
    );
    if (confirm !== ui.Button.YES) {
      return;
    }
  }

  var config;
  try {
    config = readSetupConfig_(setupSheet);
  } catch (err) {
    ui.alert('設定エラー', err.message, ui.ButtonSet.OK);
    return;
  }

  var labels = getFieldLabels(config.language);

  // 1. Create Google Form
  var form = FormApp.create(config.formTitle);
  var formDesc =
    config.language === 'en'
      ? 'Feedback form for ' + config.targetDescription + '. Please review the pre-filled content and submit.'
      : config.targetDescription + 'に関するフィードバックフォームです。事前入力された内容を確認・必要に応じて修正のうえ送信してください。';
  form.setDescription(formDesc);
  if (config.collectEmail) {
    form.setCollectEmail(true);
  }

  // 2. Add standard items
  var targetItem = form
    .addTextItem()
    .setTitle(labels.target.title)
    .setHelpText(labels.target.help)
    .setRequired(true);

  var categoryItem = form
    .addMultipleChoiceItem()
    .setTitle(labels.category.title)
    .setHelpText(labels.category.help)
    .setChoiceValues(config.categories)
    .setRequired(true);

  var summaryItem = form
    .addTextItem()
    .setTitle(labels.summary.title)
    .setHelpText(labels.summary.help)
    .setRequired(true);

  var bodyItem = form
    .addParagraphTextItem()
    .setTitle(labels.body.title)
    .setHelpText(labels.body.help)
    .setRequired(true);

  var referenceItem = form
    .addTextItem()
    .setTitle(labels.reference.title)
    .setHelpText(labels.reference.help)
    .setRequired(false);

  var environmentItem = form
    .addTextItem()
    .setTitle(labels.environment.title)
    .setHelpText(labels.environment.help)
    .setRequired(false);

  // 3. Extract prefilled entry IDs reliably via toPrefilledUrl()
  var targetMeta = extractEntryMeta_(form, targetItem.createResponse('__TARGET__'));
  var categoryMeta = extractEntryMeta_(form, categoryItem.createResponse(config.categories[0]));
  var summaryMeta = extractEntryMeta_(form, summaryItem.createResponse('__SUMMARY__'));
  var bodyMeta = extractEntryMeta_(form, bodyItem.createResponse('__BODY__'));
  var referenceMeta = extractEntryMeta_(form, referenceItem.createResponse('__REFERENCE__'));
  var environmentMeta = extractEntryMeta_(form, environmentItem.createResponse('__ENVIRONMENT__'));

  // 4. Link form responses to this spreadsheet
  form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());

  var formMeta = {
    publishedUrl: form.getPublishedUrl(),
    editUrl: form.getEditUrl(),
    prefilledBaseUrl: targetMeta.baseUrl,
    entries: {
      target: targetMeta.entryKey,
      category: categoryMeta.entryKey,
      summary: summaryMeta.entryKey,
      body: bodyMeta.entryKey,
      reference: referenceMeta.entryKey,
      environment: environmentMeta.entryKey,
    },
  };

  // 5. Generate SKILL.md
  var skillMarkdown = buildSkillMarkdown(config, formMeta);

  // 6. Write Output sheet
  writeOutputSheet_(outputSheet, config, formMeta, skillMarkdown);
  ss.setActiveSheet(outputSheet);

  // 7. Show copy / download dialog
  openSkillDialog_({
    formTitle: config.formTitle,
    skillName: config.skillName,
    publishedUrl: formMeta.publishedUrl,
    editUrl: formMeta.editUrl,
    skillMarkdown: skillMarkdown,
  });
}

function writeOutputSheet_(outputSheet, config, formMeta, skillMarkdown) {
  var labels = getFieldLabels(config.language);
  var now = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');

  outputSheet.clear();

  outputSheet.getRange('A1:C1').merge();
  outputSheet
    .getRange('A1')
    .setValue('生成結果 (Output)')
    .setFontSize(14)
    .setFontWeight('bold')
    .setFontColor('#ffffff')
    .setBackground('#188038')
    .setVerticalAlignment('middle');
  outputSheet.setRowHeight(1, 34);

  var metaRows = [
    ['生成日時', now],
    ['フォーム名', config.formTitle],
    ['スキル名', config.skillName],
    ['フォーム回答URL', formMeta.publishedUrl],
    ['フォーム編集URL', formMeta.editUrl],
    ['事前入力ベースURL', formMeta.prefilledBaseUrl],
  ];
  outputSheet
    .getRange(3, 1, metaRows.length, 2)
    .setValues(metaRows)
    .setVerticalAlignment('middle')
    .setBorder(true, true, true, true, true, true, '#dadce0', SpreadsheetApp.BorderStyle.SOLID);
  outputSheet.getRange('A3:A8').setFontWeight('bold').setBackground('#f8f9fa');

  outputSheet.getRange('A10').setValue('Entry ID 一覧').setFontWeight('bold');
  var entryRows = [
    ['項目名', 'パラメータ名', '必須'],
    [labels.target.title, formMeta.entries.target, '必須'],
    [labels.category.title, formMeta.entries.category, '必須'],
    [labels.summary.title, formMeta.entries.summary, '必須'],
    [labels.body.title, formMeta.entries.body, '必須'],
    [labels.reference.title, formMeta.entries.reference, '任意'],
    [labels.environment.title, formMeta.entries.environment, '任意'],
  ];
  outputSheet
    .getRange(11, 1, entryRows.length, 3)
    .setValues(entryRows)
    .setBorder(true, true, true, true, true, true, '#dadce0', SpreadsheetApp.BorderStyle.SOLID);
  outputSheet.getRange('A11:C11').setFontWeight('bold').setBackground('#f1f3f4');

  outputSheet.getRange('A19').setValue('生成された SKILL.md（全文）').setFontWeight('bold');
  outputSheet.getRange('A20:C20').merge();
  outputSheet
    .getRange('A20')
    .setValue(skillMarkdown)
    .setFontFamily('Roboto Mono')
    .setFontSize(9)
    .setWrap(true)
    .setVerticalAlignment('top')
    .setBorder(true, true, true, true, true, true, '#dadce0', SpreadsheetApp.BorderStyle.SOLID);

  outputSheet.setColumnWidth(1, 210);
  outputSheet.setColumnWidth(2, 460);
  outputSheet.setColumnWidth(3, 280);
  outputSheet.setRowHeight(20, 320);
}

/**
 * Re-opens the modal dialog using the last generated result stored in Output sheet.
 */
function showGeneratedSkillDialog() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var ui = SpreadsheetApp.getUi();
  var outputSheet = ss.getSheetByName(OUTPUT_SHEET_NAME);
  if (!outputSheet) {
    ui.alert('まだ生成結果がありません。先に「1. フォームとスキルを生成」を実行してください。');
    return;
  }

  var skillMarkdown = String(outputSheet.getRange('A20').getValue() || '');
  if (!skillMarkdown.trim()) {
    ui.alert('まだ生成結果がありません。先に「1. フォームとスキルを生成」を実行してください。');
    return;
  }

  openSkillDialog_({
    formTitle: String(outputSheet.getRange('B4').getValue() || 'Feedback'),
    skillName: String(outputSheet.getRange('B5').getValue() || 'feedback-collector'),
    publishedUrl: String(outputSheet.getRange('B6').getValue() || ''),
    editUrl: String(outputSheet.getRange('B7').getValue() || ''),
    skillMarkdown: skillMarkdown,
  });
}

function openSkillDialog_(payload) {
  var template = HtmlService.createTemplateFromFile('Dialog');
  template.payloadJson = JSON.stringify(payload).replace(/<\//g, '<\\/');
  var html = template.evaluate().setWidth(720).setHeight(620);
  SpreadsheetApp.getUi().showModalDialog(html, 'Feedback Skill 生成完了');
}
