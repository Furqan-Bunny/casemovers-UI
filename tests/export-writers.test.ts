// Run with: npm run test:export   (Node 22+, no extra dependencies)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { buildCsv, csvEscape, neutralizeFormula } from '../lib/export/csv.ts';
import { columnValueToText, itemRowValues, cleanCellText } from '../lib/export/cell-text.ts';
import { buildExportFilename, slugForFilename } from '../lib/export/filename.ts';
import { buildXlsx, columnLetters, sanitizeSheetName, xmlEscape } from '../lib/export/xlsx.ts';
import { buildPdf, toWinAnsi } from '../lib/export/pdf.ts';
import { PDFDocument } from 'pdf-lib';

// ---- CSV ---------------------------------------------------------------------

test('csv neutralizes formula-looking cells but leaves negative numbers alone (F-23)', () => {
  assert.equal(neutralizeFormula('=SUM(A1)'), "'=SUM(A1)");
  assert.equal(neutralizeFormula('+1+1'), "'+1+1");
  assert.equal(neutralizeFormula('@cmd'), "'@cmd");
  assert.equal(neutralizeFormula('-5+5'), "'-5+5");
  assert.equal(neutralizeFormula('-5'), '-5');
  assert.equal(neutralizeFormula('-1,234.50'), '-1,234.50');
  assert.equal(neutralizeFormula('\tx'), "'\tx");
  assert.equal(neutralizeFormula('plain'), 'plain');
  assert.equal(neutralizeFormula(''), '');
});

test('csv quoting follows RFC 4180 and the file has a BOM and CRLF line ends', () => {
  assert.equal(csvEscape('a,b'), '"a,b"');
  assert.equal(csvEscape('say "hi"'), '"say ""hi"""');
  assert.equal(csvEscape('line1\nline2'), '"line1\nline2"');
  assert.equal(csvEscape(null), '');
  const csv = buildCsv(['Name', 'Note, with comma'], [['Jane', '=1+1'], ['Bob', 'ok']]);
  assert.equal(csv, '﻿Name,"Note, with comma"\r\nJane,\'=1+1\r\nBob,ok\r\n');
});

test('csv header names are formula-neutralized too (column titles are editable on Monday)', () => {
  const csv = buildCsv(['=HYPERLINK("http://x","y")', 'Status'], [['a', 'b']]);
  assert.equal(csv.split('\r\n')[0], '﻿"\'=HYPERLINK(""http://x"",""y"")",Status');
});

// ---- Cell text ----------------------------------------------------------------

test('cell text mirrors what the board table shows', () => {
  assert.equal(columnValueToText({ id: 'c', type: 'checkbox', text: 'v', value: '{"checked":"true"}' }, 'checkbox'), 'Yes');
  assert.equal(columnValueToText({ id: 'c', type: 'checkbox', text: '', value: null }, 'checkbox'), 'No');
  assert.equal(columnValueToText({ id: 'r', type: 'board_relation', text: '', linked_items: [{ name: 'A' }, { name: 'B' }] }, 'board_relation'), 'A, B');
  assert.equal(columnValueToText({ id: 'f', type: 'file', value: '{"files":[{"assetId":"1","name":"bill.pdf"},{"assetId":"2","name":"x.png"}]}' }, 'file'), 'bill.pdf; x.png');
  assert.equal(columnValueToText({ id: 'f', type: 'file', value: '{"files":[{"assetId":"__gated__","name":"Pending approval","gatedPlaceholder":true}]}' }, 'file'), '');
  assert.equal(columnValueToText({ id: 'f', type: 'file', value: '{"files":[{"assetId":"1","name":"bill.pdf"}]}', _gated: true }, 'file'), '');
  assert.equal(columnValueToText({ id: 'm', type: 'mirror', display_value: 'Nashville MRI', text: '' }, 'mirror'), 'Nashville MRI');
  assert.equal(columnValueToText({ id: 'm', type: 'mirror', display_value: 'https://files.monday.com/protected_static/abc.pdf' }, 'mirror'), '');
  assert.equal(columnValueToText({ id: 'm', type: 'mirror', display_value: 'https://files.monday.com/protected_static/abc.pdf' }, 'mirror', { id: '1', _mirrorFiles: { m: [{ name: 'note.pdf' }] } }), 'note.pdf');
  assert.equal(columnValueToText({ id: 's', type: 'status', text: 'Active', value: '{"index":1}' }, 'status'), 'Active');
  assert.equal(columnValueToText({ id: 't', type: 'text', text: null, value: '"from value"' }, 'text'), 'from value');
  assert.equal(columnValueToText({ id: 't', type: 'text', text: 'null', value: 'null' }, 'text'), '');
  assert.equal(columnValueToText(undefined, 'text'), '');
  assert.equal(cleanCellText('a\u0000b\r\nc  '), 'ab\nc');
});

