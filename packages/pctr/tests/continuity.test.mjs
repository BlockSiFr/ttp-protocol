import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateContinuity } from '../src/continuity.mjs';
const edge=(a,b)=>JSON.stringify([a,b]);
const base={action:'read',candidates:[
 {routeId:'legacy',path:['root','legacy','read'],admissible:true},
 {routeId:'modern',path:['root','modern','read'],admissible:true},
 {routeId:'denied',path:['root','denied','read'],admissible:false,rejections:[{code:'DENIED'}]}
]};
base.admissible=base.candidates.slice(0,2);
const inventory=()=>({nodes:{root:[],legacy:['old'],modern:['new'],denied:['new'],read:[]},
 edges:{[edge('root','legacy')]:[],[edge('legacy','read')]:[],[edge('root','modern')]:[],[edge('modern','read')]:[],[edge('root','denied')]:[],[edge('denied','read')]:[]},
 dependencies:{old:{state:'available',algorithms:['Ed25519']},new:{state:'available',algorithms:['ML-DSA-65']}}});
const policy={approvedAlgorithms:['Ed25519','ML-DSA-65'],prohibitedAlgorithms:['Ed25519']};
test('prohibition routes around legacy without issuing authority',()=>{
 const r=evaluateContinuity(base,inventory(),policy);
 assert.equal(r.selected.routeId,'modern');assert.equal(r.executionAuthorized,false);
 assert.equal(r.evidenceState,'MODELED');
});
test('baseline rejection cannot be rehabilitated',()=>{
 const i=inventory();i.dependencies.new.state='unavailable';
 const r=evaluateContinuity(base,i,policy);assert.equal(r.selected,null);
 assert.ok(r.candidates[2].reasons.some(x=>x.code==='BASE_ROUTE_REJECTED'));
});
test('missing edge coverage rejects route',()=>{
 const i=inventory();delete i.edges[edge('root','modern')];
 assert.equal(evaluateContinuity(base,i,policy).selected,null);
});
test('missing node coverage rejects route',()=>{
 const i=inventory();delete i.nodes.modern;
 assert.equal(evaluateContinuity(base,i,policy).selected,null);
});
test('unknown dependency rejects route',()=>{
 const i=inventory();delete i.dependencies.new;
 assert.equal(evaluateContinuity(base,i,policy).selected,null);
});
test('all hybrid primitives must be allowed',()=>{
 const i=inventory();i.dependencies.new.algorithms.push('Ed25519');
 assert.equal(evaluateContinuity(base,i,policy).selected,null);
});
test('unknown algorithm is not permitted',()=>{
 const i=inventory();i.dependencies.new.algorithms=['not-approved'];
 assert.equal(evaluateContinuity(base,i,policy).selected,null);
});
test('preserves original router ranking',()=>{
 const r=evaluateContinuity(base,inventory(),{...policy,prohibitedAlgorithms:[]});
 assert.equal(r.selected.routeId,'legacy');
});
test('missing policy fails closed',()=>assert.throws(()=>evaluateContinuity(base,inventory(),{}),TypeError));
test('empty baseline cannot grant authority',()=>{
 const r=evaluateContinuity({candidates:[],admissible:[]},inventory(),policy);
 assert.equal(r.selected,null);assert.equal(r.executionAuthorized,false);
});
