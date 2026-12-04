import test from 'node:test';
import assert from 'node:assert/strict';
import {createPublicNotionReader} from '../lib/notion-reader.mjs';
import {dateCell, readEventProof} from '../lib/notion-public-tables.mjs';

// Test inputs are generated here; no PAC records or credentials are fixtures.
const id = n => n.toString(16).padStart(32, '0');
const rt = value => [{type:'text', text:{content:value}}];
const date = (start, end = null) => [{type:'mention', mention:{type:'date', date:{start,end,time_zone:null}}}];
const row = (name, value) => ({type:'table_row', table_row:{cells:[rt(name), value]}, children:[]});
const proof = () => ({
  page:{properties:{Name:{type:'title',title:rt('Generated test '+id(1))}}},
  blocks:[
    {type:'heading_2',heading_2:{rich_text:rt('Event details')}},
    {type:'table',table:{table_width:2,has_column_header:true},children:[
      row('Detail',rt('Information')),
      row('When',date('2030-01-02T16:00:00-08:00','2030-01-02T17:00:00-08:00')),
      row('Location',rt('Room '+id(2))),
    ]},
  ],
});
const response = (body,status=200,headers={}) => new Response(JSON.stringify(body),{status,headers});
const page = () => ({object:'page',id:id(1),last_edited_time:'2030-01-01T00:00:00.000Z',properties:{}});

test('public table retains native date ranges and handles an absent optional field',()=>{
  const result = readEventProof(proof());
  assert.equal(result.schedule.start,'2030-01-02T16:00:00-08:00');
  assert.equal(result.schedule.end,'2030-01-02T17:00:00-08:00');
  assert.equal(result.entry,null);
});

test('decoder changes when the actual page changes; unselected fields are excluded',()=>{
  const input=proof();
  const first=readEventProof(input);
  input.blocks[1].children[2]=row('Location',rt('Changed '+id(3)));
  input.blocks[1].children.push(row('Internal notes',rt('Private marker '+id(4))));
  const second=readEventProof(input);
  assert.notEqual(first.location,second.location);
  assert.ok(!JSON.stringify(second).includes('Private marker'));
  assert.deepEqual(Object.keys(second).sort(),['entry','location','schedule','title']);
});

test('ambiguous prose dates, impossible dates and duplicate required rows fail',()=>{
  assert.throws(()=>dateCell(rt('4–5 pm')));
  assert.throws(()=>dateCell(date('2030-02-30')));
  assert.throws(()=>dateCell(date('2030-01-02T16:00:00')));
  const input=proof(); input.blocks[1].children.push(row('Location',rt('duplicate')));
  assert.throws(()=>readEventProof(input), /duplicate-field/);
});

test('Notion named-zone dates preserve the timezone without using server-local time',()=>{
  const value=date('2030-01-02T16:00:00','2030-01-02T17:00:00');
  value[0].mention.date.time_zone='America/Los_Angeles';
  assert.equal(dateCell(value).timeZone,'America/Los_Angeles');
  assert.equal(dateCell(value).start,'2030-01-02T16:00:00');
  value[0].mention.date.time_zone='not-a-timezone';
  assert.throws(()=>dateCell(value),/time-zone/);
});

test('reader exhausts pagination and recursively reads native tables',async()=>{
  const calls=[];
  const reader=createPublicNotionReader({token:'test-value',pageIds:[id(1)],fetchImpl:async(url,options)=>{
    calls.push(url);
    assert.equal(options.cache,'no-store');
    assert.equal(options.redirect,'error');
    if(url.includes('/pages/')) return response(page());
    if(url.includes(`/blocks/${id(2)}/`)) return response({object:'list',results:[{object:'block',id:id(3),type:'table_row',has_children:false}],has_more:false,next_cursor:null});
    if(url.includes('start_cursor=')) return response({object:'list',results:[],has_more:false,next_cursor:null});
    return response({object:'list',results:[{object:'block',id:id(2),type:'table',has_children:true}],has_more:true,next_cursor:'next-page'});
  }});
  const result=await reader.document(id(1));
  assert.equal(result.blocks[0].children.length,1);
  assert.equal(calls.filter(url=>url.includes('/pages/')).length,2);
  assert.equal(calls.filter(url=>url.includes('start_cursor=')).length,1);
});

test('page outside the configured public outputs is denied without a request',async()=>{
  let called=false;
  const reader=createPublicNotionReader({token:'test-value',pageIds:[id(1)],fetchImpl:async()=>{called=true;}});
  await assert.rejects(reader.document(id(99)),/unapproved-page/);
  assert.equal(called,false);
});

test('incomplete pages and concurrent edits are never accepted as empty/complete content',async()=>{
  const partial=createPublicNotionReader({token:'test-value',pageIds:[id(1)],fetchImpl:async url=>url.includes('/pages/')?response(page()):response({object:'list',results:[],has_more:true,next_cursor:null})});
  await assert.rejects(partial.document(id(1)),/incomplete/);
  let reads=0;
  const changed=createPublicNotionReader({token:'test-value',pageIds:[id(1)],fetchImpl:async url=>url.includes('/pages/')?response({...page(),last_edited_time:String(++reads)}):response({object:'list',results:[],has_more:false})});
  await assert.rejects(changed.document(id(1)),/changed-during-read/);
});

test('transport errors cannot echo credentials or private response bodies',async()=>{
  const secret='DO-NOT-PRINT-'+id(7);
  const reader=createPublicNotionReader({token:secret,pageIds:[id(1)],fetchImpl:async()=>response({message:secret,private:'internal record'},403)});
  await assert.rejects(reader.document(id(1)),error=>error.code==='access' && !String(error).includes(secret) && !String(error).includes('internal record'));
});

test('rate limits retry only within the bounded delay; deleted pages never load children',async()=>{
  let attempts=0;
  const reader=createPublicNotionReader({token:'test-value',pageIds:[id(1)],sleep:async()=>{},fetchImpl:async()=>++attempts===1?response({},429,{'retry-after':'0'}):response(page())});
  await reader.page(id(1)); assert.equal(attempts,2);
  const withdrawn=createPublicNotionReader({token:'test-value',pageIds:[id(1)],fetchImpl:async()=>response({...page(),in_trash:true})});
  await assert.rejects(withdrawn.document(id(1)),/withdrawn/);
});