test('itemRowValues applies name, sums and the injected formatter', () => {
  const item = {
    id: '1',
    name: 'Jane Doe',
    column_values: [
      { id: 'amt', type: 'numbers', text: '100, 250.5' },
      { id: 'dob', type: 'date', text: '2020-01-05' },
      { id: 'empty', type: 'text', text: '' },
    ],
  };
  const cols = [{ id: 'name', title: 'Name' }, { id: 'amt', title: 'Amount', type: 'numbers' }, { id: 'dob', title: 'DOB', type: 'date' }, { id: 'empty', title: 'E' }, { id: 'missing', title: 'M' }];
  const row = itemRowValues(item, cols, {
    sumColumns: ['amt'],
    columnFormats: { dob: { type: 'date', dateStyle: 'MM/DD/YYYY' } },
    formatValue: (raw, cfg) => (cfg?.type === 'date' ? `fmt(${raw})` : raw),
  });
  assert.deepEqual(row, ['Jane Doe', '350.50', 'fmt(2020-01-05)', '', '']);
});

// ---- Filename -----------------------------------------------------------------

test('file names are safe ASCII with a timestamp', () => {
  assert.equal(slugForFilename('Case Management / OT: "Bills"'), 'Case-Management-OT-Bills');
  assert.equal(slugForFilename('   '), 'export');
  assert.equal(buildExportFilename('Appointments', 'xlsx', new Date(2026, 10, 12, 9, 5)), 'Appointments_2026-11-12_0905.xlsx');
  assert.equal(buildExportFilename('../../etc/passwd', 'csv', new Date(2026, 0, 1, 0, 0)), 'etc-passwd_2026-01-01_0000.csv');
});

// ---- XLSX ---------------------------------------------------------------------

test('xlsx helpers', () => {
  assert.equal(columnLetters(0), 'A');
  assert.equal(columnLetters(25), 'Z');
  assert.equal(columnLetters(26), 'AA');
  assert.equal(columnLetters(701), 'ZZ');
  assert.equal(sanitizeSheetName('Case: Management/OT [2026]'), 'Case Management OT 2026');
  assert.equal(sanitizeSheetName('x'.repeat(40)).length, 31);
  assert.equal(xmlEscape('<a&b>"\u0001'), '&lt;a&amp;b&gt;&quot;');
});

test('xlsx is a valid package with a frozen bold header, text as inline strings and numbers as numbers', async () => {
  const bytes = await buildXlsx({
    sheetName: 'Patients',
    columns: [{ title: 'Name' }, { title: 'Amount', kind: 'number' }, { title: 'Note' }],
    rows: [['Jane <Doe>', '1,234.50', '=HYPERLINK("x")'], ['Bob', 'n/a', '']],
  });
  const zip = await JSZip.loadAsync(bytes);
  const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir).sort();
  assert.deepEqual(names, ['[Content_Types].xml', '_rels/.rels', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml']);
  const sheet = await zip.file('xl/worksheets/sheet1.xml')!.async('string');
  assert.match(sheet, /<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"\/>/);
  assert.match(sheet, /<c r="A1" t="inlineStr" s="1"><is><t xml:space="preserve">Name<\/t><\/is><\/c>/);
  assert.match(sheet, /<c r="A2" t="inlineStr"><is><t xml:space="preserve">Jane &lt;Doe&gt;<\/t><\/is><\/c>/);
  assert.match(sheet, /<c r="B2"><v>1234.5<\/v><\/c>/);                       // numeric column, clean number
  assert.match(sheet, /<c r="B3" t="inlineStr"><is><t xml:space="preserve">n\/a<\/t><\/is><\/c>/); // numeric column, not a number
  assert.match(sheet, /<c r="C2" t="inlineStr"><is><t xml:space="preserve">=HYPERLINK\(&quot;x&quot;\)<\/t><\/is><\/c>/); // never a formula
  assert.match(sheet, /<c r="C3"\/>/);
  assert.match(sheet, /<autoFilter ref="A1:C3"\/>/);
  const wb = await zip.file('xl/workbook.xml')!.async('string');
  assert.match(wb, /<sheet name="Patients" sheetId="1" r:id="rId1"\/>/);
});

// ---- PDF ----------------------------------------------------------------------

test('WinAnsi sanitizer keeps Latin-1 and common punctuation, replaces the rest', () => {
  assert.equal(toWinAnsi('José – “quoted” … €'), 'José – “quoted” … €');
  assert.equal(toWinAnsi('日本語 x'), '??? x');
  assert.equal(toWinAnsi('a\tb\u0007c'), 'a bc');
});

test('pdf builds a multi-page document with the header repeated', async () => {
  const rows = Array.from({ length: 120 }, (_, i) => [`Patient ${i}`, `Status ${i % 3}`, 'A fairly long note that should wrap onto more than one line inside the cell to test wrapping.']);
  const bytes = await buildPdf({ title: 'Case Management', subtitle: '120 rows, 3 fields', headers: ['Name', 'Status', 'Note'], rows, exportedBy: 'user@example.com', exportedAt: new Date(2026, 10, 12, 15, 4) });
  const head = Buffer.from(bytes.slice(0, 5)).toString('latin1');
  assert.equal(head, '%PDF-');
  const loaded = await PDFDocument.load(bytes);
  assert.ok(loaded.getPageCount() >= 2, `expected at least 2 pages, got ${loaded.getPageCount()}`);
  assert.equal(loaded.getTitle(), 'Case Management');
});

test('pdf handles an empty table', async () => {
  const bytes = await buildPdf({ title: 'Empty', headers: ['A', 'B'], rows: [] });
  assert.equal(Buffer.from(bytes.slice(0, 5)).toString('latin1'), '%PDF-');
});
