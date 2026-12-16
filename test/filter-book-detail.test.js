const assert = require('node:assert/strict');
const test = require('node:test');
const { loadSources, gmStorage } = require('./helpers/dom-fixture');

function open(data, fetch, now = Date.now()) {
  const context = { ...gmStorage(data), URLSearchParams, document: { cookie: '' }, location: { href: 'https://www.webnovel.com/' }, unsafeWindow: { fetch }, Date: { now: () => now } };
  loadSources(context, ['book-state.js', 'storage-adapter.js', 'book-detail.js']);
  return context.StoryShelfBookDetail;
}

const response = (chapters) => ({ ok: true, json: async () => ({ data: { bookInfo: { totalChapterNum: chapters } } }) });

test('limits requests, skips stale queued demand, and caches results across loads for 24 hours', async () => {
  const data = {};
  const pending = new Map();
  const started = [];
  let eligible = true;
  const details = open(data, (url) => {
    const id = new URL(url, 'https://www.webnovel.com').searchParams.get('bookId');
    started.push(id);
    return new Promise((resolve) => pending.set(id, resolve));
  }, 100);
  const jobs = Array.from({ length: 6 }, (_, i) => details.request(String(i + 1), () => i !== 4 || eligible));
  const duplicate = details.request('1');
  const settle = () => new Promise(setImmediate);
  await settle();
  assert.deepEqual(started, ['1', '2', '3', '4']);
  eligible = false;
  pending.get('1')(response(50));
  assert.equal((await duplicate).chapters, 50);
  await settle();
  assert.deepEqual(started, ['1', '2', '3', '4', '6']);
  for (const id of ['2', '3', '4', '6']) pending.get(id)(response(20));
  const results = await Promise.all(jobs);
  assert.equal(results[4], undefined);
  assert.equal((await details.request('1')).chapters, 50);
  const reload = open(data, () => assert.fail('fresh persisted data should avoid a request'), 100 + 23 * 3600000);
  assert.equal((await reload.request('1')).chapters, 50);
  let refreshed = 0;
  const expired = open(data, async () => { refreshed++; return response(62); }, 100 + 24 * 3600000);
  assert.equal((await expired.request('1')).chapters, 62);
  assert.equal(refreshed, 1);
});
