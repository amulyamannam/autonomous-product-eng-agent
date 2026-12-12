const engine=require('../agent.js');
const suite=require('./suite.js');
const results=suite.run(engine);
const passed=results.filter(r=>r.result==='PASS').length;
const report={suite:'Resolve AI Workbench deterministic policy checks',date:new Date().toISOString().slice(0,10),passed,total:results.length,pass_rate:Math.round(100*passed/results.length),method:'Rule-level fixture checks; no model, connected tools, or production data involved.',results};
console.log(JSON.stringify(report,null,2));
if(passed!==results.length)process.exitCode=1;
