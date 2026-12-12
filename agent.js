/* Deterministic fallback policy. A configured model can improve language understanding;
   server-side authorization always remains deterministic and deny-by-default. */
(function(root){
  function classify(text){
    const t=String(text||'').toLowerCase();
    if(/duplicate (request|issue|ticket)|already (asked|reported|exists)|same (request|issue)/.test(t))return{type:'duplicate',confidence:.72,reason:'The wording suggests a repeated request; match it to an existing case before merging.'};
    if(/retry/.test(t)&&!/failed|fail|error|not working|duplicate|wrong|incorrect/.test(t))return{type:'enhancement',confidence:.52,reason:'Retry behavior is underspecified; clarify provider outcomes and idempotency before treating it as a defect.'};
    let bug=0,feature=0,ops=0;
    if(/not working|not allow|not letting|blocked|prevent|incorrect|wrong|cannot|can't|unable|error|failed|doesn't work|missing|slow|latency|times out|timeout/.test(t))bug+=2;
    if(/worked before|regression|after update|started today/.test(t))bug+=1;
    if(/need an option|add (a|an|the)|new feature|would like|we need|introduce|requirement|asks? for|retention/.test(t))feature+=2;
    if(/improve|faster|better|reduce|automate|enhance/.test(t))feature+=1;
    if(/after 7 pm|quiet hours|configuration|setting|policy|permission|enabled|disabled/.test(t))ops+=2;
    if(ops>bug&&ops>=2)return{type:'ops',confidence:.62,reason:'Configuration or policy language is present; confirm the responsible policy and scope.'};
    if(bug>0&&bug>=feature)return{type:'bug',confidence:bug>=3?.76:.62,reason:'Observed failure language; expected behavior and evidence are still needed.'};
    if(feature>0)return{type:'feature',confidence:.64,reason:'The request describes a capability or outcome; discover the underlying user need.'};
    if(bug>feature)return{type:'bug',confidence:.52,reason:'Possible defect signal; ask for a reproducible example.'};
    return{type:'needs_info',confidence:.35,reason:'There is not enough signal to classify this request yet.'};
  }
  function followUp(text,turn){
    const t=String(text||'').toLowerCase();
    if(!/(who|user|agent|team|customer|cohort|region|affected)/.test(t))return'Who is affected, and which team, region, or customer cohort is in scope?';
    if(!/(expect|should|wanted|before|instead|goal|outcome)/.test(t))return'What did you expect to happen, or what outcome should improve?';
    if(!/(when|date|time|since|baseline|metric|measure)/.test(t))return'When did this start, or what baseline should we measure against?';
    if(!/(evidence|example|id|record|screenshot|trace|repro)/.test(t))return'Can you share one example, record ID, or reproducible sequence?';
    return turn>2?'I have the affected users, expected outcome, timing, and an example. Which constraint or edge case should I preserve?':'Which constraint or edge case should I preserve?';
  }
  function followUpConversation(history=[]){
    const users=history.filter(x=>x.role==='user').map(x=>x.body||x.text||'');
    const combined=users.join(' ').toLowerCase();
    const prompts=[
      [/\b(agent|user|team|customer|cohort|region|affected)\b/,'Who is affected, and which team, region, or customer cohort is in scope?'],
      [/\b(expect|should|wanted|before|instead|goal|outcome)\b/,'What did you expect to happen, or what outcome should improve?'],
      [/\b(when|date|time|since|baseline|metric|measure|target)\b/,'When did this start, and what baseline or target should we use?'],
      [/\b(example|record id|screenshot|trace|repro|reproduce)\b/,'Can you share one example, record ID, or reproducible sequence?'],
      [/\b(constraint|edge case|must not|never|privacy|compliance)\b/,'What important constraint or edge case must the solution preserve?']
    ];
    return prompts.find(([pattern])=>!pattern.test(combined))?.[1]||null;
  }
  function classifyWithEvidence(initial,evidence){
    const t=String(evidence||'').toLowerCase();
    if(/quiet.hours|compliance policy|workspace policy|policy configuration|intentional restriction/.test(t))return{type:'ops',confidence:.91,reason:'Policy configuration evidence explains the observed behavior.'};
    if(/ledger api confirms|cache refresh|stale snapshot/.test(t))return{type:'bug',confidence:.91,reason:'The source of truth is correct; the downstream view is stale.'};
    return initial;
  }
  function buildPrd({title='',summary='',history=[]}={}){
    const answers=history.filter(x=>x.role==='user').map(x=>x.body||x.text||'').filter(Boolean);
    const context=answers.join('\n');
    const hasUsers=/\b(agent|user|team|customer|cohort|region)\b/i.test(context);
    const hasMetric=/\b(metric|baseline|target|percent|seconds|minutes|increase|reduce|decrease)\b/i.test(context);
    const hasConstraints=/\b(must not|never|consent|privacy|compliance|guardrail)\b/i.test(context);
    return{
      title:`Product requirement draft: ${title||'Untitled request'}`,
      status:'discovery',approval:'pending',problem:summary||'Problem statement has not been confirmed.',
      userEvidence:hasUsers?context:'Not established. Ask the requester to identify affected users and scope.',
      outcomeEvidence:hasMetric?context:'Not established. Baseline, target, and measurement window are required.',
      constraints:hasConstraints?context:'No constraints confirmed yet; obtain stakeholder input.',
      alternatives:['Clarify the workflow and remove process friction without AI.','Improve existing tooling or configuration.','Trial an AI-assisted capability only after validating the user need.'],
      acceptanceCriteria:[
        'Given a confirmed user and workflow, the solution addresses the agreed problem without expanding the approved scope.',
        'A baseline, target, owner, and measurement window are agreed before success is declared.',
        'Users can review, correct, or reject AI-generated output before any consequential write.',
        'Privacy, consent, accessibility, and failure behavior are documented for the affected cohort.'
      ],
      openQuestions:[...(!hasUsers?['Which users, teams, regions, and cohorts are affected?']:[]),...(!hasMetric?['What measurable outcome, baseline, target, and time window define success?']:[]),...(!hasConstraints?['Which compliance, privacy, and operational constraints must be preserved?']:[]),'Which dependencies and edge cases must be resolved before engineering work begins?']
    };
  }
  function authorized(action,context={}){
    const live=!!context.production,approved=!!context.approved,role=context.role||'requester';
    const policy={
      read_diagnostics:()=>true,
      request_approval:()=>true,
      draft_prd:()=>['product','engineering'].includes(role),
      approve_prd:()=>role==='product'&&approved,
      resolve_conflict:()=>role==='compliance'&&approved,
      run_tests:()=>role==='engineering',rollback_sandbox:()=>role==='engineering',refresh_sandbox:()=>role==='engineering',
      create_ticket:()=>['product','engineering'].includes(role),
      write_policy:()=>role==='compliance'&&approved,
      create_pr:()=>!live&&role==='engineering'&&approved,
      production_write:()=>false
    };
    if(!Object.hasOwn(policy,action))return{allowed:false,scope:'denied: action is not in the allowlist'};
    const allowed=!live&&policy[action]();
    return{allowed,scope:live?'blocked: production actions are unavailable':allowed?'authorized sandbox action':'blocked by role or approval policy'};
  }
  root.ResolveEngine={classify,followUp,followUpConversation,classifyWithEvidence,buildPrd,authorized};
  if(typeof module!=='undefined'&&module.exports)module.exports=root.ResolveEngine;
})(typeof globalThis!=='undefined'?globalThis:this);
