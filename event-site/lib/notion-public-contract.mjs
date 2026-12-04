import {plainText,fieldTable,publicText,dateCell} from './notion-public-tables.mjs';
import {notionId} from './notion-reader.mjs';
import {invalid,rich,optionalCell,publicUrl,zoneValue,nativeDate,dateRich,localDay} from './public-values.mjs';

export const CONTRACT_VERSION=1;
const T={read:publicText}, O={read:optionalCell,optional:true,defaultValue:''};
const readDate=(value,range=false)=>{dateCell(value);return nativeDate(value.find(v=>v.type==='mention').mention.date,{range});};
const D={read:value=>readDate(value,true)};
const B={read:value=>{const s=plainText(value);return s==='Yes'?true:s==='No'?false:invalid('boolean');}};
const N={read:value=>{const s=plainText(value);return /^(0|[1-9]\d*)$/.test(s)&&Number.isSafeInteger(Number(s))?Number(s):invalid('number');}};
const table=(entries)=>({object:'block',type:'table',table:{table_width:2,has_column_header:true,has_row_header:false,children:[['Detail','Information'],...entries].map(row=>({object:'block',type:'table_row',table_row:{cells:row.map(value=>Array.isArray(value)?value:rich(value??''))}}))}});
const heading=(type,text)=>({object:'block',type,[type]:{rich_text:rich(text)}});
const paragraph=text=>({object:'block',type:'paragraph',paragraph:{rich_text:rich(text)}});
const note=()=>({object:'block',type:'callout',callout:{icon:{type:'emoji',emoji:'🧪'},rich_text:rich('Fictional preview · These are sample arrangements. Signups are not open.')}});
const basics={Title:{key:'title',...T},When:{key:'schedule',...D},'Time zone':{key:'timeZone',read:v=>zoneValue(plainText(v))},'Date confirmed':{key:'dateConfirmed',...B},Location:{key:'location',...T}};
const basicEntries=e=>[['Title',e.title],['When',dateRich(e.schedule)],['Time zone',e.timeZone],['Date confirmed',e.dateConfirmed?'Yes':'No'],['Location',e.location]];
const fields=(block,spec)=>fieldTable(block,Object.fromEntries(Object.entries(spec).map(([label,field])=>[label,{key:label,...field}])));

function linkCell(action,routes){
  if(!action)return [];
  const rawId=routes[action.href];
  const pageId=rawId?notionId(rawId).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/,'$1-$2-$3-$4-$5'):null;
  return pageId?[...rich(action.label),{type:'mention',mention:{type:'page',page:{id:pageId}}}]:[{type:'text',text:{content:action.label,link:{url:publicUrl(action.href)}}}];
}
function linkReader(routes,optional=false){return value=>{
  if(value.length===0&&optional)return null;
  if(value.length===2&&value[0].type==='text'&&!value[0].text.link&&value[1].type==='mention'&&value[1].mention?.type==='page'){
    const id=notionId(value[1].mention.page.id),href=Object.entries(routes).find(([,page])=>notionId(page)===id)?.[0];
    if(!href)invalid('unknown-public-page');return {label:publicText([value[0]]),href};
  }
  if(value.length===1&&value[0].type==='text'&&value[0].text.link){
    return {label:publicText([{type:'text',text:{content:value[0].text.content}}]),href:publicUrl(value[0].text.link.url)};
  }
  invalid('link');
};}
const urlCell=value=>value?[{type:'text',text:{content:value,link:{url:publicUrl(value)}}}]:[];
const optionalUrl=value=>value.length===0?null:linkReader({})(value).href;
function splitSections(blocks){
  const sections=new Map();let current;
  for(const block of blocks){
    if(block.type==='heading_2'){
      const label=plainText(block.heading_2.rich_text);if(sections.has(label))invalid('duplicate-section');
      current=[];sections.set(label,current);
    } else if(current)current.push(block);
    else if(!['callout','paragraph'].includes(block.type))invalid('page-header');
  }
  return name=>sections.get(name)??invalid('missing-section');
}
function single(section){if(section.length!==1)return invalid('section-table');return section[0];}
function entries(section,decode){
  if(!section.length)return [];
  if(section.length===1&&section[0].type==='paragraph'&&plainText(section[0].paragraph.rich_text)==='Nothing to show here yet.')return [];
  if(section.length%2)invalid('repeated-section');
  const result=[];
  for(let i=0;i<section.length;i+=2){
    if(section[i].type!=='heading_3')invalid('record-heading');
    result.push(decode(publicText(section[i].heading_3.rich_text),section[i+1]));
  }
  return result;
}
const recordBlocks=(items,make)=>items.length?items.flatMap(make):[paragraph('Nothing to show here yet.')];
const propText=p=>plainText(p?.rich_text??[]);

