import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateAgendaDraft } from './agendaService';
import { csvText, downloadOwnerCsv } from './ownerCsv';
import { getOperationalToday } from './dateService';

test('validateAgendaDraft enforces backend max lengths for title, description and notes', () => {
  const valid = {
    title: 'Reunião com fornecedor',
    date: '2026-12-01',
    startTime: '14:00',
    endTime: '15:00',
    category: 'Fornecedores' as const,
    description: 'a'.repeat(2000),
    notes: 'b'.repeat(2000),
  };
  assert.equal(validateAgendaDraft(valid).isValid, true);
  assert.equal(validateAgendaDraft({ ...valid, title: '  ' + 'x'.repeat(200) + '  ' }).isValid, true);

  const tooLong = validateAgendaDraft({
    ...valid,
    title: 'x'.repeat(201),
    description: 'a'.repeat(2001),
    notes: 'b'.repeat(2001),
  });
  assert.equal(tooLong.isValid, false);
  assert.ok(tooLong.errors.title);
  assert.ok(tooLong.errors.description);
  assert.ok(tooLong.errors.notes);
});

test('agenda operational dates cross midnight in America/Sao_Paulo rather than UTC', () => {
  assert.deepEqual(getOperationalToday(new Date('2026-12-01T02:59:59Z')), { year: 2026, month: 11, day: 30 });
  assert.deepEqual(getOperationalToday(new Date('2026-12-01T03:00:00Z')), { year: 2026, month: 12, day: 1 });
});

test('csvText neutralizes spreadsheet formula prefixes and escapes quotes', () => {
  assert.equal(csvText('=SUM(A1:A2)'), '"\'=SUM(A1:A2)"');
  assert.equal(csvText('Burgers "Casa"'), '"Burgers ""Casa"""');
});

test('CSV preserves accents, separators and line breaks while neutralizing formula prefixes', () => {
  for (const value of ['=1+1', '+cmd', '-1', '@SUM(A1)', '  =SUM(A1)', '\tformula', '\rformula', '\nformula']) {
    assert.equal(csvText(value), '"\'' + value.replaceAll('"', '""') + '"');
  }
  assert.equal(csvText('São Paulo; café, "Casa"\r\nlinha 2'), '"São Paulo; café, ""Casa""\r\nlinha 2"');
});

test('downloaded CSV contains the Windows Excel UTF-8 BOM and unchanged commercial content', async () => {
  const original = { document: globalThis.document, window: globalThis.window, create: URL.createObjectURL, revoke: URL.revokeObjectURL };
  let blob!: Blob;
  let clicked = false;
  let revoked = '';
  const link = { href: '', download: '', click: () => { clicked = true; }, remove: () => {} };
  const content = 'Nome;Observação\r\n' + csvText('João') + ';' + csvText('=1+1') + '\r\n';
  try {
    globalThis.document = { createElement: () => link, body: { appendChild: () => {} } } as unknown as Document;
    globalThis.window = { setTimeout: (callback: () => void) => { callback(); return 1; } } as unknown as Window & typeof globalThis;
    URL.createObjectURL = value => { blob = value as Blob; return 'blob:synthetic'; };
    URL.revokeObjectURL = value => { revoked = value; };
    downloadOwnerCsv('relatório.csv', content);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    assert.deepEqual([...bytes.slice(0, 3)], [239, 187, 191]);
    assert.equal(new TextDecoder().decode(bytes), content);
    assert.equal(link.download, 'relatório.csv'); assert.ok(clicked); assert.equal(revoked, 'blob:synthetic');
  } finally {
    globalThis.document = original.document; globalThis.window = original.window;
    URL.createObjectURL = original.create; URL.revokeObjectURL = original.revoke;
  }
});
