import 'server-only';
import {cache} from 'react';
import {unstable_cache} from 'next/cache';
import {readRelease} from './notion-release.mjs';
import {NotionReadError} from './notion-reader.mjs';
import {usableCachedContent} from './public-cache-policy.mjs';

export const PUBLIC_CONTENT_TAG='notion-public-release';
export class PublicContentUnavailable extends Error {constructor(){super('Public information is temporarily unavailable.');}}
export function publicConfig(){
  try{
    const config=JSON.parse(process.env.NOTION_PUBLIC_CONFIG);
    if(!config.indexId||!config.snapshotSource||!config.pages?.homepage||!config.pages?.visitor||!config.pages?.volunteers)throw Error();
    return config;
  }catch{throw new PublicContentUnavailable();}
}
const load=unstable_cache(async()=>{
  try{return {...await readRelease({token:process.env.NOTION_READER_TOKEN,config:publicConfig()}),checkedAt:Date.now()};}
  catch(error){
    // Only temporary transport failures may use a bounded previously validated
    // result. Withdrawal, missing access and invalid content replace that result.
    if(error instanceof NotionReadError&&['network','retry-later','api'].includes(error.code))throw error;
    return {unavailable:true,checkedAt:Date.now()};
  }
},['public-notion-contract-v1'],{tags:[PUBLIC_CONTENT_TAG],revalidate:30});

export const getPublicContent=cache(async()=>{
  try{
    const result=await load();
    if(!usableCachedContent(result))throw new PublicContentUnavailable();
    return result.content;
  }catch{throw new PublicContentUnavailable();}
});
