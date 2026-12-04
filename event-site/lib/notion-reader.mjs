// Server-side Notion transport. This module has no filesystem/content fallback.
// IDs and tokens belong in deployment configuration, never in client props.
export class NotionReadError extends Error {
  constructor(code, status = 0) {
    super(`Notion public content unavailable (${code}).`);
    this.name = 'NotionReadError';
    this.code = code;
    this.status = status;
  }
}

export function notionId(value) {
  if (typeof value !== 'string' || !/^[a-f0-9-]+$/i.test(value)) throw new NotionReadError('configuration');
  const id = value.replaceAll('-', '').toLowerCase();
  if (!/^[a-f0-9]{32}$/.test(id)) throw new NotionReadError('configuration');
  return id;
}

export function createPublicNotionReader({token, pageIds, fetchImpl = fetch, sleep = ms => new Promise(resolve => setTimeout(resolve, ms))}) {
  if (!token || !Array.isArray(pageIds) || !pageIds.length) throw new NotionReadError('configuration');
  const permitted = new Set(pageIds.map(notionId));

  async function request(path) {
    for (let attempt = 0; attempt < 3; attempt++) {
      let response;
      try {
        response = await fetchImpl(`https://api.notion.com/v1/${path}`, {
          method: 'GET', cache: 'no-store', redirect: 'error',
          headers: {Authorization: `Bearer ${token}`, 'Notion-Version': '2026-12-01'},
          signal: AbortSignal.timeout(12_000),
        });
      } catch {
        if (attempt < 2) { await sleep(250 * 2 ** attempt); continue; }
        throw new NotionReadError('network');
      }
      if (!response.ok) {
        if ((response.status === 429 || response.status >= 500) && attempt < 2) {
          const retrySeconds = Number(response.headers.get('retry-after'));
          if (Number.isFinite(retrySeconds) && retrySeconds > 4) throw new NotionReadError('retry-later', response.status);
          await sleep(Math.max(250 * 2 ** attempt, (retrySeconds || 0) * 1000));
          continue;
        }
        // Do not include response bodies, request headers, IDs or remote error text.
        throw new NotionReadError(response.status === 404 ? 'missing' : response.status === 401 || response.status === 403 ? 'access' : 'api', response.status);
      }
      try { return await response.json(); } catch { throw new NotionReadError('invalid-response'); }
    }
  }

  async function page(id) {
    id = notionId(id);
    if (!permitted.has(id)) throw new NotionReadError('unapproved-page');
    const result = await request(`pages/${id}`);
    if (result.object !== 'page' || notionId(result.id) !== id) throw new NotionReadError('invalid-page');
    if (result.archived || result.is_archived || result.in_trash) throw new NotionReadError('withdrawn');
    return result;
  }

  async function document(id) {
    const before = await page(id);
    let count = 0;
    async function children(parent, depth = 0) {
      if (depth > 8) throw new NotionReadError('content-depth');
      const blocks = [], cursors = new Set();
      let cursor;
      do {
        const result = await request(`blocks/${notionId(parent)}/children?page_size=100${cursor ? `&start_cursor=${encodeURIComponent(cursor)}` : ''}`);
        if (result.object !== 'list' || !Array.isArray(result.results) || typeof result.has_more !== 'boolean') throw new NotionReadError('incomplete');
        for (const block of result.results) {
          if (++count > 1500) throw new NotionReadError('content-size');
          if (block.object !== 'block' || typeof block.has_children !== 'boolean') throw new NotionReadError('invalid-block');
          if (block.archived || block.in_trash) throw new NotionReadError('changed-during-read');
          const nested = block.has_children ? await children(block.id, depth + 1) : [];
          blocks.push({...block, children: nested});
        }
        if (!result.has_more) break;
        cursor = result.next_cursor;
        if (typeof cursor !== 'string' || !cursor || cursors.has(cursor)) throw new NotionReadError('incomplete');
        cursors.add(cursor);
      } while (cursor);
      return blocks;
    }
    const blocks = await children(before.id);
    const after = await page(id);
    if (!before.last_edited_time || before.last_edited_time !== after.last_edited_time || JSON.stringify(before.properties) !== JSON.stringify(after.properties)) throw new NotionReadError('changed-during-read');
    return {page: after, blocks};
  }
  return Object.freeze({page, document});
}
