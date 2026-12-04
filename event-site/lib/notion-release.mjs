import {createPublicNotionReader,notionId} from './notion-reader.mjs';
import {readMetadata,readPublicDocument,validateRelease} from './notion-public-contract.mjs';
import {revisionOf} from './notion-projection.mjs';
import {invalid} from './public-values.mjs';

export async function readRelease({token,config,fetchImpl=fetch}){
  const base=createPublicNotionReader({token,pageIds:[config.indexId,...Object.values(config.pages)],fetchImpl});
  const index=await base.page(config.indexId),{revision}=readMetadata(index,{audience:'release'});
  const mentions=index.properties['Active pages']?.rich_text;
  if(!Array.isArray(mentions)||mentions.length!==3||mentions.some(p=>p.type!=='mention'||p.mention?.type!=='page'))invalid('active-pages');
  const ids=mentions.map(m=>notionId(m.mention.page.id));if(new Set(ids).size!==3)invalid('active-pages');
  const entries={};
  for(const [key,id] of Object.entries(config.pages)){
    const page=await base.page(id);entries[key]=page;
    if(page.properties.Publication?.select?.name!=='Preview'||page.properties.Sample?.checkbox!==true)invalid('withdrawn');
  }
  const entrySlug=entries.visitor.properties.Slug?.rich_text?.map(p=>p.text?.content??'').join('');
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entrySlug??''))invalid('slug');
  const path='/events/'+entrySlug,routes={[path]:config.pages.visitor,[path+'/volunteers']:config.pages.volunteers};
  const reader=createPublicNotionReader({token,pageIds:ids,fetchImpl}),content={};
  for(const [i,key,audience] of [[0,'homepage','homepage'],[1,'visitor','visitors'],[2,'volunteers','volunteers']]){
    const document=await reader.document(ids[i]);
    if(notionId(document.page.parent?.data_source_id)!==notionId(config.snapshotSource))invalid('public-parent');
    content[key]=readPublicDocument(document,{audience,revision,routes});
  }
  validateRelease(content);if(revisionOf(content)!==revision)invalid('public-revision-changed');
  const after=await base.page(config.indexId);
  if(JSON.stringify(after.properties)!==JSON.stringify(index.properties)||after.last_edited_time!==index.last_edited_time)invalid('selection-changed');
  for(const [key,id] of Object.entries(config.pages)){
    const page=await base.page(id);
    if(page.last_edited_time!==entries[key].last_edited_time||JSON.stringify(page.properties)!==JSON.stringify(entries[key].properties))invalid('selection-changed');
  }
  // Only component fields cross this boundary. IDs and page properties stay here.
  content.homepage.calendar=content.homepage.calendar.map((item,i)=>({...item,id:'calendar-'+i}));
  content.homepage.news=content.homepage.news.map((item,i)=>({...item,id:'news-'+i}));
  return {revision,content};
}
