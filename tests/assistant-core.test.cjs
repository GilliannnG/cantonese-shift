const {test}=require('node:test'),assert=require('node:assert/strict');
const core=require('../shared/assistant-core.cjs'),corpus=require('../server/data/phrases.json');
test('quantity, negation and temperature do not become the opposite exact intent',()=>{
 for(const [query,right,wrong] of [['冰块少一点',21,20],['完全不加冰',20,21],['六块鸡块',58,59],['九块鸡块',59,58],['冰奶茶',75,76],['热奶茶',76,75]]){const result=core.retrieve(query,corpus);assert.equal(result[0].id,right);assert.equal(result[0].match,'exact');assert.equal(result.some(r=>r.id===wrong&&r.match==='exact'),false);}
});
test('unsupported quantities and promises never become exact library matches',()=>{for(const query of ['七块麦乐鸡','免费升级大餐','保证没有过敏原'])assert.equal(core.retrieve(query,corpus).some(r=>r.match==='exact'),false);});
test('retrieval keeps corpus provenance and never certifies pronunciation',()=>{const result=core.retrieve('请稍等',corpus)[0];assert.equal(result.id,6);assert.equal(result.source,'library');assert.equal(result.reviewStatus,'unreviewed');assert.equal(core.checkJyutping(result.jyutping,result.cantonese).pronunciationVerified,false);});
test('Jyutping formatting can reject invalid tones but does not prove actual syllables',()=>{assert.equal(core.checkJyutping('m9 goi1','唔該').format,false);assert.equal(core.checkJyutping('m4 goi1','唔該').format,true);assert.equal(core.checkJyutping('notreal1','我').pronunciationVerified,false);});
