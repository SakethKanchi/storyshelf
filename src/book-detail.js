(() => {
  'use strict';

  const storage = globalThis.WebnovelExtensionStorage;
  const KEY = 'bookDetails';
  const TTL = 86400000;
  const LIMIT = 256;
  const cache = new Map();
  const jobs = new Map();
  const queued = [];
  let active = 0;
  let dirty = false;
  let loading;

  function fresh(entry) {
    return entry && Date.now() - entry.at < TTL;
  }

  function ready() {
    return loading ||= storage.get(KEY).then((entries) => {
      if (!Array.isArray(entries)) return;
      for (const [id, entry] of entries.slice(-LIMIT)) if (fresh(entry)) cache.set(id, entry);
    });
  }

  function get(id) {
    const entry = cache.get(id);
    return fresh(entry) ? entry.value : undefined;
  }

  function text(raw) {
    return typeof raw === 'string' ? raw.trim() : '';
  }

  async function fetchDetail(id) {
    try {
      const token = /(?:^|;\s*)_csrfToken=([^;]*)/.exec(document.cookie)?.[1] || '';
      const params = new URLSearchParams({ _csrfToken: decodeURIComponent(token), bookId: id });
      const response = await storage.request(`/go/pcm/book/get-book-detail?${params}`, { accept: 'application/json' });
      if (!response.ok) return null;
      const info = (await response.json())?.data?.bookInfo;
      if (!info || typeof info !== 'object') return null;
      const raw = info.totalChapterNum ?? info.chapterNum;
      const count = typeof raw === 'number' || (typeof raw === 'string' && raw.trim()) ? Number(raw) : NaN;
      return {
        chapters: Number.isSafeInteger(count) && count >= 0 ? count : null,
        authorName: text(info.authorName),
        authorId: typeof info.authorId === 'number' && Number.isSafeInteger(info.authorId) ? String(info.authorId) : text(info.authorId),
        description: text(info.description),
      };
    } catch {
      return null;
    }
  }

  async function run(id, job) {
    active++;
    const value = await fetchDetail(id);
    if (value) {
      cache.delete(id);
      cache.set(id, { at: Date.now(), value });
      if (cache.size > LIMIT) cache.delete(cache.keys().next().value);
      dirty = true;
    }
    jobs.delete(id);
    active--;
    job.resolve(value);
    pump();
    // Persist once per drained queue instead of serializing the whole cache after every fetch.
    if (dirty && !active && !queued.length) {
      dirty = false;
      storage.set(KEY, [...cache].filter(([, entry]) => fresh(entry)));
    }
  }

  function pump() {
    while (active < 4 && queued.length) {
      const id = queued.shift();
      const job = jobs.get(id);
      if (job.eligible.some((check) => check())) run(id, job);
      else {
        jobs.delete(id);
        job.resolve(undefined);
      }
    }
  }

  async function request(id, eligible = () => true) {
    await ready();
    const cached = get(id);
    if (cached || !/^\d+$/.test(id)) return cached ?? null;
    let job = jobs.get(id);
    if (job) job.eligible.push(eligible);
    else {
      job = { eligible: [eligible] };
      job.result = new Promise((resolve) => { job.resolve = resolve; });
      jobs.set(id, job);
      queued.push(id);
      pump();
    }
    return job.result;
  }

  globalThis.StoryShelfBookDetail = { get, ready, request };
})();
