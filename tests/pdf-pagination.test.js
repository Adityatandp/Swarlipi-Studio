const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const start = html.indexOf('    function getPdfProtectedAreas(');
const end = html.indexOf('    async function exportToPDF()', start);
assert.ok(start !== -1 && end !== -1, 'PDF pagination helpers must exist');
const context = vm.createContext({});
vm.runInContext(html.slice(start, end), context);
const { getPdfProtectedAreas, getPdfPageRanges } = context;

test('moves page cuts before protected rows without losing canvas content', () => {
  const ranges = getPdfPageRanges(
    { width: 100, height: 330 }, 100, 1,
    [{ top: 80, bottom: 125 }, { top: 170, bottom: 205 }]
  );
  assert.deepEqual(JSON.parse(JSON.stringify(ranges)), [
    { start: 0, end: 78 },
    { start: 78, end: 168 },
    { start: 168, end: 268 },
    { start: 268, end: 330 }
  ]);
});

test('rejects a protected row taller than one page instead of splitting it', () => {
  assert.throws(
    () => getPdfPageRanges({ width: 100, height: 250 }, 100, 1, [{ top: 0, bottom: 120 }]),
    /too tall to fit/
  );
});

test('protects the section heading together with its first row', () => {
  const element = (top, bottom) => ({ getBoundingClientRect: () => ({ top, bottom }) });
  const header = element(120, 140);
  const first = element(150, 200);
  const second = element(210, 260);
  const section = {
    querySelector: () => header,
    querySelectorAll: () => [first, second]
  };
  const container = {
    getBoundingClientRect: () => ({ top: 100 }),
    querySelectorAll: selector => selector === '.pdf-protect' ? [element(105, 115)] : [section]
  };
  assert.deepEqual(JSON.parse(JSON.stringify(getPdfProtectedAreas(container))), [
    { top: 5, bottom: 15 },
    { top: 20, bottom: 100 },
    { top: 110, bottom: 160 }
  ]);
});
