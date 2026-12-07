import core from '../shared/assistant-core.cjs';
export class APIError extends Error {constructor(status,code,message){super(message);this.status=status;this.code=code;}}
export async function translate({query,scenario='',apiKey,model='deepseek-flash',phrases,fetchImpl=fetch,signal}){
  if(typeof query!=='string'||!query.trim()||query.length>300||typeof scenario!=='string'||scenario.length>40)throw new APIError(400,'invalid_input','请输入 1–300 个字，场景最多 40 个字。');
  if(!apiKey)throw new APIError(503,'not_configured','AI 服务尚未配置，仍可查询本机词库。');
  const references=core.retrieve(query,phrases).map(({id,cantonese,jyutping,meaning})=>({id,cantonese,jyutping,meaning,reviewStatus:'unreviewed'}));
  const started=performance.now();let response;
  try{
    response=await fetchImpl('https://api.deepseek.com/chat/completions',{
      method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${apiKey}`},
      body:JSON.stringify({model,messages:[{role:'system',content:core.systemPrompt()},{role:'user',content:JSON.stringify({query:query.trim(),scenario,references})}],response_format:{type:'json_object'},thinking:{type:'disabled'},max_tokens:1400,stream:false}),
      signal:AbortSignal.any([AbortSignal.timeout(25000),...(signal?[signal]:[])])
    });
  }catch(error){throw new APIError(error.name==='TimeoutError'||error.name==='AbortError'?504:502,'upstream_unavailable','AI 服务暂时没有响应；你的输入仍保留，可以重试或先保存需求。');}
  if(!response.ok){
    if(response.status===401||response.status===403)throw new APIError(503,'provider_auth','后端的 DeepSeek 密钥不可用，请检查服务配置。');
    if(response.status===402)throw new APIError(503,'provider_balance','DeepSeek 账户余额不足；词库查询仍可使用。');
    if(response.status===429)throw new APIError(429,'provider_busy','DeepSeek 当前请求较多，请稍后重试。');
    throw new APIError(502,'provider_error','DeepSeek 返回错误，未生成结果。');
  }
  let payload,result;
  try{
    const body=await response.text();if(body.length>100000)throw Error('large');payload=JSON.parse(body);
    const content=payload.choices?.[0]?.message?.content;
    if(payload.choices?.[0]?.finish_reason!=='stop'||typeof content!=='string'||!content.trim())throw Error('empty or truncated');
    result=core.validateOutput(JSON.parse(content));
  }catch(error){throw new APIError(502,'invalid_output','这次生成结果不完整或未通过格式检查，未作为词卡展示。可修改问题后重试。');}
  return {...result,provenance:{source:'ai',provider:'DeepSeek',model,promptVersion:core.VERSION,generatedAt:new Date().toISOString(),reviewStatus:'unreviewed'},metrics:{latencyMs:Math.round(performance.now()-started),inputTokens:Number(payload.usage?.prompt_tokens)||0,outputTokens:Number(payload.usage?.completion_tokens)||0}};
}
