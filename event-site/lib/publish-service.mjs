import 'server-only';
import {createPublisher} from './notion-publisher.mjs';
let active;
export function publisherConfig(){return JSON.parse(process.env.NOTION_PUBLISHER_CONFIG);}
export async function refreshPublicPages({force=false}={}){
  if(active)return active;
  active=(async()=>{
    const publisher=createPublisher({token:process.env.NOTION_MATERIALIZER_TOKEN,readerToken:process.env.NOTION_READER_TOKEN,config:publisherConfig()});
    for(let attempt=0;attempt<3;attempt++){
      const result=await publisher.publish({force});
      if(result.state==='superseded')continue;
      return {state:result.state,revision:result.revision};
    }
    throw Error('Source changed during refresh. Retry required.');
  })();
  try{return await active;}finally{active=null;}
}