export function readMetadata(page,{audience,revision}={}){
  const p=page.properties;
  if(page.archived||page.is_archived||page.in_trash||p?.Publication?.select?.name==='Withdrawn')invalid('withdrawn');
  if(p?.Sample?.checkbox!==true||p?.Publication?.select?.name!=='Preview')invalid('publication-state');
  if(p.Schema?.number!==CONTRACT_VERSION)invalid('schema-version');
  const actual=p.Audience?.select?.name, rev=propText(p.Revision);
  if(audience&&actual!==audience)invalid('audience');
  if(!/^[a-f0-9]{24}$/.test(rev)||(revision&&revision!==rev))invalid('revision');
  return {audience:actual,revision:rev,slug:propText(p.Slug)};
}

export function writePublicDocument(audience,document,routes){
  const blocks=[note()];
  if(audience==='visitors'){
    const e=document.event;
    blocks.push(heading('heading_2','Event details'),table([...basicEntries(e),['Introduction',e.introduction],['Entry',e.entry],['Want to help?',linkCell(document.volunteerLink,routes)]]),heading('heading_2','At the market'));
    blocks.push(...recordBlocks(e.activities,a=>[heading('heading_3',a.title),table([['When',dateRich(a.schedule)],['Location',a.location],['Price',a.price],['About',a.description],['Good to know',a.visitorNotes],['Stallholders',a.vendors.flatMap((v,i)=>[...(i?rich('\n'):[]),...(v.website?[{type:'text',text:{content:v.name,link:{url:publicUrl(v.website)}}}]:rich(v.name))])]])]));
    blocks.push(heading('heading_2','Plan your visit'),table([['Arrival',e.visit.arrival],['Accessibility',e.visit.accessibility],['Parking',e.visit.parking],['Payments',e.visit.payments],['For families',e.visit.family],['Street address',e.visit.streetAddress],['Directions',urlCell(e.visit.directionsUrl)]]));
  } else if(audience==='volunteers'){
    blocks.push(heading('heading_2','Event details'),table([...basicEntries(document.event),['General event information',linkCell(document.eventLink,routes)]]),heading('heading_2','How to help'),table([['Instructions',document.volunteering.instructions]]),heading('heading_2','Ways to help'));
    blocks.push(...recordBlocks(document.volunteering.opportunities,r=>[heading('heading_3',r.role),table([['When',dateRich(r.schedule)],['About',r.description],['Places',String(r.places)]])]));
  } else if(audience==='homepage'){
    blocks.push(heading('heading_2','Community information'),table([['Time zone',document.timeZone],['Lunch ordering',urlCell(document.lunchUrl)],['Featured event',linkCell({label:'General event information',href:document.eventPath},routes)],['Calendar month',document.defaultMonth]]));
    for(const [label,key] of [['Community calendar','calendar'],['News & coming up','news']]){
      blocks.push(heading('heading_2',label),...recordBlocks(document[key],item=>[heading('heading_3',item.title),table([['Type',item.kind],['When',dateRich(item)],['Summary',item.summary],['Details',item.details],['Location',item.location],['Agenda',(item.agenda??[]).join('\n')],['Next step',linkCell(item.action,routes)]])]));
    }
  }else invalid('audience');
  return blocks;
}

function vendorCell(value){
  if(!value.length)return [];
  const vendors=[];let chunks=[];
  function finish(){if(!chunks.length)invalid('vendor');const links=[...new Set(chunks.map(c=>c.text?.link?.url??null))];if(links.length!==1)invalid('vendor-link');const name=publicText(chunks.map(c=>({type:'text',text:{content:c.text.content}})));vendors.push({name,...(links[0]?{website:publicUrl(links[0])}:{})});chunks=[];}
  for(const part of value){
    if(part.type!=='text')invalid('vendor');
    const pieces=part.text.content.split('\n');
    for(let i=0;i<pieces.length;i++){if(i)finish();if(pieces[i])chunks.push({type:'text',text:{content:pieces[i],link:part.text.link}});}
  }
  if(chunks.length)finish();return vendors;
}

