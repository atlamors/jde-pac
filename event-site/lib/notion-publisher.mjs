import {NotionReadError,notionId,createPublicNotionReader} from './notion-reader.mjs';
import {SOURCE_FIELDS,propertyQuery} from './notion-source-fields.mjs';
import {projectSources,revisionOf,SourceWithdrawn} from './notion-projection.mjs';
import {writePublicDocument,readPublicDocument,validateRelease,CONTRACT_VERSION,readMetadata,publicOriginal} from './notion-public-contract.mjs';
import {rich,invalid} from './public-values.mjs';

// This transport is used only by the protected publisher route. The public
// website reader imports its own GET-only transport and a different credential.
export function createPublisher({token,readerToken,config,fetchImpl=fetch,sleep=ms=>new Promise(r=>setTimeout(r,ms))}){
  const sourceIds=new Set(Object.values(config.sources).map(notionId));
  const outputIds=new Set([config.indexId,...Object.values(config.pages)].filter(Boolean).map(notionId));
  let lastRequest=0;
  async function api(method,path,body){
    for(let attempt=0;attempt<3;attempt++){
      const delay=340-(Date.now()-lastRequest);if(delay>0)await sleep(delay);lastRequest=Date.now();
      let response;
      try{response=await fetchImpl('https://api.notion.com/v1/'+path,{method,cache:'no-store',redirect:'error',headers:{Authorization:`Bearer ${token}`,'Notion-Version':'2026-12-01','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000)});}catch{
        // Never blindly repeat an ambiguous POST creation.
        if(method==='POST'&&!path.includes('/query'))throw new NotionReadError('write-uncertain');
        if(attempt<2){await sleep(500*2**attempt);continue;}throw new NotionReadError('network');
      }
      if(!response.ok){
        if((response.status===429||response.status>=500)&&attempt<2){const wait=Number(response.headers.get('retry-after'))||1;if(wait>4)throw new NotionReadError('retry-later',response.status);if(method==='POST'&&!path.includes('/query')&&response.status>=500)throw new NotionReadError('write-uncertain');await sleep(wait*1000);continue;}
        throw new NotionReadError(response.status===404?'missing':'publisher-api',response.status);
      }
      return response.json();
    }
  }
  async function query(source,filter,fields){
    if(!sourceIds.has(notionId(source)))invalid('source-allowlist');
    const rows=[],cursors=new Set();let cursor;
    do{
      const data=await api('POST',`data_sources/${notionId(source)}/query?${propertyQuery(fields)}`,{filter,page_size:100,...(cursor?{start_cursor:cursor}:{})});
      if(data.object!=='list'||!Array.isArray(data.results)||typeof data.has_more!=='boolean')invalid('source-incomplete');
      for(const row of data.results){if(notionId(row.parent?.data_source_id)!==notionId(source))invalid('source-parent');rows.push(row);}
      if(rows.length>1000)invalid('source-size');
      if(!data.has_more)break;cursor=data.next_cursor;
      if(!cursor||cursors.has(cursor))invalid('source-incomplete');cursors.add(cursor);
    }while(cursor);
    if(new Set(rows.map(r=>r.id)).size!==rows.length)invalid('source-duplicates');
    return rows;
  }
  async function sources(){
    let event;try{event=await api('GET',`pages/${notionId(config.eventId)}?${propertyQuery(SOURCE_FIELDS.events)}`);}catch(error){if(error.status===404)throw new SourceWithdrawn();throw error;}
    if(notionId(event.parent?.data_source_id)!==notionId(config.sources.events))invalid('event-parent');
    const source={event};
    for(const key of ['activities','vendors','shifts','meetings','notices']){
      const and=[{property:'Sample',checkbox:{equals:true}}];
      if(['activities','vendors','shifts'].includes(key))and.push({property:'Event',relation:{contains:config.eventId}});
      else and.push({property:'Website preview',checkbox:{equals:true}});
      source[key]=await query(config.sources[key],{and},SOURCE_FIELDS[key]);
    }
    return source;
  }
  async function update(id,properties){
    if(!outputIds.has(notionId(id)))invalid('output-allowlist');
    return api('PATCH','pages/'+notionId(id),{properties});
  }
  async function outputPage(id){
    if(!outputIds.has(notionId(id)))invalid('output-allowlist');
    const page=await api('GET','pages/'+notionId(id));
    if(notionId(page.parent?.data_source_id)!==notionId(config.snapshotSource))invalid('output-parent');
    return page;
  }
  async function candidates(revision){
    const result={},cursors=new Set();let cursor;
    do{
      const data=await api('POST',`data_sources/${notionId(config.snapshotSource)}/query?${propertyQuery(['Audience','Revision','Schema','Sample','Publication'])}`,{filter:{and:[{property:'Revision',rich_text:{equals:revision}},{property:'Sample',checkbox:{equals:true}},{property:'Publication',select:{equals:'Preview'}}]},sorts:[{timestamp:'created_time',direction:'descending'}],page_size:100,...(cursor?{start_cursor:cursor}:{})});
      if(data.object!=='list'||!Array.isArray(data.results))invalid('candidate-query');
      for(const page of data.results){
        const audience=page.properties.Audience?.select?.name,key=audience==='visitors'?'visitor':audience;
        if(['homepage','visitor','volunteers'].includes(key)&&page.properties.Schema?.number===CONTRACT_VERSION&&!result[key]){result[key]=page.id;outputIds.add(notionId(page.id));}
      }
      if(!data.has_more)break;cursor=data.next_cursor;if(!cursor||cursors.has(cursor))invalid('candidate-query');cursors.add(cursor);
    }while(cursor);
    return result;
  }
  async function updateEntry(id,originalBlock,revision){
    if(!outputIds.has(notionId(id)))invalid('output-allowlist');
    const old=[],cursors=new Set();let cursor;
    do{
      const data=await api('GET',`blocks/${notionId(id)}/children?page_size=100${cursor?'&start_cursor='+encodeURIComponent(cursor):''}`);
      if(data.object!=='list'||!Array.isArray(data.results))invalid('entry-incomplete');
      if(data.results.some(b=>['child_page','child_database'].includes(b.type)))invalid('entry-child-content');
      old.push(...data.results);
      if(!data.has_more)break;cursor=data.next_cursor;if(!cursor||cursors.has(cursor))invalid('entry-incomplete');cursors.add(cursor);
    }while(cursor);
    if(old.length===1&&old[0].type==='synced_block'&&notionId(old[0].synced_block?.synced_from?.block_id??'')===notionId(originalBlock))return;
    await api('PATCH',`blocks/${notionId(id)}/children`,{children:[{object:'block',type:'synced_block',synced_block:{synced_from:{type:'block_id',block_id:originalBlock}}}]});
    // Archive only generated content read from this allowlisted destination.
    // Append first so an interrupted update never leaves an empty public page.
    for(const block of old)await api('DELETE','blocks/'+notionId(block.id));
    await update(id,{Revision:{rich_text:rich(revision)},Generated:{date:{start:new Date().toISOString()}}});
  }
  async function publish({force=false}={}){
    const index=await outputPage(config.indexId);
    if(index.properties.Publication?.select?.name!=='Preview'||index.properties.Sample?.checkbox!==true)return {state:'withdrawn'};
    // Stable audience destinations are explicit withdrawal controls.
    for(const id of Object.values(config.pages)){
      const page=await outputPage(id);
      if(page.in_trash||page.is_archived||page.archived||page.properties.Publication?.select?.name!=='Preview'||page.properties.Sample?.checkbox!==true)return {state:'withdrawn'};
    }
    let content;
    try{content=validateRelease(projectSources(await sources(),config));}catch(error){
      if(error instanceof SourceWithdrawn){await update(config.indexId,{Publication:{select:{name:'Withdrawn'}}});return {state:'withdrawn'};}throw error;
    }
    const revision=revisionOf(content);
    const oldRevision=index.properties.Revision?.rich_text?.map(t=>t.plain_text??t.text?.content??'').join('');
    if(oldRevision===revision&&!force){
      const active=index.properties['Active pages']?.rich_text;
      if(!Array.isArray(active)||active.length!==3)invalid('active-pages');
      for(const [i,key] of ['homepage','visitor','volunteers'].entries()){
        const id=active[i].mention?.page?.id;if(!id)invalid('active-pages');outputIds.add(notionId(id));
        readMetadata(await outputPage(id),{audience:key==='visitor'?'visitors':key,revision});
        const root=await api('GET',`blocks/${notionId(id)}/children?page_size=100`);
        if(root.has_more||root.results?.length!==1||root.results[0].type!=='synced_block'||root.results[0].synced_block?.synced_from!==null)invalid('candidate-original');
        await updateEntry(config.pages[key],root.results[0].id,revision);
      }
      return {state:'unchanged',revision};
    }
    const path='/events/'+config.slug,routes={[path]:config.pages.visitor,[path+'/volunteers']:config.pages.volunteers};
    const pages=force?{}:await candidates(revision);
    // New candidates are immutable. The one atomic index update below selects
    // all three at once; failures here leave the previous selection untouched.
    for(const [key,audience] of [['homepage','homepage'],['visitor','visitors'],['volunteers','volunteers']]){
      if(pages[key])continue;
      const page=await api('POST','pages',{parent:{type:'data_source_id',data_source_id:config.snapshotSource},properties:{Name:{title:rich(`${key==='homepage'?'Community homepage':key==='visitor'?content.visitor.event.title:content.volunteers.title} · ${revision.slice(0,6)}`)},Slug:{rich_text:rich(key==='homepage'?'home':key==='visitor'?config.slug:config.slug+'/volunteers')},Publication:{select:{name:'Preview'}},Sample:{checkbox:true},Revision:{rich_text:rich(revision)},Schema:{number:CONTRACT_VERSION},Audience:{select:{name:audience}},Generated:{date:{start:new Date().toISOString()}}},children:publicOriginal(writePublicDocument(audience,content[key],routes))});
      if(page.object!=='page'||notionId(page.parent?.data_source_id)!==notionId(config.snapshotSource))invalid('candidate-page');
      pages[key]=page.id;outputIds.add(notionId(page.id));
    }
    const reader=createPublicNotionReader({token:readerToken,pageIds:Object.values(pages),fetchImpl,sleep});
    const decoded={},originals={};
    for(const [key,audience] of [['homepage','homepage'],['visitor','visitors'],['volunteers','volunteers']]){
      const document=await reader.document(pages[key]);
      decoded[key]=readPublicDocument(document,{audience,revision,routes});
      if(document.blocks.length!==1||document.blocks[0].type!=='synced_block'||document.blocks[0].synced_block?.synced_from!==null)invalid('candidate-original');
      originals[key]=document.blocks[0].id;
    }
    validateRelease(decoded);
    if(revisionOf(decoded)!==revision)invalid('readback-mismatch');
    for(const key of ['homepage','visitor','volunteers'])await updateEntry(config.pages[key],originals[key],revision);
    // Delayed/out-of-order notifications always re-read current sources. Abort
    // if source facts or the active selection changed during this candidate.
    if(revisionOf(validateRelease(projectSources(await sources(),config)))!==revision)return {state:'superseded'};
    const current=await outputPage(config.indexId);
    if(current.last_edited_time!==index.last_edited_time||JSON.stringify(current.properties)!==JSON.stringify(index.properties))return {state:'superseded'};
    await update(config.indexId,{Revision:{rich_text:rich(revision)},'Active pages':{rich_text:['homepage','visitor','volunteers'].map(key=>({type:'mention',mention:{type:'page',page:{id:pages[key]}}}))},Generated:{date:{start:new Date().toISOString()}},Schema:{number:CONTRACT_VERSION},Audience:{select:{name:'release'}},Sample:{checkbox:true},Publication:{select:{name:'Preview'}}});
    const activated=await outputPage(config.indexId);readMetadata(activated,{audience:'release',revision});
    return {state:'published',revision,pages};
  }
  return Object.freeze({sources,publish});
}
