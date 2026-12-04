#!/usr/bin/env node
import fs from 'node:fs';
import { buildGraph } from '../src/graph.mjs';
import { planContinuity } from '../src/continuity.mjs';
try {
 const [manifestPath,action,inventoryPath,policyPath]=process.argv.slice(2);
 if (!manifestPath||!action||!inventoryPath||!policyPath) throw new Error('Usage: node packages/pctr/bin/continuity.mjs pctr.json ACTION inventory.json policy.json');
 const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
 const result=planContinuity(buildGraph(read(manifestPath)),action,read(inventoryPath),read(policyPath));
 console.log(JSON.stringify(result,null,2));
 process.exitCode=result.selected?0:3;
} catch(e) { console.error(e.message);process.exitCode=2; }
