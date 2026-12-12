/* Deterministic, isolated tools used only by the assignment sandbox. */
function diagnose(fixture={}){
  return{mode:'sandbox_fixture',readOnly:true,evidence:Array.isArray(fixture.evidence)?fixture.evidence:[],expected:fixture.expected||null};
}
function runRetryRegression(){
  let sent=0;
  const provider={send:async()=>{sent++;return{accepted:true}}};
  async function flawedRetry(){await provider.send();/* timeout is ambiguous; retry incorrectly assumes no send */await provider.send()}
  return flawedRetry().then(()=>({name:'duplicate-reminder-idempotency',passed:sent===1,expectedSends:1,actualSends:sent,detail:sent===2?'Reproduced duplicate: retrying an ambiguous timeout sends a second reminder.':'No duplicate reproduced.',sandboxOnly:true}));
}
function runChecks(caseId,fixture={}){
  if(caseId==='REQ-276')return runRetryRegression();
  if(caseId==='REQ-284'){
    const actual=fixture.expected||'';
    const passed=actual.includes('stale');
    return Promise.resolve({name:'dashboard-source-reconciliation',passed,detail:actual||'No source evidence loaded.',sandboxOnly:true});
  }
  return Promise.resolve({name:'sandbox-smoke-check',passed:false,detail:'No test fixture is registered for this case; no fix can be validated.',sandboxOnly:true});
}
module.exports={diagnose,runChecks,runRetryRegression};
