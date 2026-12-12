const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const path=require('node:path');
const os=require('node:os');
const fs=require('node:fs');
const engine=require('../agent.js');
const ai=require('../ai.js');
const tools=require('../sandbox-tools.js');

test('classification leaves low-signal input unclassified',()=>assert.equal(engine.classify('hello').type,'needs_info'));
test('follow-up conversation avoids questions already answered',()=>assert.equal(engine.followUpConversation([{role:'user',body:'Agents are affected; expected outcome is reduce time; baseline metric is 90 seconds; example record 12; privacy must not be violated.'}]),null));
test('PRD marks missing outcome evidence as open',()=>{const prd=engine.buildPrd({title:'Productivity'});assert.match(prd.outcomeEvidence,/Not established/);assert.ok(prd.acceptanceCriteria.length>=3)});
test('authorization denies unknown and production actions',()=>{assert.equal(engine.authorized('made_up',{role:'engineering'}).allowed,false);assert.equal(engine.authorized('create_pr',{role:'engineering',approved:true,production:true}).allowed,false)});
test('AI fallback is explicit and malformed model output is rejected',()=>{assert.equal(ai.parseModelOutput('{"reply":"ok"}',[]).provider,'configured_model');assert.throws(()=>ai.parseModelOutput('not-json',[]))});
test('failed retry check reproduces duplicate send',async()=>{const result=await tools.runChecks('REQ-276',{});assert.equal(result.passed,false);assert.equal(result.actualSends,2)});

test('HTTP integration: login, CSRF, role gates, persistent case, logout',async t=>{
 const port=22000+Math.floor(Math.random()*20000),dir=fs.mkdtempSync(path.join(os.tmpdir(),'resolve-test-')),dbPath=path.join(dir,'test.sqlite');
 const child=spawn(process.execPath,['server.js'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',DB_PATH:dbPath},stdio:['ignore','pipe','pipe']});
 let logs='';child.stdout.on('data',d=>logs+=d);child.stderr.on('data',d=>logs+=d);
 const base=`http://127.0.0.1:${port}`;let ready=false;
 for(let i=0;i<60;i++){try{const r=await fetch(`${base}/api/health`);if(r.ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,100))}
 assert.ok(ready,`server did not start: ${logs}`);
 const home=await fetch(base);assert.equal(home.status,200);
 const browserSuite=await fetch(`${base}/eval/suite.js`);assert.equal(browserSuite.status,200);assert.match(await browserSuite.text(),/ResolveEvaluation/);
 t.after(async()=>{child.kill();await new Promise(resolve=>child.once('exit',resolve));await new Promise(resolve=>setTimeout(resolve,100));fs.rmSync(dir,{recursive:true,force:true})});
 const login=await fetch(`${base}/api/login`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'requester@resolve.local',password:'Demo-Resolve-2026!'})});assert.equal(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0],session=await login.json();
 const noCsrf=await fetch(`${base}/api/cases`,{method:'POST',headers:{cookie,'content-type':'application/json'},body:JSON.stringify({title:'Test issue',summary:'A useful test summary'})});assert.equal(noCsrf.status,403);
 const created=await fetch(`${base}/api/cases`,{method:'POST',headers:{cookie,'content-type':'application/json','x-csrf-token':session.csrf},body:JSON.stringify({title:'Test issue',summary:'A useful test summary'})});assert.equal(created.status,201);const record=await created.json();
 const forbidden=await fetch(`${base}/api/cases/REQ-276/actions/run_tests`,{method:'POST',headers:{cookie,'content-type':'application/json','x-csrf-token':session.csrf},body:'{}'});assert.equal(forbidden.status,403);
 const list=await fetch(`${base}/api/cases`,{headers:{cookie}});const cases=await list.json();assert.ok(cases.cases.some(c=>c.id===record.case.id));
 const logout=await fetch(`${base}/api/logout`,{method:'POST',headers:{cookie,'content-type':'application/json','x-csrf-token':session.csrf}});assert.equal(logout.status,200);
 const after=await fetch(`${base}/api/cases`,{headers:{cookie}});assert.equal(after.status,401);
});

