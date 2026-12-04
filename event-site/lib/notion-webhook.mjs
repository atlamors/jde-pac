import {createHmac,timingSafeEqual,publicEncrypt} from 'node:crypto';
export function equalSecret(actual,expected){
  if(typeof actual!=='string'||typeof expected!=='string'||!expected)return false;
  const a=Buffer.from(actual),b=Buffer.from(expected);return a.length===b.length&&timingSafeEqual(a,b);
}
export function verifySignature(raw,signature,secret){
  if(!secret||typeof signature!=='string'||!/^sha256=[a-f0-9]{64}$/.test(signature))return false;
  return equalSecret(signature,'sha256='+createHmac('sha256',secret).update(raw).digest('hex'));
}
export function encryptedVerification(body,key,expires,now=Date.now()){
  if(!key||!Number.isFinite(Date.parse(expires))||now>Date.parse(expires)||Object.keys(body).length!==1||typeof body.verification_token!=='string'||body.verification_token.length>200)return null;
  // Only the maintainer's local private key can recover this short-lived setup
  // message. Plaintext verification tokens are never logged or returned.
  return publicEncrypt({key:Buffer.from(key,'base64').toString('utf8'),oaepHash:'sha256'},Buffer.from(body.verification_token)).toString('base64');
}
const id=value=>typeof value==='string'?value.replaceAll('-','').toLowerCase():'';
export function isSourceEvent(event,config){
  const entity=id(event.entity?.id),parent=id(event.data?.parent?.id);
  if(entity===id(config.indexId)||Object.values(config.pages).some(p=>id(p)===entity)||[config.snapshotSource,config.snapshotDatabase].filter(Boolean).some(p=>id(p)===entity||id(p)===parent))return false;
  const sources=[...Object.values(config.sources),...Object.values(config.sourceDatabases??{})].map(id);
  return entity===id(config.eventId)||sources.includes(entity)||sources.includes(parent);
}
