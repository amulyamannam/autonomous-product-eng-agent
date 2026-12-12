const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const db=require('./db.js');
const engine=require('./agent.js');
const ai=require('./ai.js');
const tools=require('./sandbox-tools.js');
const evaluation=require('./eval/suite.js');

const ROOT=__dirname;
const TYPES={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.md':'text/markdown; charset=utf-8'};
const DEMO_PASSWORD=process.env.DEMO_PASSWORD||'Demo-Resolve-2026!';
const attempts=new Map();
const safePublicFiles=new Set(['/','/index.html','/app.js','/agent.js','/knowledge.js','/styles.css','/pages.css','/role.css','/eval/suite.js','/eval/README.md','/eval/RESULTS.md','/eval/cases.json','/docs/architecture.md','/docs/decision-log.md','/docs/demo-script.md','/docs/limitations.md']);
const ROLE_ACTIONS={diagnose:['requester','product','engineering','compliance'],draft_prd:['product','engineering'],run_tests:['engineering'],rollback_sandbox:['engineering'],refresh_sandbox:['engineering'],create_ticket:['product','engineering'],resolve_conflict:['compliance'],request_approval:['requester','product','engineering','compliance']};

function json(res,status,payload,headers={}){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8',...headers});res.end(JSON.stringify(payload))}
function error(res,status,code,message){json(res,status,{error:{code,message}})}
function securityHeaders(res){res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','same-origin');res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");res.setHeader('Cache-Control','no-store')}
function cookieToken(req){const raw=req.headers.cookie||'';const part=raw.split(';').map(x=>x.trim()).find(x=>x.startsWith('resolve_session='));try{return part?decodeURIComponent(part.slice('resolve_session='.length)):''}catch{return''}}
function sessionFor(req){return db.getSession(cookieToken(req))}
function cookieHeader(token,maxAge=28800,secure=false){return`resolve_session=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure?'; Secure':''}`}
function sameOrigin(req){const origin=req.headers.origin;if(!origin)return true;try{const parsed=new URL(origin);return parsed.host===req.headers.host&&parsed.protocol===(req.socket.encrypted?'https:':'http:')}catch{return false}}
function csrfValid(req,session){if(!session||!req.headers['x-csrf-token'])return false;const supplied=Buffer.from(String(req.headers['x-csrf-token']));const expected=Buffer.from(session.csrf);return supplied.length===expected.length&&crypto.timingSafeEqual(supplied,expected)}
async function bodyJson(req,maxBytes=1024*1024){let total=0,parts=[];for await(const part of req){total+=part.length;if(total>maxBytes)throw Object.assign(new Error('Request body is too large.'),{status:413,code:'BODY_TOO_LARGE'});parts.push(part)}if(!total)return{};if(!(req.headers['content-type']||'').includes('application/json'))throw Object.assign(new Error('Expected application/json.'),{status:415,code:'UNSUPPORTED_MEDIA_TYPE'});try{return JSON.parse(Buffer.concat(parts).toString('utf8'))}catch{throw Object.assign(new Error('Request body must be valid JSON.'),{status:400,code:'INVALID_JSON'})}}
function rateLimit(req,key){const ip=req.socket.remoteAddress||'unknown',now=Date.now(),windowMs=15*60*1000;const record=attempts.get(`${ip}:${key}`)||{count:0,reset:now+windowMs};if(now>record.reset){record.count=0;record.reset=now+windowMs}record.count++;attempts.set(`${ip}:${key}`,record);return record.count<=8}
function validText(value,max){return typeof value==='string'&&value.trim().length>0&&value.trim().length<=max}
function eventView(events){return events.map(e=>({id:e.id,type:e.event_type,detail:e.detail,actor:e.email,role:e.role,at:e.created_at}))}
function needRole(req,res,roles){const session=sessionFor(req);if(!session){error(res,401,'AUTH_REQUIRED','Sign in to continue.');return null}if(!roles.includes(session.user.role)){error(res,403,'FORBIDDEN',`This action requires one of: ${roles.join(', ')}.`);return null}return session}
function mapAction(action){return({diagnose:'read_diagnostics',draft_prd:'draft_prd',run_tests:'run_tests',rollback_sandbox:'rollback_sandbox',refresh_sandbox:'refresh_sandbox',create_ticket:'create_ticket',resolve_conflict:'resolve_conflict',request_approval:'request_approval'})[action]}
function parsePath(url){try{return decodeURIComponent(new URL(url,'http://localhost').pathname)}catch{return null}}
function getStaticPath(pathname){if(!safePublicFiles.has(pathname))return null;return path.resolve(ROOT,`.${pathname==='/'?'/index.html':pathname}`)}

async function route(req,res){
  securityHeaders(res);
  const pathname=parsePath(req.url);if(pathname===null)return error(res,400,'BAD_URL','Malformed request URL.');
  const session=sessionFor(req);
  if(pathname==='/api/health'&&req.method==='GET')return json(res,200,{ok:true,storage:'sqlite',aiConfigured:ai.aiConfigured(),runtime:process.version});
  if(pathname==='/api/session'&&req.method==='GET')return json(res,200,{authenticated:Boolean(session),user:session?.user||null,csrf:session?.csrf||null,expiresAt:session?.expires||null});

  if((pathname==='/api/login'||pathname==='/api/register')&&req.method==='POST'){
    if(!sameOrigin(req))return error(res,403,'BAD_ORIGIN','Cross-origin form submissions are not accepted.');
    const payload=await bodyJson(req,16*1024);const email=typeof payload.email==='string'?payload.email.trim().toLowerCase():'';const password=payload.password;
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||typeof password!=='string'||password.length<12||password.length>200)return error(res,400,'INVALID_CREDENTIALS','Enter a valid email and a password of at least 12 characters.');
    if(!rateLimit(req,email))return error(res,429,'RATE_LIMITED','Too many attempts. Wait 15 minutes before trying again.');
    let user;
    if(pathname==='/api/register'){
      try{user=db.createUser(email,password)}catch(e){if(String(e.message).includes('UNIQUE'))return error(res,409,'ACCOUNT_EXISTS','An account with this email already exists.');throw e}
    }else{
      const candidate=db.getUserByEmail(email);if(!db.verifyPassword(candidate,password))return error(res,401,'INVALID_CREDENTIALS','Email or password is incorrect.');user=db.getUserById(candidate.id);
    }
    const created=db.createSession(user.id);return json(res,200,{authenticated:true,user,csrf:created.csrf},{'Set-Cookie':cookieHeader(created.token,28800,Boolean(req.socket.encrypted))});
  }
  if(pathname==='/api/logout'&&req.method==='POST'){
    if(!sameOrigin(req))return error(res,403,'BAD_ORIGIN','Cross-origin form submissions are not accepted.');
    if(!session)return error(res,401,'AUTH_REQUIRED','You are already signed out.');if(!csrfValid(req,session))return error(res,403,'CSRF_FAILED','Reload the page and try again.');db.deleteSession(cookieToken(req));return json(res,200,{ok:true},{'Set-Cookie':cookieHeader('',0,Boolean(req.socket.encrypted))});
  }

  if(pathname.startsWith('/api/')){
    if(!session)return error(res,401,'AUTH_REQUIRED','Sign in to continue.');
    if(req.method!=='GET'&&req.method!=='HEAD'){
      if(!sameOrigin(req))return error(res,403,'BAD_ORIGIN','Cross-origin requests are not accepted.');
      if(!csrfValid(req,session))return error(res,403,'CSRF_FAILED','A valid CSRF token is required.');
    }
    if(pathname==='/api/cases'&&req.method==='GET')return json(res,200,{cases:db.listCases()});
    if(pathname==='/api/cases'&&req.method==='POST'){
      const p=await bodyJson(req);if(!validText(p.title,100)||!validText(p.summary,5000))return error(res,400,'INVALID_REQUEST','Title is required (100 characters max); description is required (5,000 characters max).');
      const decision=engine.classify(`${p.title}\n${p.summary}`);const duplicate=db.findDuplicate(p.title,p.summary);const item=db.createCase({title:p.title.trim(),summary:p.summary.trim(),type:duplicate?'duplicate':decision.type,createdBy:session.user.id,duplicateOf:duplicate?.case.id||null});db.addMessage(item.id,'user',item.summary);db.addEvent(item.id,session.user.id,'classification',{type:item.type,confidence:decision.confidence,reason:decision.reason,duplicateMatch:duplicate?.case.id||null});return json(res,201,{case:item,decision,duplicate:duplicate?{id:duplicate.case.id,title:duplicate.case.title,score:duplicate.score}:null});
    }
    if(pathname==='/api/knowledge'&&req.method==='GET')return json(res,200,{knowledge:db.listKnowledge()});
    if(pathname==='/api/knowledge'&&req.method==='POST'){
      const actor=needRole(req,res,['product','engineering','compliance']);if(!actor)return;const p=await bodyJson(req);
      if(!validText(p.title,100)||!validText(p.body,1200)||!validText(p.source,120)||!validText(p.scope,100)||!validText(p.category,40))return error(res,400,'INVALID_KNOWLEDGE','Title, body, source, scope, and category are required within their length limits.');
      return json(res,201,{knowledge:db.addKnowledge({title:p.title.trim(),body:p.body.trim(),source:p.source.trim(),scope:p.scope.trim(),category:p.category.trim(),summary:p.body.trim().slice(0,150)},actor.user.id)});
    }
    if(pathname==='/api/activity'&&req.method==='GET')return json(res,200,{events:db.db.prepare('SELECT e.id,e.case_id,e.event_type,e.detail_json,e.created_at,u.email,u.role FROM events e JOIN users u ON u.id=e.actor_id ORDER BY e.id DESC LIMIT 100').all().map(e=>({id:e.id,caseId:e.case_id,type:e.event_type,detail:JSON.parse(e.detail_json),at:e.created_at,actor:e.email,role:e.role}))});
    if(pathname==='/api/tickets'&&req.method==='GET')return json(res,200,{tickets:db.db.prepare('SELECT * FROM tickets ORDER BY created_at DESC').all()});
    if(pathname==='/api/evaluations'&&req.method==='GET')return json(res,200,{results:evaluation.run(engine)});

    const caseMatch=pathname.match(/^\/api\/cases\/([^/]+)(?:\/(messages|actions\/([^/]+)))?$/);
    if(caseMatch){const caseId=caseMatch[1],sub=caseMatch[2],item=db.getCase(caseId);if(!item)return error(res,404,'CASE_NOT_FOUND','The requested case does not exist.');
      if(!sub&&req.method==='GET')return json(res,200,{case:item});
      if(sub==='messages'&&req.method==='POST'){
        const p=await bodyJson(req,20*1024);if(!validText(p.body,5000))return error(res,400,'INVALID_MESSAGE','Message must contain non-space text and be 5,000 characters or fewer.');
        db.addMessage(caseId,'user',p.body.trim());const updated=db.getCase(caseId);const answer=await ai.answerTurn({request:{title:item.title,summary:item.summary},history:updated.messages});db.addMessage(caseId,'assistant',answer.reply);db.updateCase(caseId,{type:answer.classification});db.addEvent(caseId,session.user.id,'assistant_turn',{classification:answer.classification,confidence:answer.confidence,provider:answer.provider,sufficient:answer.sufficient,warning:answer.warning||null});return json(res,200,{message:answer.reply,classification:answer.classification,confidence:answer.confidence,sufficient:answer.sufficient,prd:answer.prd,provider:answer.provider,warning:answer.warning||null});
      }
      const action=caseMatch[3];if(sub&&action&&req.method==='POST'){
        const mapped=mapAction(action);if(!mapped)return error(res,404,'ACTION_NOT_FOUND','Unknown case action.');
        const roles=ROLE_ACTIONS[action];const actor=needRole(req,res,roles);if(!actor)return;
        const p=await bodyJson(req,20*1024);
        if(action==='request_approval'){
          const approverRole=p.approverRole;if(!['product','engineering','compliance'].includes(approverRole))return error(res,400,'INVALID_APPROVER','Choose a supported stakeholder role.');
          if(approverRole===actor.user.role)return error(res,400,'SELF_APPROVAL','Choose a different role so the requester cannot approve their own request.');
          const approval=db.createApproval(caseId,actor.user.id,approverRole);return json(res,201,{approval});
        }
        if(action==='diagnose'||action==='refresh_sandbox'){
          const result=tools.diagnose(item.fixture);db.addEvent(caseId,actor.user.id,action,{evidenceCount:result.evidence.length,readOnly:true});return json(res,200,{result});
        }
        if(action==='run_tests'){
          const result=await tools.runChecks(caseId,item.fixture);db.addEvent(caseId,actor.user.id,'tests_completed',result);if(!result.passed)db.updateCase(caseId,{status:'waiting'});return json(res,200,{result,status:result.passed?'investigating':'waiting'});
        }
        if(action==='rollback_sandbox'){
          const result={rolledBack:true,productionChanged:false};db.addEvent(caseId,actor.user.id,'sandbox_rollback',result);return json(res,200,{result});
        }
        if(action==='draft_prd'){
          const prd=engine.buildPrd({title:item.title,summary:item.summary,history:item.messages});db.updateCase(caseId,{prd_json:JSON.stringify(prd),status:'review'});db.addEvent(caseId,actor.user.id,'prd_drafted',{openQuestions:prd.openQuestions.length});return json(res,200,{prd});
        }
        if(action==='create_ticket'){
          const title=validText(p.title,160)?p.title.trim():`Engineering follow-up: ${item.title}`;const ticket=db.createTicket(caseId,actor.user.id,title);db.updateCase(caseId,{status:'waiting'});return json(res,201,{ticket});
        }
        if(action==='resolve_conflict'){
          if(!validText(p.decision,2000))return error(res,400,'DECISION_REQUIRED','A written, scope-specific decision is required.');
          if(!p.approvalId)return error(res,400,'APPROVAL_REQUIRED','A recorded Compliance approval is required before resolving this conflict.');
          const approval=db.db.prepare('SELECT * FROM approvals WHERE id=? AND case_id=?').get(p.approvalId,caseId);
          if(!approval||approval.approver_role!=='compliance'||approval.status!=='approved')return error(res,403,'APPROVAL_REQUIRED','A recorded Compliance approval is required before resolving this conflict.');
          const before=item.fixture.evidence||[];const record={decision:p.decision.trim(),priorStatements:before,approvedBy:actor.user.email,approvedAt:db.now(),approvalId:approval.id};const fixture={...item.fixture,resolution:record};db.db.prepare('UPDATE cases SET fixture_json=?,status=?,updated_at=? WHERE id=?').run(JSON.stringify(fixture),'resolved',db.now(),caseId);db.addEvent(caseId,actor.user.id,'conflict_resolved',record);return json(res,200,{resolution:record,status:'resolved'});
        }
      }
      return error(res,405,'METHOD_NOT_ALLOWED','Method not allowed for this case route.');
    }
    const approvalMatch=pathname.match(/^\/api\/approvals\/([^/]+)\/decision$/);
    if(approvalMatch&&req.method==='POST'){
      const actor=needRole(req,res,['product','engineering','compliance']);if(!actor)return;const p=await bodyJson(req);if(!['approve','reject'].includes(p.decision))return error(res,400,'INVALID_DECISION','Decision must be approve or reject.');const approval=db.db.prepare('SELECT * FROM approvals WHERE id=?').get(approvalMatch[1]);if(!approval)return error(res,404,'APPROVAL_NOT_FOUND','Approval was not found.');if(approval.approver_role!==actor.user.role)return error(res,403,'WRONG_APPROVER','This approval belongs to a different stakeholder role.');if(approval.requested_by===actor.user.id)return error(res,403,'SELF_APPROVAL','The requester cannot approve their own request.');if(approval.status!=='pending')return error(res,409,'ALREADY_DECIDED','This approval has already been decided.');const decided=db.decideApproval(approval.id,actor.user.id,p.decision);return json(res,200,{approval:decided});
    }
    return error(res,404,'API_NOT_FOUND','API route not found.');
  }

  if(req.method!=='GET'&&req.method!=='HEAD')return error(res,405,'METHOD_NOT_ALLOWED','Static files are read-only.');
  const file=getStaticPath(pathname);if(!file)return error(res,404,'NOT_FOUND','Not found.');
  fs.readFile(file,(err,data)=>{if(err){res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});return res.end('Not found');}res.writeHead(200,{'Content-Type':TYPES[path.extname(file)]||'application/octet-stream'});if(req.method==='HEAD')return res.end();res.end(data)});
}

const server=http.createServer((req,res)=>{Promise.resolve(route(req,res)).catch(errorValue=>{if(res.headersSent)return res.destroy();const status=errorValue.status||500;error(res,status,errorValue.code||'INTERNAL_ERROR',status===500?'The server could not complete the request.':errorValue.message);if(status===500)process.stderr.write(`${new Date().toISOString()} ${errorValue.stack||errorValue}\n`)})});
const port=Number(process.env.PORT)||4173;const host=process.env.HOST||'127.0.0.1';
server.listen(port,host,()=>console.log(`Resolve AI Workbench (${ai.aiConfigured()?'configured AI + fallback':'rules fallback'}) at http://${host}:${port}`));
function shutdown(){server.close(()=>{db.close();process.exit(0)})}
process.on('SIGINT',shutdown);process.on('SIGTERM',shutdown);
module.exports={server};
