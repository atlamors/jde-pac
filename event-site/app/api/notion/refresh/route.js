import {revalidateTag} from 'next/cache';
import {PUBLIC_CONTENT_TAG} from '../../../../lib/public-content.mjs';
import {equalSecret} from '../../../../lib/notion-webhook.mjs';
import {refreshPublicPages} from '../../../../lib/publish-service.mjs';
export const runtime='nodejs';
export const maxDuration=120;
export async function POST(request){
  if(!equalSecret(request.headers.get('authorization'),`Bearer ${process.env.NOTION_REFRESH_SECRET??''}`)||!process.env.NOTION_REFRESH_SECRET)return new Response(null,{status:401});
  try{
    const result=await refreshPublicPages({force:new URL(request.url).searchParams.get('force')==='true'});
    revalidateTag(PUBLIC_CONTENT_TAG,{expire:0});return Response.json(result);
  }catch{return Response.json({state:'retry-required'},{status:503});}
}
