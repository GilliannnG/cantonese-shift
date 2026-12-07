const fs=require('node:fs'),path=require('node:path');
const core=require('../shared/assistant-core.cjs');
const phrases=JSON.parse(fs.readFileSync(path.join(__dirname,'../server/data/phrases.json')));
const cases=JSON.parse(fs.readFileSync(path.join(__dirname,'cases.json')));
const rows=cases.map(item=>{
 const baseline=phrases.map((p,id)=>({p,id})).filter(({p})=>core.normalize(p.slice(0,5).join(' ')).includes(core.normalize(item.query))).map(({id})=>id);
 const result=core.retrieve(item.query,phrases);
 return {...item,baseline:baseline.slice(0,3),actual:result.map(r=>r.id),exact:result.filter(r=>r.match==='exact').map(r=>r.id),baselineHit:item.expected.some(id=>baseline.slice(0,3).includes(id)),hit:item.expected.some(id=>result.some(r=>r.id===id))};
});
const positives=rows.filter(r=>r.expected.length),negatives=rows.filter(r=>!r.expected.length);
const report={generatedAt:new Date().toISOString(),scope:'30 条手写回归用例；部分与查询别名重合。不是独立盲测，不衡量粤语、粤拼或音频准确率；未调用真实 DeepSeek。',cases:rows.length,positiveCases:positives.length,negativeCases:negatives.length,baselineTop3Hits:positives.filter(r=>r.baselineHit).length,retrievalTop3Hits:positives.filter(r=>r.hit).length,negativeExactMatches:negatives.filter(r=>r.exact.length).length,rows};
fs.writeFileSync(path.join(__dirname,'report.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify({...report,rows:undefined},null,2));
if(report.negativeExactMatches)process.exitCode=1;
