// A small, explicit contract for native Notion public tables. These helpers read
// values from the page itself; they never consult a paired export or source PMS.
export class PublicTableError extends Error {
  constructor(code) { super(`Invalid public Notion table (${code}).`); this.name = 'PublicTableError'; this.code = code; }
}
const invalid = code => { throw new PublicTableError(code); };

export function plainText(richText) {
  if (!Array.isArray(richText)) invalid('text');
  return richText.map(part => {
    if (part.type !== 'text' || typeof part.text?.content !== 'string' || part.text.link) invalid('plain-text');
    return part.text.content;
  }).join('');
}

export function dateCell(richText) {
  if (!Array.isArray(richText)) invalid('date');
  const meaningful = richText.filter(part => !(part.type === 'text' && !part.text?.content?.trim()));
  if (meaningful.length !== 1 || meaningful[0].type !== 'mention' || meaningful[0].mention?.type !== 'date') invalid('date');
  const date = meaningful[0].mention.date;
  if (!date || typeof date.start !== 'string') invalid('date');
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/;
  const timed = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/;
  const localTimed = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/;
  const timeZone = date.time_zone ?? null;
  if (timeZone != null) {
    if (typeof timeZone !== 'string') invalid('time-zone');
    try { new Intl.DateTimeFormat('en', {timeZone}); } catch { invalid('time-zone'); }
  }
  const allDay = dateOnly.test(date.start);
  if (allDay && timeZone) invalid('time-zone');
  const pattern = allDay ? dateOnly : timeZone ? localTimed : timed;
  const comparable = value => timeZone ? `${value}Z` : value;
  for (const value of [date.start, date.end].filter(value => value != null)) {
    if (typeof value !== 'string' || !pattern.test(value) || !Number.isFinite(Date.parse(comparable(value)))) invalid('date');
    const localDay = value.slice(0, 10);
    if (new Date(`${localDay}T00:00:00Z`).toISOString().slice(0, 10) !== localDay) invalid('date');
  }
  if (date.end != null && Date.parse(comparable(date.end)) < Date.parse(comparable(date.start))) invalid('date-order');
  // Named local times remain paired with their IANA zone. Never let the server's
  // operating-system timezone silently reinterpret them.
  return {start:date.start, end:date.end ?? null, allDay, timeZone};
}

export function fieldTable(block, fields) {
  if (block?.type !== 'table' || block.table?.table_width !== 2 || block.table.has_column_header !== true || !Array.isArray(block.children)) invalid('table');
  const rows = block.children;
  if (!rows.length) invalid('header');
  const readRow = row => {
    if (row.type !== 'table_row' || row.table_row?.cells?.length !== 2 || row.children?.length) invalid('row');
    return row.table_row.cells;
  };
  const header = readRow(rows[0]);
  if (plainText(header[0]) !== 'Detail' || plainText(header[1]) !== 'Information') invalid('header');
  const result = {}, seen = new Set();
  for (const row of rows.slice(1)) {
    const [labelCell, value] = readRow(row), label = plainText(labelCell);
    if (seen.has(label)) invalid('duplicate-field');
    seen.add(label);
    const field = fields[label];
    // Extra source fields are never copied to the consumer's object.
    if (!field) continue;
    result[field.key] = field.read(value);
  }
  for (const field of Object.values(fields)) if (!(field.key in result)) {
    if (!field.optional) invalid('missing-field');
    result[field.key] = field.defaultValue ?? null;
  }
  return result;
}

export const publicText = value => {
  const text = plainText(value).trim();
  if (!text || /app\.notion\.com|notion\.so\/|(?:github_pat_|ghp_|xoxb-|ntn_)[A-Za-z0-9_-]{20,}|-----BEGIN [^-]*PRIVATE KEY/i.test(text)) invalid('public-text');
  return text;
};

export function readEventProof({page, blocks}) {
  const titleProperty = Object.values(page.properties ?? {}).find(property => property.type === 'title');
  const title = publicText(titleProperty?.title);
  const heading = blocks.findIndex(block => block.type === 'heading_2' && plainText(block.heading_2.rich_text) === 'Event details');
  if (heading < 0) invalid('section');
  const details = fieldTable(blocks[heading + 1], {
    'When': {key:'schedule', read: dateCell},
    'Location': {key:'location', read:publicText},
    'Entry': {key:'entry', read:publicText, optional:true, defaultValue:null},
  });
  if (details.schedule.allDay || !details.schedule.end) invalid('event-schedule');
  return {title, ...details};
}
