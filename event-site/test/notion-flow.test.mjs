import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,generateKeyPairSync,privateDecrypt} from 'node:crypto';
import {fixture,id,setText,setChoice,setFlag,hydrate,pageMetadata} from './fixtures.mjs';
import {projectSources,revisionOf,SourceWithdrawn} from '../lib/notion-projection.mjs';
import {writePublicDocument,readPublicDocument,readMetadata,validateRelease,publicOriginal} from '../lib/notion-public-contract.mjs';
import {nativeDate,publicUrl} from '../lib/public-values.mjs';
import {verifySignature,isSourceEvent,encryptedVerification} from '../lib/notion-webhook.mjs';
import {createPublisher} from '../lib/notion-publisher.mjs';
import {usableCachedContent,MAX_STALE_MS} from '../lib/public-cache-policy.mjs';

test('all component fields survive native Notion tables, dates and public page links',()=>{
 const {source,config}=fixture(),content=projectSources(source,config),revision=revisionOf(content),routes={['/events/'+config.slug]:config.pages.visitor,['/events/'+config.slug+'/volunteers']:config.pages.volunteers},decoded={};
 for(const [key,audience] of [['homepage','homepage'],['visitor','visitors'],['volunteers','volunteers']]){
  const page=pageMetadata(audience,revision),blocks=publicOriginal(writePublicDocument(audience,content[key],routes)).map(hydrate);
  decoded[key]=readPublicDocument({page,blocks},{audience,revision,routes});
 }
 assert.deepEqual(validateRelease(decoded),content);
 assert.equal(JSON.stringify(decoded).includes('PRIVATE-'),false);
 assert.equal(decoded.visitor.event.activities[0].vendors[0].website,'https://example.org/');
 assert.equal(decoded.visitor.event.visit.directionsUrl,null);
});
test('selection excludes nonpublic, nonconfirmed, cross-event and assigned rows',()=>{
 const {source,config}=fixture();
 const vendor=structuredClone(source.vendors[0]);vendor.id=id(8);setFlag(vendor,'Show publicly',false);source.vendors.push(vendor);
 const other=structuredClone(source.shifts[0]);other.id=id(9);other.properties.Event.relation=[{id:id(99)}];source.shifts.push(other);
 const assigned=structuredClone(source.shifts[0]);assigned.id=id(10);setChoice(assigned,'Status','Confirmed');source.shifts.push(assigned);
 const result=projectSources(source,config);
 assert.equal(result.visitor.event.activities[0].vendors.length,1);assert.equal(result.volunteers.volunteering.openPlaces,1);
 setChoice(source.activities[0],'Status','Planning');assert.equal(projectSources(source,config).visitor.event.activities.length,0);
});
test('zero openings keeps instructions, an absent vendor URL stays absent, and internal edits do not change revision',()=>{
 const {source,config}=fixture(),before=revisionOf(projectSources(source,config));
 setText(source.event,'Private','A different private value');assert.equal(revisionOf(projectSources(source,config)),before);
 setChoice(source.shifts[0],'Status','Confirmed');source.vendors[0].properties['Vendor website'].url=null;
 const result=projectSources(source,config);assert.equal(result.volunteers.volunteering.openPlaces,0);assert.ok(result.volunteers.volunteering.instructions);assert.equal(result.visitor.event.activities[0].vendors[0].website,undefined);
});
test('invalid required data, truncated relations, cancellation and real content fail closed',()=>{
 for(const change of [s=>setText(s.event,'Public title',''),s=>{s.vendors[0].properties.Event.has_more=true;},s=>{s.vendors[0].properties['Vendor website'].url='http://example.org';}]){
  const {source,config}=fixture();change(source);assert.throws(()=>projectSources(source,config));
 }
 const {source,config}=fixture();setChoice(source.event,'Status','Cancelled');assert.throws(()=>projectSources(source,config),SourceWithdrawn);
 setChoice(source.event,'Status','Planning');setFlag(source.event,'Sample',false);assert.throws(()=>projectSources(source,config),SourceWithdrawn);
});
test('publication checks bind the exact preview revision and reject approved/real/withdrawn states',()=>{
 const revision='a'.repeat(24),page=pageMetadata('visitors',revision);
 assert.equal(readMetadata(page,{audience:'visitors',revision}).revision,revision);
 assert.throws(()=>readMetadata(page,{audience:'visitors',revision:'b'.repeat(24)}));
 for(const state of ['Approved','Withdrawn']){setChoice(page,'Publication',state);assert.throws(()=>readMetadata(page,{audience:'visitors',revision}));}
 setChoice(page,'Publication','Preview');setFlag(page,'Sample',false);assert.throws(()=>readMetadata(page));
});
test('named-zone times never inherit server timezone and reject DST ambiguity',()=>{
 assert.equal(nativeDate({start:'2030-01-04T16:00:00',end:null,time_zone:'America/Los_Angeles'}).start,'2030-01-05T00:00:00.000Z');
 assert.throws(()=>nativeDate({start:'2026-11-01T01:30:00',end:null,time_zone:'America/Los_Angeles'}));
 assert.throws(()=>nativeDate({start:'2026-03-08T02:30:00',end:null,time_zone:'America/Los_Angeles'}));
 assert.equal(nativeDate({start:'2030-01-04',end:null,time_zone:null}).allDay,true);
});
test('public links exclude credentials, private Notion pages and unsafe schemes',()=>{
 for(const url of ['javascript:alert(1)','https://app.notion.com/p/private','https://example.org/?token=abc','https://user:pw@example.org','https://127.0.0.1','//example.org'])assert.throws(()=>publicUrl(url));
 assert.equal(publicUrl('/events/sample-fair/volunteers'),'/events/sample-fair/volunteers');
});
test('webhook signatures use exact bytes, tolerate retries, and reject tampering',()=>{
 const raw=JSON.stringify({id:id(42),type:'page.properties_updated'}),secret='generated-test-key';
 const signature='sha256='+createHmac('sha256',secret).update(raw).digest('hex');
 assert.ok(verifySignature(raw,signature,secret));assert.ok(verifySignature(raw,signature,secret));
 assert.equal(verifySignature(raw+' ',signature,secret),false);assert.equal(verifySignature(raw,signature,'wrong'),false);assert.equal(verifySignature(raw,'sha256=short',secret),false);
 const {config}=fixture();assert.equal(isSourceEvent({entity:{id:id(2)},data:{parent:{id:config.sources.activities}}},config),true);
 assert.equal(isSourceEvent({entity:{id:id(100)},data:{parent:{id:config.snapshotSource}}},config),false);
});
test('setup challenge is encrypted for the local maintainer and expires',()=>{
 const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
 const key=Buffer.from(publicKey.export({type:'spki',format:'pem'})).toString('base64'),token='generated-verification-value';
 const encrypted=encryptedVerification({verification_token:token},key,'2030-01-02',Date.parse('2030-01-01'));
 assert.ok(encrypted&&!encrypted.includes(token));assert.equal(privateDecrypt({key:privateKey,oaepHash:'sha256'},Buffer.from(encrypted,'base64')).toString(),token);
 assert.equal(encryptedVerification({verification_token:token},key,'2030-01-01',Date.parse('2030-01-02')),null);
});
test('partial candidate writes cannot change the active release',async()=>{
 const {config,source}=fixture();let creations=0,activations=0;
 const output={object:'page',parent:{data_source_id:config.snapshotSource},properties:{Publication:{select:{name:'Preview'}},Sample:{checkbox:true}},last_edited_time:'2030-01-01'};
 const fetchImpl=async(url,options)=>{
  const path=new URL(url).pathname,method=options.method;
  if(method==='PATCH'){activations++;return Response.json(output);}
  if(method==='POST'&&path.endsWith('/pages')){creations++;return creations<3?Response.json({...output,id:id(200+creations)}):new Response(null,{status:400});}
  if(path.includes('/query')){
   const src=Object.entries(config.sources).find(([,value])=>path.includes(value))?.[0];
   return Response.json({object:'list',results:src?source[src]:[],has_more:false,next_cursor:null});
  }
  if(path.endsWith(config.eventId))return Response.json(source.event);
  return Response.json(output);
 };
 const publisher=createPublisher({token:'test',readerToken:'reader',config,fetchImpl,sleep:async()=>{}});
 await assert.rejects(()=>publisher.publish());assert.equal(creations,3);assert.equal(activations,0);
});
test('empty calendar/news sections and zero-opening pages remain decodable',()=>{
 const {source,config}=fixture();source.shifts=[];
 const content=projectSources(source,config);content.homepage.calendar=[];content.homepage.news=[];
 const revision=revisionOf(content),routes={['/events/'+config.slug]:config.pages.visitor,['/events/'+config.slug+'/volunteers']:config.pages.volunteers};
 for(const [key,audience] of [['homepage','homepage'],['volunteers','volunteers']]){
  const page=pageMetadata(audience,revision),blocks=publicOriginal(writePublicDocument(audience,content[key],routes)).map(hydrate);
  assert.deepEqual(readPublicDocument({page,blocks},{audience,revision,routes}),content[key]);
 }
});
test('temporary stale content expires, and withdrawn/unavailable content cannot revive it',()=>{
 const valid={content:{homepage:{}},checkedAt:1000};
 assert.equal(usableCachedContent(valid,1000+MAX_STALE_MS),true);
 assert.equal(usableCachedContent(valid,1001+MAX_STALE_MS),false);
 assert.equal(usableCachedContent({...valid,unavailable:true},1001),false);
 assert.equal(usableCachedContent(null,1001),false);
 assert.equal(usableCachedContent(valid,999),false);
});
