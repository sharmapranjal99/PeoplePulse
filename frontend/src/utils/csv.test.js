// Focused tests for Batch A (M-1 / M-3): CSV escaping and formula protection.
// All data below is synthetic. Test "formulas" are harmless (=1+2 style) and are
// only parsed as text – nothing is ever executed.
// Run with: npm test   (uses Node's built-in test runner, no extra dependencies)
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS } from '../data/mockData.js';
import {
  CSV_BOM,
  CSV_LINE_BREAK,
  EMPLOYEE_CSV_HEADERS,
  neutralizeFormula,
  toCsvCell,
  toCsvRow,
  buildEmployeeCsv,
} from './csv.js';

// Minimal RFC 4180 parser (test-only) used to prove values round-trip exactly.
function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\r' && text[i + 1] === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i += 1; }
    else cell += ch;
  }
  row.push(cell);
  rows.push(row);
  return rows;
}

const employee = (overrides = {}) => ({
  id: 'EMP-TEST0001',
  name: 'Test Person',
  email: 'test.person@example.test',
  role: 'Engineer',
  department: 'Engineering',
  performanceScore: 82,
  experience: '3 yrs',
  status: 'Active',
  location: 'Remote',
  evaluations: [{ id: 'e1' }, { id: 'e2' }],
  ...overrides,
});

describe('toCsvCell – RFC 4180 escaping', () => {
  test('every cell is quoted', () => {
    assert.equal(toCsvCell('plain'), '"plain"');
    assert.equal(toCsvCell(82), '"82"');
  });

  test('double quotes are doubled', () => {
    assert.equal(toCsvCell('Say "hi"'), '"Say ""hi"""');
  });

  test('commas, line breaks, #, %, & and Unicode are kept verbatim inside quotes', () => {
    for (const value of ['a,b', 'line1\nline2', 'crlf\r\nend', 'Team #1', '100% & more', 'Zoë Ångström', '日本語', '👩‍💻 dev', 'back\\slash']) {
      assert.equal(toCsvCell(value), `"${value}"`, value);
    }
  });

  test('null and undefined become empty cells', () => {
    assert.equal(toCsvCell(null), '""');
    assert.equal(toCsvCell(undefined), '""');
  });

  test('numbers and booleans are never formula-prefixed (negative numbers stay numeric)', () => {
    assert.equal(toCsvCell(-5), '"-5"');
    assert.equal(toCsvCell(0), '"0"');
    assert.equal(toCsvCell(true), '"true"');
  });
});

describe('neutralizeFormula – formula / CSV injection protection', () => {
  const dangerous = [
    '=1+2',
    '+1+2',
    '-1+2',
    '@SUM(1,2)',
    '=HYPERLINK("http://example.test","x")',
    ' =1+2', // leading space
    '   +1', // several spaces
    '\u00A0=1+2', // non-breaking space
    '\uFEFF=1+2', // BOM
    '\t=1+2', // leading tab
    '\r=1+2', // leading carriage return
    '\n=1+2', // leading line feed
    '\tplain', // tab alone
    '\rplain',
    '\nplain',
    '＝1+2', // full-width =
    '＋1', // full-width +
    '－1', // full-width -
    '＠x', // full-width @
  ];
  for (const value of dangerous) {
    test(`prefixes ${JSON.stringify(value)}`, () => {
      assert.equal(neutralizeFormula(value), `'${value}`);
    });
  }

  const safe = ['Alice', 'a=b', 'Team-Lead', 'x+y', 'user@example.test', '#1', '100%', "'quoted", '', '日本語'];
  for (const value of safe) {
    test(`leaves ${JSON.stringify(value)} unchanged`, () => {
      assert.equal(neutralizeFormula(value), value);
    });
  }

  test('a protected cell is still correctly quoted', () => {
    assert.equal(toCsvCell('=1+"2"'), `"'=1+""2"""`);
  });
});

describe('buildEmployeeCsv', () => {
  test('header row lists the same 11 columns in the same order', () => {
    const [header] = parseCsv(buildEmployeeCsv([], DEFAULT_SETTINGS));
    assert.deepEqual(header, [...EMPLOYEE_CSV_HEADERS]);
    assert.equal(header.length, 11);
  });

  test('records are separated by CRLF and the builder adds no BOM (the download does)', () => {
    const csv = buildEmployeeCsv([employee(), employee({ id: 'EMP-TEST0002' })], DEFAULT_SETTINGS);
    assert.equal(csv.split(CSV_LINE_BREAK).length, 3);
    assert.equal(csv.startsWith(CSV_BOM), false);
    assert.equal(CSV_BOM, '\uFEFF');
  });

  test('every record is preserved, including tricky values; values round-trip', () => {
    const tricky = [
      employee({ id: 'EMP-A', name: 'Comma, Person', role: 'Team #1 Lead' }),
      employee({ id: 'EMP-B', name: 'Quote "Q" Person', location: '50% remote & hybrid' }),
      employee({ id: 'EMP-C', name: 'Multi\nLine\r\nName', department: 'Customer Success' }),
      employee({ id: 'EMP-D', name: 'Zoë 日本語 👩‍💻', email: 'zoe@example.test' }),
      employee({ id: 'EMP-E', name: 'Formula', role: '=1+2', location: ' @SUM(1,2)' }),
    ];
    const rows = parseCsv(buildEmployeeCsv(tricky, DEFAULT_SETTINGS));
    assert.equal(rows.length, 1 + tricky.length, 'no record lost or split');
    assert.ok(rows.every((r) => r.length === 11), 'every record has 11 fields');
    assert.equal(rows[1][1], 'Comma, Person');
    assert.equal(rows[1][3], 'Team #1 Lead');
    assert.equal(rows[2][1], 'Quote "Q" Person');
    assert.equal(rows[2][9], '50% remote & hybrid');
    assert.equal(rows[3][1], 'Multi\nLine\r\nName');
    assert.equal(rows[4][1], 'Zoë 日本語 👩‍💻');
    assert.equal(rows[5][3], "'=1+2");
    assert.equal(rows[5][9], "' @SUM(1,2)");
  });

  test('columns: score, rating tier from H4 rules, defaults and evaluation count', () => {
    const rows = parseCsv(
      buildEmployeeCsv(
        [
          employee({ performanceScore: 95 }),
          employee({ id: 'EMP-X', performanceScore: 60, experience: undefined, location: undefined, evaluations: undefined, role: undefined }),
        ],
        DEFAULT_SETTINGS
      )
    );
    assert.deepEqual(rows[1], ['EMP-TEST0001', 'Test Person', 'test.person@example.test', 'Engineer', 'Engineering', '95', 'Outstanding', '3 yrs', 'Active', 'Remote', '2']);
    assert.deepEqual(rows[2].slice(3), ['', 'Engineering', '60', 'Needs Improvement', '0 yrs', 'Active', 'HQ', '1']);
  });

  test('rating tier follows configured thresholds', () => {
    const rows = parseCsv(buildEmployeeCsv([employee({ performanceScore: 86 })], { ...DEFAULT_SETTINGS, topPerformerThreshold: 85 }));
    assert.equal(rows[1][6], 'Outstanding');
  });

  test('empty or invalid employee list gives only the header', () => {
    assert.equal(parseCsv(buildEmployeeCsv([], DEFAULT_SETTINGS)).length, 1);
    assert.equal(parseCsv(buildEmployeeCsv(null, DEFAULT_SETTINGS)).length, 1);
  });

  test('toCsvRow joins quoted cells with commas', () => {
    assert.equal(toCsvRow(['a', 1, null]), '"a","1",""');
  });
});
