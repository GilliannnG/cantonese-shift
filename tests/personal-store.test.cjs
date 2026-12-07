const {test}=require('node:test');
const assert=require('node:assert/strict');
const store=require(require('node:fs').existsSync(require('node:path').join(__dirname,'../dist/personal-store.js'))?'../dist/personal-store.js':'../overrides/web/personal-store.js');
const note=(id,text,extra={})=>store.entry({id:'u-'+id.padEnd(8,'0'),kind:'phrase',text,...extra});
test('backup round trip preserves personal notes and stable progress keys',()=>{
 const entry=note('first','呢個走冰',{meaning:'这个不要冰',jyutping:'ni1 go3 zau2 bing1'});
 const restored=store.backup(JSON.parse(JSON.stringify({format:'canto-personal-backup',version:1,entries:[entry],progress:{saved:[0,entry.id,'bogus',128],done:[entry.id]}})));
 assert.deepEqual(restored.entries,[entry]);assert.deepEqual(restored.progress.saved,[0,entry.id]);assert.deepEqual(restored.progress.done,[entry.id]);
});
test('merge skips duplicate text without overwriting edits and remaps progress',()=>{
 const local=note('local','呢個走冰',{meaning:'本机已修改'}),remote=note('remote','呢個走冰',{meaning:'旧备份'}),fresh=note('fresh','唔該等一陣');
 const merged=store.merge([local],[remote,fresh]);assert.equal(merged.added,1);assert.equal(merged.skipped,1);assert.equal(merged.entries[0].meaning,'本机已修改');assert.equal(merged.mapping.get(remote.id),local.id);
 assert.deepEqual(store.merge(merged.entries,[remote,fresh]).entries,merged.entries);
});
test('malformed, conflicting and excessive imports fail before changing existing notes',()=>{
 const local=[note('local','原句')];const before=JSON.stringify(local);
 assert.throws(()=>store.merge(local,[{...local[0],text:'不同内容'}]),/冲突/);
 assert.throws(()=>store.list([{...local[0],text:5}]));assert.throws(()=>store.list([{...local[0],kind:'javascript'}]));
 assert.throws(()=>store.list([{...local[0],text:'x'.repeat(301)}]));assert.throws(()=>store.list(Array(2001).fill(local[0])));
 assert.throws(()=>store.backup({format:'random',entries:local}));assert.equal(JSON.stringify(local),before);
});
test('HTML-like text stays plain data and unknown fields are discarded',()=>{
 const entry=note('unsafe','<img src=x onerror=alert(1)>',{admin:true,category:'厨房'});
 assert.equal(entry.text,'<img src=x onerror=alert(1)>');assert.equal(Object.hasOwn(entry,'admin'),false);
});

test('candidate provenance survives backup and cannot certify itself as reviewed',()=>{
 const entry=note('source','可唔可以講多次？',{origin:{source:'library',sourceId:'builtin-34',query:'请对方再说一次',reviewStatus:'verified'}});
 assert.equal(entry.origin.reviewStatus,'unreviewed');
 const restored=store.backup({format:'canto-personal-backup',version:1,entries:[entry]});
 assert.equal(restored.entries[0].origin.sourceId,'builtin-34');
});
