import {revalidateTag} from 'next/cache';
import {PUBLIC_CONTENT_TAG} from '../../../../../lib/public-content.mjs';
import {verifySignature,encryptedVerification,isSourceEvent} from '../../../../../lib/notion-webhook.mjs';
import {refreshPublicPages,publisherConfig} from '../../../../../lib/publish-service.mjs';
export const runtime='nodejs';
export const maxDuration=120;
export async function POST(request,{params}){
  const {kind}=await params;if(!['source','public'].includes(kind))return new Response(null,{status:404});
  if(Number(request.headers.get('content-length'))>65536)return new Response(null,{status:413});
  const raw=await request.text();if(Buffer.byteLength(raw)>65536)return new Response(null,{status:413});
  let event;try{event=JSON.parse(raw);}catch{return new Response(null,{status:400});}
  const secret=process.env[kind==='source'?'NOTION_SOURCE_WEBHOOK_SECRET':'NOTION_PUBLIC_WEBHOOK_SECRET'];
  if(!secret){
    const encrypted=encryptedVerification(event,process.env.NOTION_SETUP_PUBLIC_KEY,process.env.NOTION_SETUP_EXPIRES);
    if(!encrypted)return new Response(null,{status:503});
    console.info('notion-verification-encrypted',kind,encrypted);
    return new Response(null,{status:200});
  }
  if(!verifySignature(raw,request.headers.get('x-notion-signature'),secret))return new Response(null,{status:401});
  if(!event.entity?.id||!event.type)return new Response(null,{status:400});
  try{
    if(kind==='public'){
      revalidateTag(PUBLIC_CONTENT_TAG,{expire:0});
      return Response.json({state:'invalidated'});
    }
    if(!isSourceEvent(event,publisherConfig()))return Response.json({state:'ignored'});
    const result=await refreshPublicPages();
    revalidateTag(PUBLIC_CONTENT_TAG,{expire:0});
    console.info('notion-refresh',result.state,result.revision??'');
    return Response.json(result);
  }catch(error){
    console.error('notion-refresh-failed',/^[a-z-]+$/.test(error.code??'')?error.code:'unavailable');
    return Response.json({state:'retry-required'},{status:503});
  }
}
