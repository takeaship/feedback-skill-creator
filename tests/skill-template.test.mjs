import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function loadGasSkillTemplate() {
  const code = fs.readFileSync(path.join(repoRoot, 'gas/SkillTemplate.gs'), 'utf8');
  const mod = { exports: {} };
  const context = vm.createContext({ module: mod, exports: mod.exports });
  vm.runInContext(code, context, { filename: 'SkillTemplate.gs' });
  return mod.exports;
}

const tpl = loadGasSkillTemplate();

test('normalizeConfig trims values, deduplicates categories, and parses flags', () => {
  const cfg = tpl.normalizeConfig({
    formTitle: '  社内AIスキル フィードバック  ',
    targetDescription: '  社内スキル全般  ',
    skillName: '  Skill-Feedback  ',
    categories: '不具合, 改善要望、不具合\n良かった点 ',
    collectEmail: '収集する',
    language: '日本語',
    extraInstructions: '  社外秘は含めない  ',
  });

  assert.equal(cfg.formTitle, '社内AIスキル フィードバック');
  assert.equal(cfg.targetDescription, '社内スキル全般');
  assert.equal(cfg.skillName, 'skill-feedback');
  assert.deepEqual(Array.from(cfg.categories), ['不具合', '改善要望', '良かった点']);
  assert.equal(cfg.collectEmail, true);
  assert.equal(cfg.language, 'ja');
  assert.equal(cfg.extraInstructions, '社外秘は含めない');
});

test('normalizeConfig falls back to default categories when empty', () => {
  const jaCfg = tpl.normalizeConfig({
    formTitle: 'FB',
    targetDescription: 'ツール',
    skillName: 'fb-ja',
    categories: '',
    language: 'ja',
  });
  assert.deepEqual(Array.from(jaCfg.categories), Array.from(tpl.DEFAULT_CATEGORIES_JA));

  const enCfg = tpl.normalizeConfig({
    formTitle: 'FB',
    targetDescription: 'Web App',
    skillName: 'fb-en',
    categories: '   ',
    language: 'English',
  });
  assert.deepEqual(Array.from(enCfg.categories), Array.from(tpl.DEFAULT_CATEGORIES_EN));
  assert.equal(enCfg.language, 'en');
});

test('normalizeConfig rejects missing fields and invalid skillName', () => {
  assert.throws(
    () =>
      tpl.normalizeConfig({
        formTitle: '',
        targetDescription: '',
        skillName: 'Invalid Name!',
      }),
    /フォーム名は必須|スキル名は英小文字/
  );
});

test('parsePrefilledEntryId extracts baseUrl and entry key', () => {
  const sample =
    'https://docs.google.com/forms/d/e/1FAIpQLSeExampleId123/viewform?usp=pp_url&entry.123456789=__TARGET__';
  const parsed = tpl.parsePrefilledEntryId(sample);
  assert.equal(parsed.baseUrl, 'https://docs.google.com/forms/d/e/1FAIpQLSeExampleId123/viewform');
  assert.equal(parsed.entryKey, 'entry.123456789');

  assert.throws(() => tpl.parsePrefilledEntryId('https://docs.google.com/forms/d/e/123/viewform'));
  assert.throws(() =>
    tpl.parsePrefilledEntryId('https://docs.google.com/forms/d/e/123/viewform?usp=pp_url')
  );
});

