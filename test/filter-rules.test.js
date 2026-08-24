const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

function loadRules() {
  const context = { globalThis: {} };
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, '..', 'src', 'filter-rules.js'), 'utf8'),
    context
  );
  return context.globalThis.WebnovelFilterRules;
}

const base = {
  enabled: true,
  filtersEnabled: true,
  excludedTags: [],
  includedTags: [],
  minRating: 0,
  minChapters: 0,
  minStones: 0,
  showUnrated: true,
  showBlocked: false,
  hideLibraryBooks: false,
};

test('hides cards matching excluded tags and keeps matching cards', () => {
  const rules = loadRules();
  assert.equal(rules.evaluate({ text: 'slow life cultivation' }, { ...base, excludedTags: ['cultivation'] }).hidden, true);
  assert.equal(rules.evaluate({ text: 'slow life adventure' }, { ...base, excludedTags: ['cultivation'] }).hidden, false);
});

test('applies thresholds while preserving unknown stats by default', () => {
  const rules = loadRules();
  const settings = { ...base, minRating: 4.2, minChapters: 100 };
  assert.equal(rules.evaluate({ text: '', rating: 4.1, chapters: 120 }, settings).hidden, true);
  assert.equal(rules.evaluate({ text: '', rating: 4.5, chapters: 120 }, settings).hidden, false);
  assert.equal(rules.evaluate({ text: '' }, settings).hidden, false);
  assert.equal(rules.evaluate({ text: '' }, { ...settings, showUnrated: false }).hidden, true);
});

test('requires every included tag and can hide known library books', () => {
  const rules = loadRules();
  const settings = { ...base, includedTags: ['magic', 'academy'], hideLibraryBooks: true };
  assert.equal(rules.evaluate({ text: 'magic academy', inLibrary: true }, settings).hidden, true);
  assert.equal(rules.evaluate({ text: 'magic academy', inLibrary: false }, settings).hidden, false);
  assert.equal(rules.evaluate({ text: 'magic only', inLibrary: false }, settings).hidden, true);
  assert.equal(rules.evaluate({ text: 'no requested tag', inLibrary: false }, settings).hidden, true);
});

test('normalizes pasted multi-word and hash-prefixed tags independently', () => {
  const rules = loadRules();
  const settings = {
    ...base,
    excludedTags: ['#weak-to-strong', 'harem'],
    includedTags: ['magic', 'academy'],
  };
  assert.equal(
    rules.evaluate({ text: '# WEAKTOSTRONG # MAGIC # ACADEMY Shadow Slave' }, settings).hidden,
    true
  );
  assert.equal(
    rules.evaluate({ text: '# ACTION # MAGIC # ACADEMY Another Story' }, settings).hidden,
    false
  );
});

test('uses extracted tags instead of prose substring matches', () => {
  const rules = loadRules();
  const settings = { ...base, includedTags: ['magic'], excludedTags: ['harem'] };
  assert.equal(
    rules.evaluate({ tags: ['ACTION'], text: 'This story has magical abilities.' }, settings).hidden,
    true
  );
  assert.equal(
    rules.evaluate({ tags: ['WEAKTOSTRONG'], text: 'A story.' }, {
      ...settings,
      includedTags: ['weak-to-strong'],
    }).hidden,
    false
  );
  assert.equal(
    rules.evaluate({ tags: ['ACTION'], text: 'A harem romance.' }, settings).hidden,
    true
  );

  assert.equal(
    rules.evaluate({ tags: [], text: 'magic story' }, settings).hidden,
    false
  );
});
