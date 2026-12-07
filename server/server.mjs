import http from 'node:http';
import {readFileSync,writeFileSync,mkdirSync,existsSync,renameSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {timingSafeEqual,createHash,randomUUID} from 'node:crypto';
import {APIError,translate} from './translate.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const phrases=JSON.parse(readFileSync(path.join(root,'server/data/phrases.json'),'utf8'));
const port=Number(process.env.PORT||8787),host=process.env.HOST||'127.0.0.1';
const access=process.env.CANTO_ACCESS_TOKEN||'',apiKey=process.env.DEEPSEEK_API_KEY||'';
const origins=new Set((process.env.CANTO_ALLOWED_ORIGINS||'https://gilliannng.github.io,http://127.0.0.1:8766').split(',').map(x=>x.trim()).filter(Boolean));
const dayLimit=Number(process.env.CANTO_DAILY_LIMIT||30);
if(!Number.isInteger(dayLimit)||dayLimit<1||dayLimit>1000)throw Error('CANTO_DAILY_LIMIT must be 1–1000.');
if(access&&access.length<24)throw Error('CANTO_ACCESS_TOKEN must contain at least 24 characters.');
const runtime=path.resolve(process.env.CANTO_STATE_DIR||path.join(root,'.runtime'));
mkdirSync(runtime,{recursive:true,mode:0o700});
const budgetPath=path.join(runtime,'budget.json');let budget;
try{budget=existsSync(budgetPath)?JSON.parse(readFileSync(budgetPath,'utf8')):{day:'',count:0};if(typeof budget.day!=='string'||!Number.isInteger(budget.count)||budget.count<0)throw Error();}
catch{throw Error('Cannot read the budget state; AI calls are disabled until state is repaired.');}
let minute=[];let inflight=0;
function reserve(){
  const now=Date.now(),day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Hong_Kong'}).format(new Date(now));minute=minute.filter(time=>now-time<60000);
  if(minute.length>=5||inflight>=2)throw new APIError(429,'rate_limit','请求太快，请稍后再试。');
  const next={day,count:(budget.day===day?budget.count:0)+1};
  if(next.count>dayLimit)throw new APIError(429,'daily_limit','今天的 AI 调用次数已用完；本机词库仍可查询。');
  // Reserve before requesting: retries and failures also consume quota, preventing unbounded retries.
  const tmp=budgetPath+'.tmp';writeFileSync(tmp,JSON.stringify(next),{mode:0o600});renameSync(tmp,budgetPath);budget=next;minute.push(now);
}
function authorized(value){const a=createHash('sha256').update(value||'').digest(),b=createHash('sha256').update('Bearer '+access).digest();return !!access&&timingSafeEqual(a,b);}
function json(res,status,payload,headers){res.writeHead(status,{'Content-Type':'application/json;charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers});res.end(JSON.stringify(payload));}
async function readJSON(req){let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>4096)throw new APIError(413,'too_large','请求内容过长。');}try{return JSON.parse(body);}catch{throw new APIError(400,'invalid_json','请求不是有效的 JSON。');}}
const server=http.createServer(async(req,res)=>{
  const origin=req.headers.origin;
  if(origin&&!origins.has(origin)){json(res,403,{error:{code:'origin_denied',message:'此网页尚未获准连接这个服务。'}},{});return;}
  const headers=origin?{'Access-Control-Allow-Origin':origin,'Vary':'Origin','Access-Control-Allow-Headers':'Content-Type,Authorization','Access-Control-Allow-Methods':'POST,OPTIONS,GET'}:{};
  if(req.method==='OPTIONS'){res.writeHead(204,headers);res.end();return;}
  if(req.url==='/health'&&req.method==='GET'){json(res,200,{ready:!!apiKey&&access.length>=24,service:'canto-translate',version:1},headers);return;}
  if(req.url!=='/api/translate'||req.method!=='POST'){json(res,404,{error:{code:'not_found',message:'接口不存在。'}},headers);return;}
  const requestID=randomUUID();const started=performance.now();let active=false;
  try{
    if(!apiKey||access.length<24)throw new APIError(503,'not_configured','AI 后端尚未完成配置。');
    if(!authorized(req.headers.authorization))throw new APIError(401,'unauthorized','连接口令不正确，请在 AI 连接设置中检查。');
    if(!String(req.headers['content-type']||'').startsWith('application/json'))throw new APIError(415,'content_type','请发送 JSON 请求。');
    const input=await readJSON(req);
    if(typeof input.query!=='string'||!input.query.trim()||input.query.length>300||input.scenario!=null&&(typeof input.scenario!=='string'||input.scenario.length>40))throw new APIError(400,'invalid_input','请输入 1–300 个字，场景最多 40 个字。');
    reserve();inflight++;active=true;
    const cancel=new AbortController();res.on('close',()=>{if(!res.writableEnded)cancel.abort();});
    const result=await translate({signal:cancel.signal,query:input.query,scenario:input.scenario||'',apiKey,model:process.env.DEEPSEEK_MODEL||'deepseek-flash',phrases});
    json(res,200,{...result,requestID},headers);
    // No prompts, translations, API keys or access tokens are logged.
    console.log(JSON.stringify({requestID,status:200,latencyMs:result.metrics.latencyMs,inputTokens:result.metrics.inputTokens,outputTokens:result.metrics.outputTokens,model:result.provenance.model}));
  }catch(error){const status=error instanceof APIError?error.status:500;json(res,status,{error:{code:error instanceof APIError?error.code:'internal_error',message:error instanceof APIError?error.message:'服务暂时无法处理请求。'},requestID},headers);console.log(JSON.stringify({requestID,status,latencyMs:Math.round(performance.now()-started)}));}
  finally{if(active)inflight--;}
});
server.listen(port,host,()=>console.log(`Cantonese backend listening at http://${host}:${server.address().port}; configured=${!!apiKey&&access.length>=24}`));
