// Preload ONLY in tests: intercept the provider URL while preserving other fetch requests.
const realFetch=globalThis.fetch;
globalThis.fetch=async(url,options)=>{
 if(String(url)!=='https://api.deepseek.com/chat/completions')return realFetch(url,options);
 return new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify({needs_clarification:false,question:'',candidates:[{cantonese:'唔該，講慢啲。',jyutping:'m4 goi1 gong2 maan6 di1',meaning:'麻烦说慢一点。',scenario:'听不懂',explanation:'HTTP 集成测试数据，不是真实模型输出。',uncertainties:['需要人工核对']}]})}}],usage:{prompt_tokens:1,completion_tokens:1}}));
};
