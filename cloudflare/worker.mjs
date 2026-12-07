import {DurableObject} from 'cloudflare:workers';
import {translate,APIError} from '../server/translate.mjs';
import phrases from '../server/data/phrases.json';
import {reserveQuota,releaseQuota} from './quota.mjs';
const json=(status,payload,headers={})=>new Response(JSON.stringify(payload),{status,headers:{'Content-Type':'application/json;charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});
function configured(env){return !!env.DEEPSEEK_API_KEY&&typeof env.CANTO_ACCESS_TOKEN==='string'&&env.CANTO_ACCESS_TOKEN.length>=24&&!!env.CANTO_BUDGET;}
async function authorized(header,token){
 if(!header||!token)return false;
 const encoder=new TextEncoder();const [a,b]=await Promise.all([header,'Bearer '+token].map(value=>crypto.subtle.digest('SHA-256',encoder.encode(value))));
 const aa=new Uint8Array(a),bb=new Uint8Array(b);let difference=0;for(let i=0;i<aa.length;i++)difference|=aa[i]^bb[i];return difference===0;
}
async function input(request){
 if(!(request.headers.get('content-type')||'').startsWith('application/json'))throw new APIError(415,'content_type','请发送 JSON 请求。');
 if(Number(request.headers.get('content-length'))>4096)throw new APIError(413,'too_large','请求内容过长。');
 const reader=request.body?.getReader();if(!reader)throw new APIError(400,'invalid_json','请求内容为空。');
 const chunks=[];let size=0;
 while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4096){await reader.cancel();throw new APIError(413,'too_large','请求内容过长。');}chunks.push(value);}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
 let data;try{data=JSON.parse(new TextDecoder().decode(bytes));}catch{throw new APIError(400,'invalid_json','请求不是有效的 JSON。');}
 if(!data||typeof data.query!=='string'||!data.query.trim()||data.query.length>300||data.scenario!=null&&(typeof data.scenario!=='string'||data.scenario.length>40))throw new APIError(400,'invalid_input','请输入 1–300 个字，场景最多 40 个字。');
 return {query:data.query.trim(),scenario:data.scenario||''};
}
export default {
 async fetch(request,env){
  const url=new URL(request.url),origin=request.headers.get('Origin');
  const allowed=new Set((env.CANTO_ALLOWED_ORIGINS||'https://gilliannng.github.io').split(',').map(x=>x.trim()).filter(Boolean));
  if(origin&&!allowed.has(origin))return json(403,{error:{code:'origin_denied',message:'此网页尚未获准连接这个服务。'}});
  const headers=origin?{'Access-Control-Allow-Origin':origin,'Vary':'Origin','Access-Control-Allow-Headers':'Content-Type,Authorization','Access-Control-Allow-Methods':'GET,POST,OPTIONS'}:{};
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(url.pathname==='/health'&&request.method==='GET')return json(200,{ready:configured(env),service:'canto-translate',version:2,platform:'cloudflare-workers'},headers);
  if(url.pathname!=='/api/translate'||request.method!=='POST')return json(404,{error:{code:'not_found',message:'接口不存在。'}},headers);
  const requestID=crypto.randomUUID();
  try{
   if(!configured(env))throw new APIError(503,'not_configured','AI 后端尚未完成密钥配置；本机词库仍可查询。');
   if(!await authorized(request.headers.get('Authorization'),env.CANTO_ACCESS_TOKEN))throw new APIError(401,'unauthorized','连接口令不正确，请检查 AI 连接设置。');
   const body=await input(request);
   const id=env.CANTO_BUDGET.idFromName('personal-shared-quota-v1');
   const result=await env.CANTO_BUDGET.get(id).fetch('https://internal/translate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,requestID}),signal:request.signal});
   return new Response(result.body,{status:result.status,headers:{...Object.fromEntries(result.headers),...headers}});
  }catch(error){return json(error instanceof APIError?error.status:503,{error:{code:error instanceof APIError?error.code:'service_unavailable',message:error instanceof APIError?error.message:'AI 服务暂时不可用，请稍后重试。'},requestID},headers);}
 }
};
export class CantoBudget extends DurableObject {
 constructor(ctx,env){super(ctx,env);this.ctx=ctx;this.env=env;}
 async fetch(request){
  const {query,scenario,requestID}=await request.json();let reserved=false;const started=performance.now();
  try{
   await this.ctx.storage.transaction(async txn=>{
    const previous=await txn.get('quota');const next=reserveQuota(previous,{requestID,limit:Number(this.env.CANTO_DAILY_LIMIT||30)});await txn.put('quota',next);
   });reserved=true;
   const result=await translate({query,scenario,apiKey:this.env.DEEPSEEK_API_KEY,model:this.env.DEEPSEEK_MODEL||'deepseek-flash',phrases,signal:request.signal});
   console.log(JSON.stringify({requestID,status:200,...result.metrics,model:result.provenance.model}));
   return json(200,{...result,requestID});
  }catch(error){const status=error instanceof APIError?error.status:503;console.log(JSON.stringify({requestID,status,latencyMs:Math.round(performance.now()-started)}));return json(status,{error:{code:error instanceof APIError?error.code:'service_unavailable',message:error instanceof APIError?error.message:'AI 服务暂时不可用，请稍后重试。'},requestID});}
  finally{
   if(reserved){try{await this.ctx.storage.transaction(async txn=>{const state=await txn.get('quota');if(state)await txn.put('quota',releaseQuota(state,requestID));});}catch{/* An expired lease is pruned at the next request; fail closed until then. */}}
  }
 }
}
