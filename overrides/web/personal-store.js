/* Shared validation for local notes and user-selected backup files. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CantoPersonalStore=api;})(typeof window==='object'?window:this,function(){
  const KEY='canto-personal-v1',LIMIT=2000;
  const kinds=new Set(['phrase','sound','request']);
  function clean(value,max,required=false){
    if(value==null&&!required)return '';
    if(typeof value!=='string')throw Error('备份中有格式不正确的文字。');
    const result=value.trim();
    if((required&&!result)||result.length>max)throw Error(`每句需要 1–${max} 个字，其他字段也请保持简短。`);
    return result;
  }
  function entry(raw){
    if(!raw||typeof raw!=='object'||Array.isArray(raw)||!/^u-[a-zA-Z0-9-]{8,80}$/.test(raw.id)||!kinds.has(raw.kind))throw Error('词条格式不正确，请使用本助手导出的备份。');
    const result={id:raw.id,kind:raw.kind,text:clean(raw.text,300,true),meaning:clean(raw.meaning,500),jyutping:clean(raw.jyutping,1000),category:clean(raw.category,30)||'未分类',note:clean(raw.note,1000),createdAt:clean(raw.createdAt,40),updatedAt:clean(raw.updatedAt,40)};
    if(raw.origin!=null){
      const o=raw.origin;if(!o||!['library','ai'].includes(o.source))throw Error('词条来源格式不正确。');
      result.origin={source:o.source,sourceId:clean(o.sourceId,80),query:clean(o.query,300),model:clean(o.model,100),promptVersion:clean(o.promptVersion,50),generatedAt:clean(o.generatedAt,40),reviewStatus:'unreviewed'};
    }
    return result;
  }
  function list(raw){
    if(!Array.isArray(raw)||raw.length>LIMIT)throw Error(`个人词库最多支持 ${LIMIT} 条。`);
    const ids=new Set();return raw.map(value=>{const item=entry(value);if(ids.has(item.id))throw Error('备份中有重复的词条编号。');ids.add(item.id);return item;});
  }
  function fingerprint(item){return item.kind+'|'+item.text.normalize('NFKC').replace(/\s+/g,' ').trim().toLowerCase();}
  function merge(existing,incoming){
    const result=list(existing).slice(),byID=new Map(result.map(item=>[item.id,item])),byText=new Map(result.map(item=>[fingerprint(item),item]));
    const mapping=new Map();let skipped=0;
    for(const item of list(incoming)){
      const match=byText.get(fingerprint(item));
      if(match){mapping.set(item.id,match.id);skipped++;continue;}
      if(byID.has(item.id))throw Error('备份中的编号与本机词条冲突，未导入；请先导出本机备份。');
      result.push(item);byID.set(item.id,item);byText.set(fingerprint(item),item);mapping.set(item.id,item.id);
    }
    if(result.length>LIMIT)throw Error(`个人词库最多支持 ${LIMIT} 条。`);
    return {entries:result,added:result.length-existing.length,skipped,mapping};
  }
  function progressKeys(values,entries){
    if(!Array.isArray(values)||values.length>LIMIT+127)throw Error('备份中的学习记录格式不正确。');
    const ids=new Set(entries.map(item=>item.id));
    return [...new Set(values.filter(id=>(Number.isInteger(id)&&id>=0&&id<127)||(typeof id==='string'&&ids.has(id))))];
  }
  function backup(raw){
    if(!raw||raw.format!=='canto-personal-backup'||raw.version!==1)throw Error('不是本助手支持的备份文件。');
    const entries=list(raw.entries);
    return {entries,progress:{saved:progressKeys(raw.progress?.saved||[],entries),done:progressKeys(raw.progress?.done||[],entries)}};
  }
  return {KEY,LIMIT,entry,list,merge,fingerprint,backup,progressKeys};
});
