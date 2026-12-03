import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Content is supplied separately from the source repository. Only these public
// fields may reach a rendered page; source records and provenance are discarded.
const fail = () => { throw new Error('Invalid public preview content. Check the reviewed export.'); };
const text = value => typeof value === 'string' ? value : fail();
const optionalText = value => value == null ? '' : text(value);
const list = value => Array.isArray(value) ? value : fail();
const number = value => Number.isSafeInteger(value) && value >= 0 ? value : fail();
const boolean = value => typeof value === 'boolean' ? value : fail();
const link = value => {
  const href = text(value);
  if (/^\/(?!\/)[^\\\s]*$/.test(href)) return href;
  let url;
  try { url = new URL(href); } catch { fail(); }
  if (url.protocol !== 'https:' || url.username || url.password ||
      /(^|\.)(notion\.com|notion\.so|localhost)$/.test(url.hostname) ||
      [...url.searchParams.keys()].some(key => /token|secret|api.?key|password/i.test(key))) fail();
  return href;
};
const schedule = value => {
  const start = text(value?.start), end = text(value?.end);
  if (!Number.isFinite(Date.parse(start)) || !Number.isFinite(Date.parse(end)) || Date.parse(end) < Date.parse(start)) fail();
  return { start, end };
};
const action = value => value == null ? null : { label: text(value.label), href: link(value.href) };
const preview = (value, audience) => {
  if (value?.sample !== true || value.approved !== false || value.publicationState !== 'preview' || value.audience !== audience) fail();
};
const eventBasics = event => ({
  title: text(event.title), schedule: schedule(event.schedule),
  timeZone: text(event.timeZone), dateConfirmed: boolean(event.dateConfirmed), location: text(event.location),
});
const item = (value, index) => ({
  id: `item-${index}`, kind: text(value.kind), title: text(value.title), start: text(value.start),
  end: value.end == null ? null : text(value.end), allDay: boolean(value.allDay), day: text(value.day),
  summary: text(value.summary), details: optionalText(value.details), location: optionalText(value.location),
  agenda: list(value.agenda ?? []).map(text), action: action(value.action),
});

export function parsePublicContent(raw) {
  let input;
  try { input = JSON.parse(raw); } catch { fail(); }
  const { homepage, visitor, volunteers } = input;
  preview(homepage, 'homepage'); preview(visitor, 'visitors'); preview(volunteers, 'volunteers');
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(visitor.slug)) fail();
  const eventPath = `/events/${visitor.slug}`;
  if (homepage.eventPath !== eventPath || volunteers.eventLink?.href !== eventPath || visitor.volunteerLink?.href !== `${eventPath}/volunteers`) fail();
  const visit = visitor.event.visit;
  const content = {
    homepage: {
      sample: true, timeZone: text(homepage.timeZone), defaultMonth: text(homepage.defaultMonth),
      lunchUrl: link(homepage.lunchUrl), eventPath,
      calendar: list(homepage.calendar).map(item), news: list(homepage.news).map(item),
    },
    visitor: {
      sample: true, audience: 'visitors', slug: visitor.slug,
      event: {
        ...eventBasics(visitor.event), introduction: text(visitor.event.introduction), entry: text(visitor.event.entry),
        visit: {
          arrival: text(visit.arrival), accessibility: text(visit.accessibility), parking: text(visit.parking),
          payments: text(visit.payments), family: text(visit.family), streetAddress: text(visit.streetAddress),
          directionsUrl: link(visit.directionsUrl),
        },
        activities: list(visitor.event.activities).map(activity => ({
          title: text(activity.title), description: text(activity.description), schedule: schedule(activity.schedule),
          location: text(activity.location), price: text(activity.price), visitorNotes: optionalText(activity.visitorNotes),
          vendors: list(activity.vendors).map(vendor => ({name: text(vendor.name), ...(vendor.website ? {website: link(vendor.website)} : {})})),
        })),
      },
      volunteerLink: action(visitor.volunteerLink),
    },
    volunteers: {
      sample: true, title: text(volunteers.title), event: eventBasics(volunteers.event), eventLink: action(volunteers.eventLink),
      volunteering: {
        openPlaces: number(volunteers.volunteering.openPlaces),
        instructions: text(volunteers.volunteering.instructions),
        opportunities: list(volunteers.volunteering.opportunities).map(role => ({
          role: text(role.role), description: text(role.description), schedule: schedule(role.schedule), places: number(role.places),
        })),
      },
    },
  };
  const serialized = JSON.stringify(content);
  if (/app\.notion\.com|notion\.so\/|-----BEGIN [^-]*PRIVATE KEY|(?:github_pat_|ghp_|xoxb-)[A-Za-z0-9_-]{20,}/i.test(serialized)) fail();
  return content;
}

let cached;
export function getPublicContent() {
  if (cached) return cached;
  let raw = process.env.PAC_PUBLIC_CONTENT_JSON;
  if (!raw && !process.env.VERCEL) {
    try { raw = readFileSync(resolve(process.cwd(), 'data/public-content.json'), 'utf8'); } catch { /* Report setup without exposing file contents. */ }
  }
  if (!raw) throw new Error('Set PAC_PUBLIC_CONTENT_JSON to the reviewed public preview export before building.');
  cached = parsePublicContent(raw);
  return cached;
}
