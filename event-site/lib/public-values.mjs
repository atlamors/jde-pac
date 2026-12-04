import {dateCell,plainText,publicText,PublicTableError} from './notion-public-tables.mjs';
export const invalid = code => {throw new PublicTableError(code);};
export const rich = value => value ? [{type:'text',text:{content:value}}] : [];
export const textValue = value => publicText(rich(value));
export const optionalText = value => value == null || value === '' ? '' : textValue(value);
export function publicUrl(value) {
  if (typeof value !== 'string' || /[\s\\<>\x00-\x1f\x7f]/.test(value)) invalid('url');
  if (/^\/events\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/volunteers)?$/.test(value)) return value;
  let url; try {url=new URL(value);} catch {invalid('url');}
  if (url.protocol!=='https:' || url.username || url.password ||
      /(^|\.)(notion\.com|notion\.so|localhost|local)$/.test(url.hostname) ||
      /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(url.hostname) ||
      url.hostname.includes(':') || [...url.searchParams.keys()].some(k=>/token|secret|api.?key|password/i.test(k))) invalid('url');
  return url.href;
}
export function zoneValue(value) {
  const zone=textValue(value);
  try {new Intl.DateTimeFormat('en',{timeZone:zone});} catch {invalid('time-zone');}
  return zone;
}
export function localDay(value,zone) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
}
// Convert a named local date to an instant without consulting the machine zone.
// Ambiguous/nonexistent daylight-saving times fail rather than choosing silently.
function instant(value,zone) {
  if (!zone) return new Date(value).toISOString();
  const target=value.slice(0,19).padEnd(19,':00'), seed=Date.parse(target+'Z');
  const format=ms=>new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(new Date(ms)).replace(' ','T');
  const offsets=new Set([-36,0,36].map(hours=>{const ms=seed+hours*3600000;return Date.parse(format(ms)+'Z')-ms;}));
  const matches=[...offsets].map(offset=>seed-offset).filter(ms=>format(ms)===target);
  if(matches.length!==1)invalid('ambiguous-local-time');
  return new Date(matches[0]).toISOString();
}
export function nativeDate(date,{range=false}={}) {
  const d=dateCell([{type:'mention',mention:{type:'date',date}}]);
  if(range&&(d.allDay||!d.end))invalid('time-range');
  const start=d.allDay?d.start:instant(d.start,d.timeZone), end=d.end?(d.allDay?d.end:instant(d.end,d.timeZone)):null;
  if(range&&end<=start)invalid('time-range');
  return {start,end,allDay:d.allDay};
}
export const dateRich = value => [{type:'mention',mention:{type:'date',date:{start:value.start,end:value.end??null,time_zone:null}}}];
export const optionalCell = value => plainText(value).trim() ? publicText(value) : '';
