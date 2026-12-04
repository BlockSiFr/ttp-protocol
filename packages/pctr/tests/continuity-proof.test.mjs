import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {signContinuityInventory,verifyContinuityInventory} from '../src/continuity-proof.mjs';
// Legacy Node 18/20 compatibility is retained for planning. The mandatory Node 24
// CI invocation sets REQUIRE_PQC=1 so unavailable primitives fail the dedicated gate.
const supported=(()=>{try{generateKeyPairSync('ml-dsa-65');return true;}catch{return false;}})();
test('PQC provider is available when required',()=>{if(process.env.REQUIRE_PQC==='1')assert.ok(supported);});
test('mandatory hybrid proof and negative cases',{skip:!supported},()=>{
 const a=generateKeyPairSync('ed25519'), b=generateKeyPairSync('ml-dsa-65');
 const now=1700000000000;
 const claims={tenant:'tenant-a',challenge:'unique-challenge',issuedAt:now,inventory:{}};
 const payload=Buffer.from(JSON.stringify(claims));
 const env=signContinuityInventory(payload,{'ed25519':a.privateKey,'ml-dsa-65':b.privateKey});
 const opts={pinnedKeys:{'ed25519':a.publicKey,'ml-dsa-65':b.publicKey},expectedTenant:claims.tenant,expectedChallenge:claims.challenge,now};
 const check=(e=env,o=opts)=>verifyContinuityInventory(e,o);
 assert.equal(check().signatureVerified,true);
 assert.equal(check().executionAuthorized,false);
 assert.equal(check().evidenceState,'SIGNED_ASSERTION');
 assert.equal(check({...env,signatures:[env.signatures[0]]}).signatureVerified,false);
 assert.equal(check({...env,signatures:[env.signatures[0],env.signatures[0]]}).signatureVerified,false);
 assert.equal(check({...env,payload:Buffer.from('{}').toString('base64')}).signatureVerified,false);
 assert.equal(check(env,{...opts,expectedTenant:'other'}).signatureVerified,false);
 assert.equal(check(env,{...opts,expectedChallenge:'other'}).signatureVerified,false);
 assert.equal(check(env,{...opts,now:now+300001}).signatureVerified,false);
 assert.equal(check(env,{...opts,now:now-1}).signatureVerified,false);
 assert.equal(check(env,{...opts,pinnedKeys:{}}).signatureVerified,false);
 assert.equal(check(env,{...opts,pinnedKeys:{...opts.pinnedKeys,'ml-dsa-65':generateKeyPairSync('ml-dsa-65').publicKey}}).signatureVerified,false);
 assert.equal(check({...env,signatures:env.signatures.map(s=>({...s,value:'AA=='}))}).signatureVerified,false);
 assert.equal(check({...env,profile:'other'}).signatureVerified,false);
 assert.throws(()=>signContinuityInventory(payload,{'ed25519':a.privateKey}));
});
