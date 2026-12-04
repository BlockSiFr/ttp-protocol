import { createHash, createPublicKey, sign, verify } from 'node:crypto';

// Experimental inventory evidence profile. This is NOT a TTP execution grant.
// Use platform cryptographic primitives; both signatures are mandatory.
const profile='urn:blocksifr:continuity-inventory:hybrid:0.1';
const algorithms=['ed25519','ml-dsa-65'];
const maxBytes=1024*1024;
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const b64=(v,max)=>{
 if(typeof v!=='string'||v.length>Math.ceil(max/3)*4) throw Error('invalid encoded data');
 const b=Buffer.from(v,'base64');
 if(!b.length||b.length>max||b.toString('base64')!==v) throw Error('invalid encoded data');
 return b;
};
const publicKey=(key,alg)=>{
 const k=key?.type==='public'?key:createPublicKey(key);
 if(k.type!=='public'||k.asymmetricKeyType!==alg) throw Error('incorrect key algorithm');
 return k;
};
const id=k=>createHash('sha384').update(k.export({format:'der',type:'spki'})).digest('hex');
const message=payload=>Buffer.concat([Buffer.from(profile+'\0'),payload]);
export function signContinuityInventory(payload,privateKeys){
 if(!Buffer.isBuffer(payload)||payload.length===0||payload.length>maxBytes) throw Error('invalid inventory bytes');
 const data=message(payload);
 const signatures=algorithms.map(algorithm=>{
  const key=privateKeys?.[algorithm];
  if(key?.type!=='private'||key.asymmetricKeyType!==algorithm) throw Error('required private key unavailable');
  return {algorithm,keyId:id(publicKey(key,algorithm)),value:sign(null,data,key).toString('base64')};
 });
 return {profile,payload:payload.toString('base64'),signatures};
}
export function verifyContinuityInventory(envelope,{pinnedKeys,expectedTenant,expectedChallenge,now=Date.now(),maxAgeMs=300000}={}){
 const rejected=()=>({signatureVerified:false,executionAuthorized:false});
 try{
  if(!object(envelope)||envelope.profile!==profile||!Array.isArray(envelope.signatures)||envelope.signatures.length!==2||
    typeof expectedTenant!=='string'||!expectedTenant||typeof expectedChallenge!=='string'||!expectedChallenge||
    !Number.isFinite(now)||!Number.isFinite(maxAgeMs)||maxAgeMs<=0||maxAgeMs>300000) return rejected();
  const payload=b64(envelope.payload,maxBytes),data=message(payload);
  for(const algorithm of algorithms){
   const matches=envelope.signatures.filter(s=>s?.algorithm===algorithm);
   if(matches.length!==1||!Object.hasOwn(pinnedKeys??{},algorithm)) return rejected();
   const s=matches[0],k=publicKey(pinnedKeys[algorithm],algorithm);
   if(s.keyId!==id(k)||!verify(null,data,k,b64(s.value,4096))) return rejected();
  }
  const claims=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(payload));
  if(!object(claims)||claims.tenant!==expectedTenant||claims.challenge!==expectedChallenge||
    !Number.isSafeInteger(claims.issuedAt)||claims.issuedAt>now||now-claims.issuedAt>maxAgeMs||
    !object(claims.inventory)) return rejected();
  return {signatureVerified:true,executionAuthorized:false,evidenceState:'SIGNED_ASSERTION',claims};
 }catch{return rejected();}
}