export function readPublicDocument({page,blocks},{audience,revision,routes}){
  if(blocks.length===1&&blocks[0].type==='synced_block'&&blocks[0].synced_block?.synced_from===null)blocks=blocks[0].children;
  const meta=readMetadata(page,{audience,revision}), section=splitSections(blocks), common={sample:true,approved:false,publicationState:'preview',audience};
  if(audience==='visitors'){
    if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(meta.slug))invalid('slug');
    const details=fields(single(section('Event details')),{...basics,Introduction:{key:'introduction',...T},Entry:{key:'entry',...T},'Want to help?':{key:'volunteerLink',read:linkReader(routes)}});
    const {volunteerLink,...event}=details;
    const activities=entries(section('At the market'),(title,block)=>({title,...fields(block,{When:{key:'schedule',...D},Location:{key:'location',...T},Price:{key:'price',...T},About:{key:'description',...T},'Good to know':{key:'visitorNotes',...O},Stallholders:{key:'vendors',read:vendorCell}})}));
    const visit=fields(single(section('Plan your visit')),{Arrival:{key:'arrival',...T},Accessibility:{key:'accessibility',...T},Parking:{key:'parking',...T},Payments:{key:'payments',...T},'For families':{key:'family',...T},'Street address':{key:'streetAddress',...O},Directions:{key:'directionsUrl',read:optionalUrl,optional:true}});
    return {...common,slug:meta.slug,event:{...event,visit,activities},volunteerLink};
  }
  if(audience==='volunteers'){
    const {eventLink,...event}=fields(single(section('Event details')),{...basics,'General event information':{key:'eventLink',read:linkReader(routes)}});
    const {instructions}=fields(single(section('How to help')),{Instructions:{key:'instructions',...T}});
    const opportunities=entries(section('Ways to help'),(role,block)=>({role,...fields(block,{When:{key:'schedule',...D},About:{key:'description',...T},Places:{key:'places',...N}})}));
    if(opportunities.some(r=>r.places===0))invalid('zero-role');
    return {...common,title:'Volunteer at the market',event,eventLink,volunteering:{instructions,opportunities,openPlaces:opportunities.reduce((n,r)=>n+r.places,0)}};
  }
  if(audience==='homepage'){
    const {timeZone,lunchUrl,eventLink,defaultMonth}=fields(single(section('Community information')),{'Time zone':{key:'timeZone',read:v=>zoneValue(plainText(v))},'Lunch ordering':{key:'lunchUrl',read:v=>linkReader({})(v).href},'Featured event':{key:'eventLink',read:linkReader(routes)},'Calendar month':{key:'defaultMonth',...T}});
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(defaultMonth))invalid('calendar-month');
    const readItem=(title,block)=>{
      const {schedule,agendaText,...rest}=fields(block,{Type:{key:'kind',...T},When:{key:'schedule',read:v=>readDate(v)},Summary:{key:'summary',...T},Details:{key:'details',...O},Location:{key:'location',...O},Agenda:{key:'agendaText',...O},'Next step':{key:'action',read:linkReader(routes,true)}});
      if(!['Event','Meeting','Lunch','Deadline','News'].includes(rest.kind))invalid('item-kind');
      return {title,...rest,...schedule,day:localDay(schedule.start,timeZone),agenda:agendaText.split('\n').filter(Boolean)};
    };
    const calendar=entries(section('Community calendar'),readItem),news=entries(section('News & coming up'),readItem);
    if(calendar.some(i=>i.kind==='News')||news.some(i=>i.kind!=='News'))invalid('item-section');
    return {...common,timeZone,defaultMonth,lunchUrl,eventPath:eventLink.href,calendar,news};
  }
  invalid('audience');
}

export function publicOriginal(blocks){return [{object:'block',type:'synced_block',synced_block:{synced_from:null,children:blocks}}];}

export function validateRelease(content){
  const {homepage:h,visitor:v,volunteers:w}=content,path='/events/'+v.slug;
  if(h.eventPath!==path||v.volunteerLink.href!==path+'/volunteers'||w.eventLink.href!==path)invalid('cross-page-navigation');
  for(const key of ['title','timeZone','dateConfirmed','location'])if(v.event[key]!==w.event[key])invalid('cross-page-event');
  if(JSON.stringify(v.event.schedule)!==JSON.stringify(w.event.schedule)||h.timeZone!==v.event.timeZone)invalid('cross-page-schedule');
  const eventItems=h.calendar.filter(i=>i.kind==='Event');
  if(eventItems.length>1)invalid('cross-page-calendar');
  if(eventItems.length){const e=eventItems[0];if(e.title!==v.event.title||e.start!==v.event.schedule.start||e.end!==v.event.schedule.end||e.summary!==v.event.introduction||e.location!==v.event.location||e.action?.href!==path)invalid('cross-page-calendar');}
  return content;
}
