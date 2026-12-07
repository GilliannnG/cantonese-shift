(() => {
  const $=id=>document.getElementById(id),store=CantoPersonalStore;
  let entries=[],loadError='',editing=null,mode='phrase',pending=null;
  try {entries=store.list(JSON.parse(localStorage.getItem(store.KEY)||'[]'));}
  catch {loadError='本机词库暂时无法读取，已暂停写入，避免覆盖原记录。请先导出原始备份。';}
  const message=text=>{$('notebookStatus').textContent=text;};
  function save(next){
    if(loadError)throw Error(loadError);
    const checked=store.list(next);
    try {localStorage.setItem(store.KEY,JSON.stringify(checked));}
    catch {throw Error('没有保存成功：设备存储空间不足或浏览器不允许保存。内容仍留在输入框中，请复制备份。');}
    entries=checked;window.dispatchEvent(new Event('canto-notes-changed'));
  }
  function uuid(){return 'u-'+(crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));}
  function selectMode(next){
    mode=next;$('captureMode').value=next;
    document.querySelectorAll('[data-capture-mode]').forEach(b=>{b.classList.toggle('active',b.dataset.captureMode===next);b.setAttribute('aria-pressed',String(b.dataset.captureMode===next));});
    const batch=next==='batch';
    $('captureText').rows=batch?6:3;$('captureText').maxLength=batch?30000:300;
    $('captureLabel').textContent=batch?'一次粘贴多句，每行一句':next==='request'?'用普通话写下你想说的话':'记下听到的粤语';
    $('captureText').placeholder=batch?'呢個走冰\n唔該等一陣\n或者：粤语原句 | 普通话意思':next==='request'?'例如：请问需要袋子吗？':'例如：呢個走冰';
    $('captureHelp').textContent=batch?'最多 100 行。可用「原句 | 意思」，也可以只写原句；重复句会跳过。':next==='request'?'先保存为「待转粤语」。当前版本不会自动翻译或补粤拼，之后可编辑补全。':'只填这一栏就能保存；如果只记得近似读音，可在补充信息中标记。';
    $('captureGenerate').hidden=next!=='request';
    $('optionalSingle').hidden=batch;$('captureKind').value=next==='request'?'request':'phrase';
  }
  function open(next='phrase',id=null){
    if(next==='request'&&!id&&window.CantoAsk){CantoAsk.open();return;}
    if(loadError){message(loadError);return;}
    $('captureForm').reset();$('captureDetails').open=false;$('captureError').textContent='';editing=id;
    const item=entries.find(e=>e.id===id);
    $('captureTitle').textContent=item?'编辑这句话':'随手记，慢慢学';
    $('captureTabs').hidden=!!item;selectMode(item?item.kind==='request'?'request':'phrase':next);
    if(item){$('captureText').value=item.text;$('captureMeaning').value=item.meaning;$('captureJp').value=item.jyutping;$('captureCategory').value=item.category==='未分类'?'':item.category;$('captureNote').value=item.note;$('captureKind').value=item.kind;}
    $('capture').showModal();
  }
  document.querySelectorAll('[data-open-capture]').forEach(b=>b.onclick=()=>open(b.dataset.openCapture));
  document.querySelectorAll('[data-capture-mode]').forEach(b=>b.onclick=()=>selectMode(b.dataset.captureMode));
  $('captureForm').onsubmit=event=>{
    event.preventDefault();$('captureError').textContent='';
    try {
      const text=$('captureText').value.trim();if(!text)throw Error('先记下一句话吧。');
      const now=new Date().toISOString(),category=$('captureCategory').value.trim()||'未分类';
      const previous=entries.find(e=>e.id===editing);
      let added=0,skipped=0;
      if(mode==='batch'){
        const lines=text.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
        if(lines.length>100)throw Error('一次最多添加 100 行，请分批保存。');
        const incoming=lines.map(line=>{const at=line.indexOf('|');return store.entry({id:uuid(),kind:'phrase',text:at<0?line:line.slice(0,at),meaning:at<0?'':line.slice(at+1),category,createdAt:now,updatedAt:now});});
        const result=store.merge(entries,incoming);save(result.entries);added=result.added;skipped=result.skipped;
      }else{
        const item=store.entry({id:editing||uuid(),kind:$('captureKind').value,text,meaning:$('captureMeaning').value,jyutping:$('captureJp').value,category,note:$('captureNote').value,createdAt:previous?.createdAt||now,updatedAt:now,...(previous?.origin?{origin:previous.origin}:{})});
        const duplicate=entries.find(e=>e.id!==editing&&store.fingerprint(e)===store.fingerprint(item));
        if(duplicate)throw Error('这句话已经记过了，可以在「我的词库」中搜索并编辑。');
        save(editing?entries.map(e=>e.id===editing?item:e):[...entries,item]);added=editing?0:1;
      }
      $('capture').close();window.dispatchEvent(new Event('canto-show-personal'));
      message(editing?'已保存修改。':`已保存 ${added} 句${skipped?`，跳过 ${skipped} 条重复记录`:''}。仅存于当前设备，记得导出备份。`);
    } catch(error){$('captureError').textContent=error.message;}
  };
  $('captureGenerate').onclick=()=>{const text=$('captureText').value.trim();if(!text){$('captureError').textContent='先写下你想表达的话。';return;}$('capture').close();CantoAsk.open(text,editing);};
  $('captureLookup').onclick=()=>{
    const query=$('captureText').value.trim();if(!query){$('captureError').textContent='先输入想查的词或一句话。';return;}
    $('capture').close();window.dispatchEvent(new CustomEvent('canto-search',{detail:query}));
  };
  function download(body,name){
    const url=URL.createObjectURL(new Blob([body],{type:'application/json;charset=utf-8'}));
    const link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  $('exportNotes').onclick=()=>{
    try {
      if(loadError){download(localStorage.getItem(store.KEY)||'[]','开口啦-原始词库.json');message('已导出原始数据，请妥善保存。');return;}
      const progress={};for(const key of ['saved','done']){try{progress[key]=store.progressKeys(JSON.parse(localStorage.getItem('canto-'+key)||'[]'),entries);}catch{progress[key]=[];}}
      download(JSON.stringify({format:'canto-personal-backup',version:1,exportedAt:new Date().toISOString(),entries,progress},null,2),'开口啦-词库备份-'+new Date().toISOString().slice(0,10)+'.json');
      message('备份已生成，请在下载或分享菜单中保存到「文件」。');
    }catch{message('导出失败，请检查浏览器是否允许下载。');}
  };
  $('importNotes').onclick=()=>{$('backupFile').value='';$('backupFile').click();};
  $('backupFile').onchange=async()=>{
    const file=$('backupFile').files[0];if(!file)return;
    try {
      if(loadError)throw Error(loadError);
      if(file.size>5*1024*1024)throw Error('文件超过 5 MB，请选择本助手导出的词库备份。');
      const incoming=store.backup(JSON.parse(await file.text())),result=store.merge(entries,incoming.entries);
      pending={incoming,result};$('importSummary').textContent=`将添加 ${result.added} 条，跳过 ${result.skipped} 条已有词句，并合并收藏和学习记录。保留本机已有内容。`;
      $('restoreError').textContent='';$('restoreBackup').showModal();
    }catch(error){message(error instanceof SyntaxError?'文件不是有效的 JSON 备份。':error.message);}
  };
  $('confirmRestore').onclick=()=>{
    if(!pending)return;
    try {
      // Recompute against current entries so a stale preview cannot overwrite a later edit.
      const result=store.merge(entries,pending.incoming.entries);save(result.entries);
      let progressSaved=true;
      for(const key of ['saved','done']){
        let existing=[];try{existing=JSON.parse(localStorage.getItem('canto-'+key)||'[]');}catch{}
        const incoming=pending.incoming.progress[key].map(id=>result.mapping.get(id)||id);
        try {localStorage.setItem('canto-'+key,JSON.stringify(store.progressKeys([...existing,...incoming],entries)));}catch{progressSaved=false;}
      }
      pending=null;$('restoreBackup').close();window.dispatchEvent(new Event('canto-progress-restored'));window.dispatchEvent(new Event('canto-show-personal'));
      message(`已导入 ${result.added} 句${result.skipped?`，跳过 ${result.skipped} 条重复记录`:''}。${progressSaved?'收藏和学习记录已合并。':'词库已保存，但学习记录合并失败，请保留原备份。'}`);
    }catch(error){$('restoreError').textContent=error.message;}
  };
  let deleting=null;
  function remove(id){const item=entries.find(e=>e.id===id);if(!item)return;deleting=id;$('deleteText').textContent=item.text;$('deleteError').textContent='';$('deleteNote').showModal();}
  $('confirmDelete').onclick=()=>{
    try {const id=deleting;save(entries.filter(e=>e.id!==id));$('deleteNote').close();window.dispatchEvent(new CustomEvent('canto-note-deleted',{detail:id}));message('已删除这句话。');}
    catch(error){$('deleteError').textContent=error.message;}
  };
  function addCandidate(candidate,origin,replaceId=null){
    const previous=entries.find(e=>e.id===replaceId&&e.kind==='request');
    const now=new Date().toISOString();
    const item=store.entry({id:previous?.id||uuid(),kind:'phrase',text:candidate.cantonese,meaning:candidate.meaning,jyutping:candidate.jyutping,category:candidate.scenario,note:candidate.explanation||'',createdAt:previous?.createdAt||now,updatedAt:now,origin});
    const duplicate=entries.find(e=>e.id!==item.id&&store.fingerprint(e)===store.fingerprint(item));
    if(duplicate)throw Error('这句话已在你的词库里，可搜索后编辑。');
    save(previous?entries.map(e=>e.id===item.id?item:e):[...entries,item]);
    message('已存到我的词库，并保留来源；词句和读音仍待核对。');
    window.dispatchEvent(new Event('canto-show-personal'));return item.id;
  }
  window.CantoNotebook={addCandidate,get entries(){return entries.slice();},open,remove,get error(){return loadError;}};
  if(loadError)message(loadError);
})();
