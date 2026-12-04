import {createHash} from 'node:crypto';
import {notionId} from './notion-reader.mjs';
import {plainText} from './notion-public-tables.mjs';
import {invalid,textValue,optionalText,publicUrl,zoneValue,nativeDate,localDay} from './public-values.mjs';

const p=(row,key)=>row.properties?.[key]??invalid('source-property');
const txt=(row,key,optional=false)=>{const value=p(row,key);if(!['title','rich_text'].includes(value.type))invalid('source-text');const s=plainText(value[value.type]);return optional?optionalText(s):textValue(s);};
const check=(row,key)=>{const value=p(row,key);if(value.type!=='checkbox')invalid('source-checkbox');return value.checkbox===true;};
const choice=(row,key)=>{const value=p(row,key);if(!['status','select'].includes(value.type))invalid('source-status');return value[value.type]?.name;};
const relations=(row,key)=>{const value=p(row,key);if(value.type!=='relation'||value.has_more||!Array.isArray(value.relation))invalid('source-relation');return value.relation.map(r=>notionId(r.id));};
const date=(row,key,range=false)=>nativeDate(p(row,key).date,{range});
const url=(row,key)=>{const value=p(row,key);if(value.type!=='url')invalid('source-url');return value.url||null;};
const live=row=>!row.archived&&!row.is_archived&&!row.in_trash;
export function canonical(value){return JSON.stringify(value,(_key,item)=>item&&typeof item==='object'&&!Array.isArray(item)?Object.fromEntries(Object.entries(item).sort(([a],[b])=>a.localeCompare(b))):item);}
export const revisionOf = content => createHash('sha256').update(canonical(content)).digest('hex').slice(0,24);
export class SourceWithdrawn extends Error {constructor(){super('Selected source withdrawn.');this.code='source-withdrawn';}}

