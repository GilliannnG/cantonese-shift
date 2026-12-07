// Local UI integration fixture only. This does not call DeepSeek or produce real model output.
import http from 'node:http';
const candidate={cantonese:'唔該，講慢啲。',jyutping:'m4 goi1 gong2 maan6 di1',meaning:'麻烦说慢一点。',scenario:'听不懂',explanation:'测试夹具，不是真实 AI 结果。',uncertainties:['仅用于验证界面流程，不能作语言评估']};
http.createServer(async(req,res)=>{
 const origin=req.headers.origin;
 if(!['http://127.0.0.1:8766','http://localhost:8766'].includes(origin)){res.writeHead(403);res.end();return;}
 const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Content-Type,Authorization','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Content-Type':'application/json','Cache-Control':'no-store'};
 if(req.method==='OPTIONS'){res.writeHead(204,headers);res.end();return;}
 if(req.url==='/health'){res.writeHead(200,headers);res.end(JSON.stringify({ready:true,service:'canto-translate'}));return;}
 let body='';for await(const chunk of req)body+=chunk;const {query}=JSON.parse(body);
 if(query==='触发错误'){res.writeHead(502,headers);res.end(JSON.stringify({error:{message:'测试：上游服务失败，输入保留'}}));return;}
 if(query==='测试澄清'){res.writeHead(200,headers);res.end(JSON.stringify({needsClarification:true,question:'测试：请先说明对谁说。',candidates:[]}));return;}
 const send=()=>{res.writeHead(200,headers);res.end(JSON.stringify({needsClarification:false,question:'',candidates:[candidate],provenance:{model:'TEST FIXTURE — 非真实模型',promptVersion:'fixture-only',generatedAt:new Date().toISOString()},metrics:{latencyMs:1,inputTokens:0,outputTokens:0},requestID:'fixture-request'}));};
 if(query==='测试取消')setTimeout(send,1500);else send();
}).listen(8788,'127.0.0.1',()=>console.log('UI fixture at http://127.0.0.1:8788 — no provider calls'));
