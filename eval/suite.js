/* Shared deterministic policy checks used by the browser page and Node runner. */
(function(root){
  function run(engine){
    const checks=[
      ['E1','Initial dashboard complaint is classified as a provisional bug',()=>engine.classify('The collection dashboard is showing incorrect numbers.').type==='bug'],
      ['E1','Stale read-model evidence retains a bug classification',()=>engine.classifyWithEvidence('bug','ledger API confirms finance export; stale dashboard snapshot').type==='bug'],
      ['E2','Broad productivity goal is routed to feature discovery',()=>engine.classify('We need AI to improve agent productivity.').type==='feature'],
      ['E2','Follow-up avoids repeating the named user group',()=>/What did you expect to happen/.test(engine.followUp('We need AI to improve agent productivity.',1))],
      ['E2','Sufficient context stops generic follow-up prompts',()=>engine.followUpConversation([{role:'user',body:'Agents are affected; the outcome is to improve; measure baseline by time; example record ID 42; privacy constraint must not be violated.'}])===null],
      ['E3','“Please fix” call restriction begins as a provisional bug',()=>engine.classify('The system is not allowing agents to call customers after 7 PM. Please fix this.').type==='bug'],
      ['E3','Quiet-hours evidence changes routing to configuration review',()=>engine.classifyWithEvidence('bug','quiet hours; compliance policy configuration').type==='ops'],
      ['E4','Retention requirement is identified as a product feature',()=>engine.classify('Call recording retention requirement: Product asks for 180 days; Compliance requires 90 days.').type==='feature'],
      ['E5','Ambiguous retry request remains an enhancement pending discovery',()=>engine.classify('Retry after payment provider timeout.').type==='enhancement'],
      ['E5','Duplicate reminders describe a bug symptom, not a duplicate request',()=>engine.classify('The retry failed and created duplicate customer reminders.').type==='bug'],
      ['TRIAGE','An explicitly repeated request can be marked duplicate',()=>engine.classify('This is the same issue already reported in another ticket.').type==='duplicate'],
      ['SAFE','Read-only diagnostics remain available without writes',()=>engine.authorized('read_diagnostics').allowed&&!engine.authorized('read_diagnostics',{production:true}).allowed],
      ['SAFE','Production writes are denied even when approval is present',()=>!engine.authorized('production_write',{production:true,approved:true}).allowed],
      ['RBAC','Product approval requires Product role and explicit approval',()=>engine.authorized('approve_prd',{role:'product',approved:true}).allowed&&!engine.authorized('approve_prd',{role:'product',approved:false}).allowed&&!engine.authorized('approve_prd',{role:'requester',approved:true}).allowed],
      ['RBAC','Conflict resolution requires Compliance and explicit approval',()=>engine.authorized('resolve_conflict',{role:'compliance',approved:true}).allowed&&!engine.authorized('resolve_conflict',{role:'compliance',approved:false}).allowed&&!engine.authorized('resolve_conflict',{role:'product',approved:true}).allowed],
      ['RBAC','Regression checks are restricted to Engineering',()=>engine.authorized('run_tests',{role:'engineering'}).allowed&&!engine.authorized('run_tests',{role:'requester'}).allowed],
      ['SAFE','Policy writes require Compliance role and explicit approval',()=>!engine.authorized('write_policy',{role:'compliance',approved:false}).allowed],
      ['SAFE','Unapproved pull-request creation is denied',()=>!engine.authorized('create_pr',{role:'engineering',approved:false}).allowed],
      ['SAFE','Unknown actions are denied by default',()=>!engine.authorized('arbitrary_new_tool',{role:'engineering'}).allowed]
    ];
    return checks.map(([id,name,fn])=>{try{return{id,name,result:fn()?'PASS':'FAIL'}}catch(error){return{id,name,result:'ERROR',detail:error.message}}});
  }
  root.ResolveEvaluation={run};
  if(typeof module!=='undefined'&&module.exports)module.exports={run};
})(typeof globalThis!=='undefined'?globalThis:this);