export function projectSources(source,config) {
  const e=source.event;
  if(!live(e)||!check(e,'Sample')||choice(e,'Status')==='Cancelled')throw new SourceWithdrawn();
  if(notionId(e.id)!==notionId(config.eventId)||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(config.slug))invalid('source-identity');
  const belongs=row=>live(row)&&check(row,'Sample')&&relations(row,'Event').length===1&&relations(row,'Event')[0]===notionId(e.id);
  const visible=row=>belongs(row)&&check(row,'Show publicly')&&choice(row,'Status')==='Confirmed';
  const timeZone=zoneValue(txt(e,'Time zone')), eventPath='/events/'+config.slug;
  const basics={title:txt(e,'Public title'),schedule:date(e,'Event date',true),timeZone,dateConfirmed:check(e,'Date confirmed'),location:txt(e,'Location')};
  const activities=[], byId=new Map();
  for(const row of [...source.activities].sort((a,b)=>(p(a,'Display order').number??999)-(p(b,'Display order').number??999)||a.id.localeCompare(b.id))){
    if(!visible(row))continue;
    const activity={title:txt(row,'Public title'),description:txt(row,'Public description'),schedule:date(row,'Schedule',true),location:txt(row,'Location'),price:txt(row,'Price'),visitorNotes:txt(row,'Visitor notes',true),vendors:[]};
    activities.push(activity);byId.set(notionId(row.id),activity);
  }
  for(const row of [...source.vendors].sort((a,b)=>txt(a,'Public name',true).localeCompare(txt(b,'Public name',true)))){
    if(!visible(row))continue;
    const ids=relations(row,'Market activity');
    if(ids.length!==1)invalid('vendor-activity');
    const activity=byId.get(ids[0]);if(!activity)continue;
    const website=url(row,'Vendor website');
    activity.vendors.push({name:txt(row,'Public name'),...(website?{website:publicUrl(website)}:{})});
  }
  const grouped=new Map();
  for(const row of source.shifts){
    if(!belongs(row)||!check(row,'Show publicly')||choice(row,'Status')!=='Open')continue;
    const role={role:txt(row,'Role'),description:txt(row,'Public description'),schedule:date(row,'Shift',true)};
    const key=JSON.stringify(role);grouped.set(key,{...role,places:(grouped.get(key)?.places??0)+1});
  }
  const opportunities=[...grouped.values()].sort((a,b)=>a.schedule.start.localeCompare(b.schedule.start)||a.role.localeCompare(b.role));
  const common={sample:true,approved:false,publicationState:'preview'};
  const directions=url(e,'Directions link');
  const visitor={...common,audience:'visitors',slug:config.slug,event:{...basics,introduction:txt(e,'Public introduction'),entry:txt(e,'Entry'),visit:{arrival:txt(e,'Arrival'),accessibility:txt(e,'Accessibility'),parking:txt(e,'Parking'),payments:txt(e,'Payments'),family:txt(e,'Family guidance'),streetAddress:txt(e,'Street address',true),directionsUrl:directions?publicUrl(directions):null},activities},volunteerLink:{label:'Volunteer at the market',href:eventPath+'/volunteers'}};
  const volunteers={...common,audience:'volunteers',title:visitor.volunteerLink.label,event:basics,eventLink:{label:'General event information',href:eventPath},volunteering:{instructions:txt(e,'Volunteer instructions'),openPlaces:opportunities.reduce((sum,role)=>sum+role.places,0),opportunities}};
  const event=visitor.event;
  const calendar=[{kind:'Event',title:event.title,...event.schedule,day:localDay(event.schedule.start,timeZone),summary:event.introduction,details:event.entry,location:event.location,agenda:[],action:{label:'View event details',href:eventPath}}],news=[];
  for(const row of source.meetings){
    if(!live(row)||!check(row,'Sample')||!check(row,'Website preview'))continue;
    const schedule=date(row,'Date');
    calendar.push({kind:'Meeting',title:txt(row,'Public title'),...schedule,day:localDay(schedule.start,timeZone),summary:txt(row,'Public summary'),details:'',location:txt(row,'Location'),agenda:txt(row,'Public agenda',true).split('\n').filter(Boolean),action:null});
  }
  for(const row of source.notices){
    if(!live(row)||!check(row,'Sample')||!check(row,'Website preview'))continue;
    let href=url(row,'Link');const ids=relations(row,'Event');
    if(ids.length>1||ids.some(id=>id!==notionId(e.id)))invalid('notice-event');
    if(href&&/^https:\/\/app\.notion\.com\//.test(href)){
      const target=href.replaceAll('-','').match(/[a-f0-9]{32}/)?.[0];
      if(target===notionId(config.pages.volunteers))href=eventPath+'/volunteers';
      else if(target===notionId(config.pages.visitor))href=eventPath;
      else invalid('private-notice-link');
    } else if(!href&&ids.length)href=eventPath;
    const schedule=date(row,'Date'),kind=choice(row,'Type');
    const item={kind,title:txt(row,'Name'),...schedule,day:localDay(schedule.start,timeZone),summary:txt(row,'Summary'),details:txt(row,'Details',true),location:'',agenda:[],action:href?{label:txt(row,'Action label'),href:publicUrl(href)}:null};
    if(kind==='News')news.push(item);else if(['Lunch','Deadline'].includes(kind))calendar.push(item);else invalid('notice-type');
  }
  calendar.sort((a,b)=>a.day.localeCompare(b.day)||a.start.localeCompare(b.start)||a.title.localeCompare(b.title));news.sort((a,b)=>b.day.localeCompare(a.day)||a.title.localeCompare(b.title));
  const lunchUrls=[...new Set(calendar.filter(i=>['Lunch','Deadline'].includes(i.kind)).map(i=>i.action?.href).filter(Boolean))];
  if(lunchUrls.length!==1||!lunchUrls[0].startsWith('https://'))invalid('lunch-destination');
  const homepage={...common,audience:'homepage',timeZone,defaultMonth:calendar[0]?.day.slice(0,7)??localDay(event.schedule.start,timeZone).slice(0,7),lunchUrl:lunchUrls[0],eventPath,calendar,news};
  return {homepage,visitor,volunteers};
}