test('buildSkillMarkdown produces valid Japanese SKILL.md with YAML frontmatter and all entries', () => {
  const cfg = tpl.normalizeConfig({
    formTitle: '社内スキル "改善" フォーム',
    targetDescription: '社内で共有するAIスキル\nおよびワークフロー',
    skillName: 'internal-skill-feedback',
    categories: '不具合, 改善要望',
    collectEmail: 'しない',
    language: '日本語',
    extraInstructions: '再現手順があれば簡潔に添えてください。',
  });

  const formMeta = {
    prefilledBaseUrl: 'https://docs.google.com/forms/d/e/1FAIpQLSeTest/viewform',
    entries: {
      target: 'entry.101',
      category: 'entry.102',
      summary: 'entry.103',
      body: 'entry.104',
      reference: 'entry.105',
      environment: 'entry.106',
    },
  };

  const md = tpl.buildSkillMarkdown(cfg, formMeta);

  // Verify YAML frontmatter boundaries
  assert.match(md, /^---\nname: internal-skill-feedback\ndescription: ".*"\n---\n/);
  const descMatch = md.match(/^---\nname: .+\ndescription: "(.*)"\n---/m);
  assert.ok(descMatch, 'description line must be single-line quoted YAML');
  assert.ok(descMatch[1].length <= 1024, 'description must be <= 1024 chars for Gemini in Chrome');

  // Verify all entry IDs and categories are embedded
  for (const key of Object.values(formMeta.entries)) {
    assert.ok(md.includes(key), `Missing ${key}`);
  }
  assert.ok(md.includes('`不具合`, `改善要望`'));
  assert.ok(md.includes('## 追加の指示'));
  assert.ok(md.includes('再現手順があれば簡潔に添えてください。'));
  assert.ok(md.includes('\n```text\n<生成したURL>\n```\n'), 'must include top-level copyable plain-text URL block');
});

test('buildSkillMarkdown produces valid English SKILL.md', () => {
  const cfg = tpl.normalizeConfig({
    formTitle: 'Web App Feedback',
    targetDescription: 'the internal dashboard web app',
    skillName: 'webapp-feedback',
    categories: 'Bug, Feature Request',
    collectEmail: true,
    language: 'English',
  });

  const formMeta = {
    prefilledBaseUrl: 'https://docs.google.com/forms/d/e/1FAIpQLSeEnTest/viewform',
    entries: {
      target: 'entry.201',
      category: 'entry.202',
      summary: 'entry.203',
      body: 'entry.204',
      reference: 'entry.205',
      environment: 'entry.206',
    },
  };

  const md = tpl.buildSkillMarkdown(cfg, formMeta);
  assert.match(md, /^---\nname: webapp-feedback\ndescription: ".*"\n---\n/);
  assert.ok(md.includes('Conversational Feedback Collector'));
  assert.ok(md.includes('`Bug`, `Feature Request`'));
  assert.ok(!md.includes('## Additional Guidelines'));
  assert.ok(md.includes('\n```text\n<GENERATED_URL>\n```\n'), 'must include top-level copyable plain-text URL block');
});

test('Dialog.html buildSingleFileZip produces a valid ZIP readable by Python zipfile', () => {
  const html = fs.readFileSync(path.join(repoRoot, 'gas/Dialog.html'), 'utf8');
  const fnMatch = html.match(
    /function crc32\(bytes\)[\s\S]*?function buildSingleFileZip\(fileName, content\)[\s\S]*?return out;\n      \}/
  );
  assert.ok(fnMatch, 'Could not locate ZIP builder functions in Dialog.html');

  const context = vm.createContext({ TextEncoder, Uint8Array, DataView });
  vm.runInContext(fnMatch[0], context);

  const sampleContent = '---\nname: test-skill\ndescription: "日本語テスト 🚀"\n---\n\n本文\n2行目\n';
  const zipBytes = context.buildSingleFileZip('SKILL.md', sampleContent);

  const tmpZip = path.join(os.tmpdir(), `feedback-skill-test-${Date.now()}.zip`);
  fs.writeFileSync(tmpZip, Buffer.from(zipBytes));
  try {
    const extracted = execFileSync(
      'python3',
      [
        '-c',
        `import sys, zipfile
with zipfile.ZipFile(sys.argv[1], 'r') as zf:
    assert zf.testzip() is None, 'CRC check failed'
    assert zf.namelist() == ['SKILL.md'], f'Unexpected entries: {zf.namelist()}'
    sys.stdout.write(zf.read('SKILL.md').decode('utf-8'))`,
        tmpZip,
      ],
      { encoding: 'utf8' }
    );
    assert.equal(extracted, sampleContent);
  } finally {
    fs.unlinkSync(tmpZip);
  }
});
