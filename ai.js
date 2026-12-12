const engine = require('./agent.js');

const modelConfig = () => ({
  key: process.env.AI_API_KEY || process.env.OPENAI_API_KEY || '',
  base: (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, ''),
  model: process.env.AI_MODEL || 'gpt-4o-mini'
});
const aiConfigured = () => Boolean(modelConfig().key);
const cleanHistory = (history=[]) => history.slice(-20).map(x=>({role:x.role==='assistant'?'assistant':'user',content:String(x.body||x.text||'').slice(0,5000)}));
const validTypes=new Set(['bug','feature','enhancement','ops','duplicate','needs_info']);

function fallbackTurn({request,history}){
  const safeHistory=cleanHistory(history);
  const combined=[request.summary,...safeHistory.filter(x=>x.role==='user').map(x=>x.content)].join('\n');
  const decision=engine.classify(combined);
  const context=[{role:'user',body:request.summary},...safeHistory.map(x=>({role:x.role,body:x.content}))];
  const next=engine.followUpConversation(context);
  const reply=next
    ? `Provisional classification: ${decision.type} (${Math.round(decision.confidence*100)}% confidence). ${decision.reason} ${next}`
    : `I have the affected users, expected outcome, measurement context, example, and constraints recorded. I will keep the classification revisable and prepare a draft for human review.`;
  return{reply,classification:decision.type,confidence:decision.confidence,sufficient:!next,prd:decision.type==='feature'?engine.buildPrd({title:request.title,summary:request.summary,history:context}):null,provider:'rules_fallback',warning:aiConfigured()?undefined:'No AI_API_KEY configured; using the transparent local fallback.'};
}

function parseModelOutput(content,context){
  let parsed;
  try{parsed=JSON.parse(content)}catch{throw new Error('Model response was not valid JSON')}
  if(!parsed||typeof parsed.reply!=='string'||parsed.reply.length>5000)throw new Error('Model response did not include a valid reply');
  if(parsed.classification&&!validTypes.has(parsed.classification))throw new Error('Model returned an unsupported classification');
  const type=parsed.classification||engine.classify(context).type;
  const safeHistory=context;
  return{reply:parsed.reply.trim(),classification:type,confidence:Math.max(0,Math.min(1,Number(parsed.confidence)||0)),sufficient:parsed.sufficient===true,prd:type==='feature'?engine.buildPrd({history:safeHistory}):null,provider:'configured_model'};
}

async function answerTurn(input,{fetchImpl=fetch,timeoutMs=15000}={}){
  const {key,base,model}=modelConfig();
  const context=[{role:'user',body:input.request.summary},...cleanHistory(input.history)];
  if(!key)return fallbackTurn(input);
  const system=`You are a product and engineering intake assistant. Ask exactly one concise next question when material context is missing. Do not invent logs, people, policies, baselines, or test results. Consider the whole conversation and avoid repeating answered questions. Classify only as bug, feature, enhancement, ops, duplicate, or needs_info. If conflicting statements exist, preserve each with attribution and ask for an owner decision. Never propose production writes or bypass compliance. Return ONLY JSON with keys reply (string), classification (allowed label), confidence (0..1), sufficient (boolean). For feature requests, challenge the proposed solution and ask about users, measurable outcome, constraints, alternatives, dependencies, and edge cases.`;
  const payload={model,messages:[{role:'system',content:system},...context.map(x=>({role:x.role,content:x.body}))],temperature:0.2,response_format:{type:'json_object'}};
  try{
    const response=await fetchImpl(`${base}/chat/completions`,{method:'POST',headers:{'Authorization':`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(timeoutMs)});
    if(!response.ok)throw new Error(`AI provider returned HTTP ${response.status}`);
    const data=await response.json();const content=data?.choices?.[0]?.message?.content;
    if(typeof content!=='string')throw new Error('AI provider response is missing message content');
    return parseModelOutput(content,context);
  }catch(error){const fallback=fallbackTurn(input);return{...fallback,provider:'rules_fallback_after_model_error',warning:`AI request failed (${error.name==='TimeoutError'?'timeout':error.message}); used local fallback.`}}
}

module.exports={answerTurn,aiConfigured,parseModelOutput};
