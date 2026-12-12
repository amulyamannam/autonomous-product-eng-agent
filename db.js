const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { fixtures: knowledgeFixtures } = require('./knowledge.js');

const dbPath = path.resolve(process.env.DB_PATH || path.join(__dirname, 'data', 'resolve.sqlite'));
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new DatabaseSync(dbPath);
db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_salt TEXT NOT NULL,
  password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('requester','product','engineering','compliance')),
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf_token TEXT NOT NULL, expires_at INTEGER NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS cases (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, summary TEXT NOT NULL, type TEXT NOT NULL,
  status TEXT NOT NULL, created_by TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL, fixture_json TEXT, prd_json TEXT, duplicate_of TEXT REFERENCES cases(id)
);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT, case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  role TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, case_id TEXT REFERENCES cases(id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL REFERENCES users(id), event_type TEXT NOT NULL,
  detail_json TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS knowledge (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, category TEXT NOT NULL, source TEXT NOT NULL,
  scope TEXT NOT NULL, updated TEXT NOT NULL, status TEXT NOT NULL, summary TEXT NOT NULL,
  body TEXT NOT NULL, created_by TEXT REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS approvals (
  id TEXT PRIMARY KEY, case_id TEXT NOT NULL REFERENCES cases(id), requested_by TEXT NOT NULL REFERENCES users(id),
  approver_role TEXT NOT NULL, status TEXT NOT NULL, decision TEXT, decided_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL, decided_at TEXT
);
CREATE TABLE IF NOT EXISTS tickets (
  id TEXT PRIMARY KEY, case_id TEXT NOT NULL REFERENCES cases(id), title TEXT NOT NULL,
  status TEXT NOT NULL, created_by TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL
);
`);

const now = () => new Date().toISOString();
const id = (prefix) => `${prefix}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
const hashPassword = (password, salt) => crypto.scryptSync(password, salt, 64).toString('hex');

function seedUsers() {
  if (db.prepare('SELECT count(*) AS n FROM users').get().n) return;
  const roles = ['requester', 'product', 'engineering', 'compliance'];
  const password = process.env.DEMO_PASSWORD || 'Demo-Resolve-2026!';
  const insert = db.prepare('INSERT INTO users(id,email,password_salt,password_hash,role,created_at) VALUES(?,?,?,?,?,?)');
  for (const role of roles) {
    const salt = crypto.randomBytes(16).toString('hex');
    insert.run(`demo-${role}`, `${role}@resolve.local`, salt, hashPassword(password, salt), role, now());
  }
}

function seedKnowledge() {
  const insert = db.prepare('INSERT OR IGNORE INTO knowledge(id,title,category,source,scope,updated,status,summary,body) VALUES(?,?,?,?,?,?,?,?,?)');
  for (const item of knowledgeFixtures) insert.run(item.id,item.title,item.category,item.source,item.scope,item.updated,item.status,item.summary,item.body);
}

function seedCases() {
  if (db.prepare('SELECT count(*) AS n FROM cases').get().n) return;
  const entries = [
    ['REQ-284','Collection dashboard shows incorrect numbers','The collection dashboard is showing incorrect numbers.','bug','investigating',{intro:'Which number is off, for what date range, and what are you comparing it with?',evidence:['Dashboard total: ₹42.8L for Oct 18, as of 09:15 IST. Source: KB-001','Finance export: ₹41.2L for the same date and filters.','Ledger API confirms ₹41.2L; a late ₹1.6L adjustment posted at 09:08. Source: KB-006','Dashboard cache refresh interval is 30 minutes. Source: KB-001'],expected:'The ledger and export agree; the dashboard snapshot is stale. Refresh the read model in the sandbox and reconcile totals.'}],
    ['REQ-283','AI to improve agent productivity','We need AI to improve agent productivity.','feature','waiting',{intro:'Which agent group is the priority, and what outcome should improve?',evidence:['Call summaries are available to pilot teams. Source: KB-003','Demo discovery baseline: after-call work averages 94 seconds per connected call; verify with stakeholders.','No target or guardrail is approved.','Dependencies include consent, transcripts, and CRM review. Source: KB-003']}],
    ['REQ-281','Agents cannot call customers after 7 PM','The system is not allowing agents to call customers after 7 PM. Please fix this.','bug','investigating',{intro:'Which region and cohort are affected, and did calls work after 7 PM before?',evidence:['India collections outbound quiet hours begin at 19:00 customer-local time. Source: KB-002','Workspace policy is enabled; no dialer failure is present. Source: KB-002','Policy changes require Compliance approval.']}],
    ['REQ-278','Call recording retention period','Product asks for 180 days; Compliance requires 90 days for the same recording store.','feature','review',{intro:'Which scope or policy owner should resolve these conflicting decisions?',evidence:['Product brief v3: retain call recordings for 180 days. Source: KB-004, decision A','Compliance note: retain for 90 days. Source: KB-004, decision B','Both statements refer to the same India collections recording store.']}],
    ['REQ-276','Retry failed payment reminders','An automated fix was proposed, but tests fail on duplicate retries.','bug','waiting',{intro:'Should a retry be allowed after the provider returns an ambiguous timeout?',evidence:['Timeout followed by a delayed success sends two reminders. Source: KB-005','The proposed retry has no idempotency key. Source: KB-005','No code change has been made in this sandbox.'],test:{name:'duplicate-reminder-idempotency',result:'failed',detail:'A delayed provider success after timeout creates a duplicate reminder.'}}]
  ];
  const insert=db.prepare('INSERT INTO cases(id,title,summary,type,status,created_by,created_at,updated_at,fixture_json) VALUES(?,?,?,?,?,?,?,?,?)');
  const message=db.prepare('INSERT INTO messages(case_id,role,body,created_at) VALUES(?,?,?,?)');
  const event=db.prepare('INSERT INTO events(case_id,actor_id,event_type,detail_json,created_at) VALUES(?,?,?,?,?)');
  for(const [caseId,title,summary,type,status,fixture] of entries){
    insert.run(caseId,title,summary,type,status,'demo-requester',now(),now(),JSON.stringify(fixture));
    message.run(caseId,'assistant',fixture.intro,now());
    event.run(caseId,'demo-requester','case_seeded',JSON.stringify({source:'assignment demo fixture'}),now());
  }
}
seedUsers(); seedKnowledge(); seedCases();

function getUserByEmail(email){return db.prepare('SELECT * FROM users WHERE email=?').get(email.toLowerCase())||null}
function getUserById(userId){return db.prepare('SELECT id,email,role,created_at FROM users WHERE id=?').get(userId)||null}
function createUser(email,password){const normalized=email.trim().toLowerCase();const salt=crypto.randomBytes(16).toString('hex');const userId=id('USR');db.prepare('INSERT INTO users(id,email,password_salt,password_hash,role,created_at) VALUES(?,?,?,?,?,?)').run(userId,normalized,salt,hashPassword(password,salt),'requester',now());return getUserById(userId)}
function verifyPassword(user,password){if(!user)return false;const actual=Buffer.from(hashPassword(password,user.password_salt),'hex');const expected=Buffer.from(user.password_hash,'hex');return actual.length===expected.length&&crypto.timingSafeEqual(actual,expected)}
function createSession(userId){const token=crypto.randomBytes(32).toString('base64url');const csrf=crypto.randomBytes(24).toString('base64url');const expires=Date.now()+8*60*60*1000;db.prepare('INSERT INTO sessions(token_hash,user_id,csrf_token,expires_at,created_at) VALUES(?,?,?,?,?)').run(crypto.createHash('sha256').update(token).digest('hex'),userId,csrf,expires,now());return{token,csrf,expires}}
function getSession(token){if(!token)return null;const tokenHash=crypto.createHash('sha256').update(token).digest('hex');const row=db.prepare('SELECT s.csrf_token,s.expires_at,u.id,u.email,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=?').get(tokenHash);if(!row)return null;if(row.expires_at<Date.now()){db.prepare('DELETE FROM sessions WHERE token_hash=?').run(tokenHash);return null}return{csrf:row.csrf_token,expires:row.expires_at,user:{id:row.id,email:row.email,role:row.role}}}
function deleteSession(token){if(token)db.prepare('DELETE FROM sessions WHERE token_hash=?').run(crypto.createHash('sha256').update(token).digest('hex'))}
function listCases(){return db.prepare('SELECT id,title,summary,type,status,created_by,created_at,updated_at,duplicate_of FROM cases ORDER BY updated_at DESC').all()}
function getCase(caseId){const row=db.prepare('SELECT * FROM cases WHERE id=?').get(caseId);if(!row)return null;return{...row,fixture:row.fixture_json?JSON.parse(row.fixture_json):{},prd:row.prd_json?JSON.parse(row.prd_json):null,messages:db.prepare('SELECT id,role,body,created_at FROM messages WHERE case_id=? ORDER BY id').all(caseId),events:db.prepare('SELECT e.id,e.event_type,e.detail_json,e.created_at,u.email,u.role FROM events e JOIN users u ON u.id=e.actor_id WHERE e.case_id=? ORDER BY e.id').all(caseId).map(x=>({...x,detail:JSON.parse(x.detail_json)})),approvals:db.prepare('SELECT * FROM approvals WHERE case_id=? ORDER BY created_at').all(caseId),tickets:db.prepare('SELECT * FROM tickets WHERE case_id=? ORDER BY created_at').all(caseId)}}
function createCase({title,summary,type,createdBy,duplicateOf=null}){const caseId=id('REQ'),timestamp=now();db.prepare('INSERT INTO cases(id,title,summary,type,status,created_by,created_at,updated_at,duplicate_of) VALUES(?,?,?,?,?,?,?,?,?)').run(caseId,title,summary,type,'investigating',createdBy,timestamp,timestamp,duplicateOf);addEvent(caseId,createdBy,'request_created',{classification:type,duplicateOf});return getCase(caseId)}
function addMessage(caseId,role,body){db.prepare('INSERT INTO messages(case_id,role,body,created_at) VALUES(?,?,?,?)').run(caseId,role,body,now());db.prepare('UPDATE cases SET updated_at=? WHERE id=?').run(now(),caseId)}
function addEvent(caseId,actorId,eventType,detail){db.prepare('INSERT INTO events(case_id,actor_id,event_type,detail_json,created_at) VALUES(?,?,?,?,?)').run(caseId,actorId,eventType,JSON.stringify(detail),now());if(caseId)db.prepare('UPDATE cases SET updated_at=? WHERE id=?').run(now(),caseId)}
function updateCase(caseId,fields){const allowed=['status','type','prd_json'];const set=[];const values=[];for(const key of allowed)if(Object.hasOwn(fields,key)){set.push(`${key}=?`);values.push(fields[key])}if(!set.length)return;set.push('updated_at=?');values.push(now(),caseId);db.prepare(`UPDATE cases SET ${set.join(',')} WHERE id=?`).run(...values)}
function listKnowledge(){return db.prepare('SELECT id,title,category,source,scope,updated,status,summary,body FROM knowledge ORDER BY updated DESC,id').all()}
function addKnowledge(item,userId){const itemId=id('KB');db.prepare('INSERT INTO knowledge(id,title,category,source,scope,updated,status,summary,body,created_by) VALUES(?,?,?,?,?,?,?,?,?,?)').run(itemId,item.title,item.category,item.source,item.scope,now().slice(0,10),'review',item.summary,item.body,userId);return db.prepare('SELECT * FROM knowledge WHERE id=?').get(itemId)}
function findDuplicate(title,summary){const normalized=(title+' '+summary).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim().split(/\s+/).filter(x=>x.length>3);if(!normalized.length)return null;const existing=listCases();let best=null,bestScore=0;for(const item of existing){const terms=new Set((item.title+' '+item.summary).toLowerCase().replace(/[^a-z0-9]+/g,' ').split(/\s+/));const score=normalized.filter(x=>terms.has(x)).length/normalized.length;if(score>bestScore){best=item;bestScore=score}}return bestScore>=0.65?{case:best,score:Math.round(bestScore*100)/100}:null}
function createApproval(caseId,requester,role){const approvalId=id('APR');db.prepare('INSERT INTO approvals(id,case_id,requested_by,approver_role,status,created_at) VALUES(?,?,?,?,?,?)').run(approvalId,caseId,requester,role,'pending',now());addEvent(caseId,requester,'approval_requested',{approvalId,approverRole:role});return db.prepare('SELECT * FROM approvals WHERE id=?').get(approvalId)}
function decideApproval(approvalId,userId,decision){const approval=db.prepare('SELECT * FROM approvals WHERE id=?').get(approvalId);if(!approval)return null;db.prepare('UPDATE approvals SET status=?,decision=?,decided_by=?,decided_at=? WHERE id=?').run(decision==='approve'?'approved':'rejected',decision,userId,now(),approvalId);addEvent(approval.case_id,userId,'approval_decided',{approvalId,decision});return db.prepare('SELECT * FROM approvals WHERE id=?').get(approvalId)}
function createTicket(caseId,userId,title){const ticketId=id('TKT');db.prepare('INSERT INTO tickets(id,case_id,title,status,created_by,created_at) VALUES(?,?,?,?,?,?)').run(ticketId,caseId,title,'open',userId,now());addEvent(caseId,userId,'ticket_created',{ticketId,title});return db.prepare('SELECT * FROM tickets WHERE id=?').get(ticketId)}
function close(){db.close()}
module.exports={db,now,id,hashPassword,getUserByEmail,getUserById,createUser,verifyPassword,createSession,getSession,deleteSession,listCases,getCase,createCase,addMessage,addEvent,updateCase,listKnowledge,addKnowledge,findDuplicate,createApproval,decideApproval,createTicket,close};
