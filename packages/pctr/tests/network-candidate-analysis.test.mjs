import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeCandidateNetworkPaths } from '../src/network-candidate-analysis.mjs';
const permit={rules:[{name:'permit',action:'allow',source:'any',destination:'any',protocol:'ip',destinationPort:'any'}]};
const deny={rules:[{name:'deny',action:'deny',source:'any',destination:'any',protocol:'ip',destinationPort:'any'}]};
const flow={source:'10.1.0.1',destination:'10.2.0.5',protocol:'tcp',destinationPort:443};
const topology={nodes:[{id:'s'},{id:'a'},{id:'b'},{id:'d'}],edges:[
{id:'sa',from:'s',to:'a',snapshotId:'permit'}, {id:'ad',from:'a',to:'d',snapshotId:'permit'},
{id:'sb',from:'s',to:'b',snapshotId:'deny'}, {id:'bd',from:'b',to:'d',snapshotId:'permit'}]};
test('reports alternate candidate routes with per-path policy composition',()=>{
 const r=analyzeCandidateNetworkPaths({topology,source:'s',destination:'d',snapshots:{permit,deny},flow});
 assert.equal(r.candidatePathCount,2); assert.equal(r.summary.staticallyAllowedCandidates,1);
 assert.equal(r.summary.deniedCandidates,1); assert.equal(r.summary.anyStaticAllow,true);
});
test('missing edge snapshot produces indeterminate candidate',()=>{
 const t={nodes:[{id:'s'},{id:'d'}],edges:[{from:'s',to:'d',snapshotId:'missing'}]};
 const r=analyzeCandidateNetworkPaths({topology:t,source:'s',destination:'d',snapshots:{},flow});
 assert.equal(r.candidateResults[0].decision,'INDETERMINATE');
 assert.equal(r.interpretation,'PATH_ANALYSIS_INCOMPLETE_OR_NO_STATIC_ALLOW');
});
test('truncation prevents all candidates evaluated claim',()=>{
 const r=analyzeCandidateNetworkPaths({topology,source:'s',destination:'d',snapshots:{permit,deny},flow,maxPaths:1});
 assert.equal(r.truncated,true); assert.equal(r.summary.allCandidatesEvaluated,false);
});
