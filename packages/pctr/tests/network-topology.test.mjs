import test from 'node:test';
import assert from 'node:assert/strict';
import { enumerateNetworkPaths } from '../src/network-topology.mjs';

const topo = { nodes: [{id:'a'},{id:'b'},{id:'c'},{id:'d'}], edges:[
 {from:'a',to:'b',status:'verified',id:'ab'}, {from:'b',to:'d',status:'verified',id:'bd'},
 {from:'a',to:'c',status:'observed',id:'ac'}, {from:'c',to:'d',status:'declared',id:'cd'}
] };

test('enumerates alternate candidate routes and evidence quality',()=>{
 const r=enumerateNetworkPaths(topo,{source:'a',destination:'d'});
 assert.equal(r.paths.length,2); assert.deepEqual(r.paths.map(p=>p.hops),[2,2]);
 assert.equal(r.paths[0].evidenceQuality,'VERIFIED_EDGE_DECLARATIONS');
 assert.equal(r.paths[1].evidenceQuality,'PARTIALLY_SUPPORTED');
});
test('bounded path enumeration flags truncation',()=>{
 const r=enumerateNetworkPaths(topo,{source:'a',destination:'d',maxPaths:1});
 assert.equal(r.paths.length,1); assert.equal(r.truncated,true);
});
test('reports missing edge endpoint without fabricating path',()=>{
 const r=enumerateNetworkPaths({...topo,edges:[...topo.edges,{from:'a',to:'missing'}]},{source:'a',destination:'d'});
 assert.equal(r.gaps[0].code,'EDGE_ENDPOINT_MISSING');
 assert.equal(r.paths.length,2);
});
test('endpoint absence and validation are explicit',()=>{
 assert.equal(enumerateNetworkPaths(topo,{source:'x',destination:'d'}).gaps[0].code,'ENDPOINT_NOT_IN_TOPOLOGY');
 assert.throws(()=>enumerateNetworkPaths(topo,{source:'a',destination:'d',maxDepth:0}),/maxDepth/);
});
test('avoids loops and handles unreachable endpoint',()=>{
 const r=enumerateNetworkPaths({nodes:[{id:'a'},{id:'b'}],edges:[{from:'a',to:'b'},{from:'b',to:'a'}]},{source:'a',destination:'x'});
 assert.equal(r.paths.length,0);
});
