const $=id=>document.getElementById(id);
let phrases=[],view='all',category='全部',current=null,playing=false,practiceItems=[],practiceIndex=0;
function readSet(key){try{const data=JSON.parse(localStorage.getItem(key)||'[]');return new Set(Array.isArray(data)?data:[])}catch{return new Set()}}
let saved=readSet('canto-saved'),done=readSet('canto-done');
const kitchenCategories=new Set(['后厨沟通','后厨报数','补料交接','制作确认','炸炉煎炉','通用原料','香港餐品原料','后厨设备','后厨清洁']);
const menuCategories=new Set(['汉堡餐品','鸡类小食','早餐餐品','饮品','甜品','酱料配料','点餐搭配','通用原料','香港餐品原料']);
const traditional='賣該飲單點飯餐張幫個啲嘢還廣東話學緊係嚟唔蔥醬紙條樂號碼齊熱現達請確認這開關聽說錢';
const simplified='卖该饮单点饭餐张帮个啲嘢还广东话学紧系嚟唔葱酱纸条乐号码齐热现达请确认这开关听说钱';
const searchCharacters={'魚':'鱼','麥':'麦','雞':'鸡','樂':'乐','雙':'双','層':'层','豬':'猪','燒':'烧','餅':'饼','凍':'冻','熱':'热','檸':'柠','蘋':'苹','醬':'酱','轉':'转','鹽':'盐','蓋':'盖','無':'无','錢':'钱','盤':'盘','飽':'堡','包':'堡'};
function normalize(s){return s.toLowerCase().replace(/\s+/g,' ').replace(/[\u3400-\u9fff]/g,c=>{if(searchCharacters[c])return searchCharacters[c];const i=traditional.indexOf(c);return i<0?c:simplified[i]})}
function escapeHTML(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function allRows(){return [...phrases.map((p,id)=>({p,id})),...CantoNotebook.entries.map(note=>({id:note.id,note,p:[note.category,note.text,note.jyutping,note.meaning,note.note,false]}))];}
let previewRow=null;
function rowFor(id){return id==='preview'?previewRow:allRows().find(row=>row.id===id);}
function clipFor(row){if(!row)return null;if(!row.note)return row.id;const match=/^builtin-(\d+)$/.exec(row.note.origin?.sourceId||'');const id=match?Number(match[1]):null;return id!==null&&phrases[id]?.[1]===row.p[1]&&phrases[id]?.[2]===row.p[2]?id:null;}
function validProgress(){const keys=new Set(allRows().map(row=>row.id));saved=new Set([...saved].filter(id=>keys.has(id)));done=new Set([...done].filter(id=>keys.has(id)));}
function persist(){try{localStorage.setItem('canto-saved',JSON.stringify([...saved]));localStorage.setItem('canto-done',JSON.stringify([...done]));}catch{$('nowStatus').textContent='浏览器未允许保存记录，本次仍可练习。'}}
const audio=new Audio();audio.preload='none';
const synth=window.speechSynthesis;
let utterance=null,playToken=0;
function cantoneseVoice(){return synth?.getVoices().find(voice=>/^(zh[-_]HK|yue)([-_]|$)/i.test(voice.lang));}
function playbackState(on){playing=on;$('stop').disabled=!on;document.querySelectorAll('.card').forEach(e=>e.classList.toggle('playing',on&&e.dataset.id===String(current)));}
function halt(){playToken++;audio.pause();if(synth)synth.cancel();utterance=null;playbackState(false);}
function play(id,rate){
  const row=rowFor(id);if(!row)return;
  halt();current=id;const token=playToken;
  const speed=rate||Number($('speed').value);
  $('nowTitle').textContent=row.p[1];$('replay').disabled=false;
  const clipId=clipFor(row);
  if(row.note&&clipId===null){
    if(row.note.kind!=='phrase'){$('nowStatus').textContent='这条记录还需要整理成粤语原句，点「编辑」补充后再听。';return;}
    const voice=cantoneseVoice();
    if(!voice){$('nowStatus').textContent='设备没有可用的粤语声音；可在系统语音设置添加香港粤语后重开。';return;}
    utterance=new SpeechSynthesisUtterance(row.p[1]);utterance.voice=voice;utterance.lang=voice.lang;utterance.rate=speed;
    utterance.onstart=()=>{if(token===playToken){playbackState(true);$('nowStatus').textContent='设备粤语合成音 · 尚未审音';}};
    utterance.onend=()=>{if(token===playToken){playbackState(false);$('nowStatus').textContent='听完了 · 合成音仅供参考';utterance=null;}};
    utterance.onerror=()=>{if(token===playToken){playbackState(false);$('nowStatus').textContent='设备粤语点读失败，请重试或检查系统语音。';utterance=null;}};
    $('nowStatus').textContent='准备设备粤语点读…';playbackState(true);synth.speak(utterance);return;
  }
  audio.src=`audio/${clipId}.m4a`;audio.playbackRate=speed;audio.preservesPitch=true;
  $('nowStatus').textContent='加载粤语合成音频…';playbackState(true);
  audio.play().then(()=>{if(token===playToken)$('nowStatus').textContent=`Sinji 合成音 · ${audio.playbackRate===1?'正常速':audio.playbackRate+' 倍速'} · 待审音`;}).catch(()=>{if(token===playToken){playbackState(false);$('nowStatus').textContent='音频未能播放，请点重播或检查网络。';}});
}
audio.addEventListener('ended',()=>{if(current!==null&&clipFor(rowFor(current))!==null){playbackState(false);$('nowStatus').textContent='听完了，跟着读一遍吧。'}});
audio.addEventListener('error',()=>{if(current!==null&&clipFor(rowFor(current))!==null){playbackState(false);$('nowStatus').textContent='音频加载失败，请检查网络后重播。'}});
function stop(){halt();$('nowStatus').textContent='已停止，随时可以重播。'}
function render(){
  const all=allRows();
  $('savedCount').textContent=saved.size;$('doneCount').textContent=done.size;
  $('kitchenCount').textContent=phrases.filter(p=>kitchenCategories.has(p[0])).length;
  $('personalCount').textContent=CantoNotebook.entries.length;
  $('libraryCount').textContent=phrases.length;$('menuCount').textContent=phrases.filter(p=>menuCategories.has(p[0])).length;
  $('viewTitle').textContent=({all:'常用语库',kitchen:'后厨上岗',menu:'香港麦当劳餐品',personal:'我的词库',saved:'我的收藏',done:'已经学会'})[view];
  $('viewHelp').textContent=view==='kitchen'?'先学同事沟通、报数和制作确认；配方、缩写及设备设置按门店培训核对。':view==='personal'?'随手记一句就好，其他以后再补。':'点击句子听音；个人记录也可在搜索中找到。';
  $('notebookTools').hidden=view!=='personal';
  document.querySelectorAll('.nav').forEach(e=>e.classList.toggle('active',e.dataset.view===view));
  const source=all.filter(({p,id,note})=>view==='personal'?!!note:view==='kitchen'?!note&&kitchenCategories.has(p[0]):view==='menu'?!note&&menuCategories.has(p[0]):view==='saved'?saved.has(id):view==='done'?done.has(id):!note);
  const cats=['全部',...(view==='personal'?[]:['上岗必备']),...new Set(source.map(({p})=>p[0]))];
  if(!cats.includes(category))category='全部';
  $('filters').replaceChildren(...cats.map(c=>{const b=document.createElement('button');b.className='chip'+(category===c?' active':'');b.textContent=c;b.setAttribute('aria-pressed',String(category===c));b.onclick=()=>{category=c;render()};return b}));
  const query=normalize($('search').value.trim());
  // Searching the main library also finds personal notes, without mixing their counts.
  const searchable=view==='all'&&query?all:source;
  const rows=searchable.filter(({p})=>(category==='全部'||category==='上岗必备'&&p[5]||category===p[0])&&normalize(p.slice(0,5).join(' ')).includes(query));
  if(view==='personal')rows.reverse();
  $('resultCount').textContent=`共 ${rows.length} 条 · ${view==='personal'?'个人词库':`已学会 ${done.size} 条`}`;
  $('grid').replaceChildren(...rows.map(({p,id,note})=>{
    const el=document.createElement('article');el.dataset.id=String(id);el.className='card'+(note?' personal':'')+(playing&&id===current?' playing':'');
    const canPlay=!note||note.kind==='phrase',h=p.map(escapeHTML);
    const state=note?({phrase:'个人记录 · 待核对',sound:'近似读音 · 待整理',request:'想学怎么说 · 待转粤语'})[note.kind]:'内置词条 · 粤拼、合成音待审校';
    el.innerHTML=`<div class="card-top"><span class="category">${h[0]}${p[5]?' · 必备':''}</span><button class="star ${saved.has(id)?'saved':''}" aria-label="${saved.has(id)?'取消收藏':'收藏'}：${h[1]}" aria-pressed="${saved.has(id)}">${saved.has(id)?'★':'☆'}</button></div>${canPlay?`<button class="phrase" aria-label="播放粤语：${h[1]}">${h[1]}</button>`:`<div class="phrase plain-phrase">${h[1]}</div>`}<div class="jp" ${$('showJp').checked?'':'hidden'}>${h[2]||(note?'粤拼待补充':'')}</div><p class="meaning">${h[3]||(note?'意思可以以后再补':'')}</p><p class="hint">${h[4]}</p><p class="review-label">${note?.origin?`${note.origin.source==='ai'?'DeepSeek 生成':'内置词库保存'} · 待核对 · `:''}${state}${note&&canPlay?(clipFor({p,id,note})!==null?' · 内置 Sinji 合成音':' · 设备粤语合成音'):''}</p><div class="card-bottom"><div>${canPlay?`<button class="play" aria-label="播放：${h[1]}">▶ ${note?'设备点读':'听粤语'}</button><button class="slow" aria-label="慢速播放：${h[1]}">慢速</button>`:''}</div><button class="learn ${done.has(id)?'done':''}" aria-pressed="${done.has(id)}">${done.has(id)?'✓ 已学会':'标记学会'}</button></div>${note?'<div class="note-actions"><button class="edit-note">编辑</button><button class="delete-note">删除</button></div>':''}`;
    if(canPlay){el.querySelector('.phrase').onclick=el.querySelector('.play').onclick=()=>play(id);el.querySelector('.slow').onclick=()=>play(id,.65);}
    el.querySelector('.star').onclick=()=>{saved.has(id)?saved.delete(id):saved.add(id);persist();render()};
    el.querySelector('.learn').onclick=()=>{done.has(id)?done.delete(id):done.add(id);persist();render()};
    if(note){el.querySelector('.edit-note').onclick=()=>CantoNotebook.open('phrase',id);el.querySelector('.delete-note').onclick=()=>CantoNotebook.remove(id);}
    return el;
  }));
  if(!rows.length){
    const e=document.createElement('div');e.className='empty';
    e.textContent=query?'没有找到。可以记下这句话，之后再补充。':view==='personal'?'把上班听到的新说法记在这里，只填一句就能保存。':view==='saved'?'点句子右上角的星星，把常用语收进来。':view==='done'?'学会一句后，点「标记学会」记录进度。':'这个分类暂时没有句子。';
    if(query||view==='personal'){const button=document.createElement('button');button.className='primary';button.textContent='＋ 记下这句话';button.onclick=()=>{CantoNotebook.open();if(query)$('captureText').value=$('search').value.trim();};e.append(button);}
    $('grid').append(e);
  }
}
function showView(next){view=next;category='全部';$('search').value='';render();}
function showPractice(){const id=practiceItems[practiceIndex];$('practiceCount').textContent=`第 ${practiceIndex+1} / ${practiceItems.length} 句`;$('practiceProgress').max=practiceItems.length;$('practiceProgress').value=practiceIndex+1;$('practiceMeaning').textContent=phrases[id][3];$('practiceAnswer').hidden=true;$('reveal').hidden=false;$('practiceAgain').hidden=true;$('next').textContent=practiceIndex===practiceItems.length-1?'完成练习':'下一句';}
$('practiceOpen').onclick=()=>{stop();practiceItems=phrases.map((p,i)=>({p,i})).filter(x=>x.p[5]).sort(()=>Math.random()-.5).slice(0,10).map(x=>x.i);if(!practiceItems.length){$('nowStatus').textContent='语库还在加载，请稍后再试。';return;}practiceIndex=0;showPractice();$('practice').showModal()};
$('reveal').onclick=()=>{const id=practiceItems[practiceIndex];$('practiceAnswer').innerHTML=`<strong>${escapeHTML(phrases[id][1])}</strong><div class="jp">${escapeHTML(phrases[id][2])}</div>`;$('practiceAnswer').hidden=false;$('reveal').hidden=true;$('practiceAgain').hidden=false;play(id)};
$('practiceAgain').onclick=()=>play(practiceItems[practiceIndex]);$('next').onclick=()=>{stop();if(practiceIndex===practiceItems.length-1){$('practice').close();$('nowStatus').textContent=`完成 ${practiceItems.length} 句速练！记得标记已经学会的句子。`;return}practiceIndex++;showPractice()};
$('guideOpen').onclick=()=>$('guide').showModal();document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>{$(b.dataset.close).close();if(b.dataset.close==='practice')stop()});$('practice').addEventListener('cancel',stop);$('askDialog').addEventListener('close',stop);$('askDialog').addEventListener('cancel',stop);
document.querySelectorAll('.nav').forEach(b=>b.onclick=()=>showView(b.dataset.view));$('search').oninput=render;$('showJp').onchange=render;$('replay').onclick=()=>{if(current!==null)play(current)};$('stop').onclick=stop;
$('speed').onchange=()=>{if(playing&&typeof current==='string'){play(current);return;}audio.playbackRate=Number($('speed').value);if(playing)$('nowStatus').textContent=`Sinji 合成音 · ${audio.playbackRate} 倍速 · 待审音`;};
window.addEventListener('canto-preview',event=>{const candidate=event.detail;if(candidate.source==='library'){play(candidate.id);return;}previewRow={id:'preview',note:{kind:'phrase'},p:[candidate.scenario,candidate.cantonese,candidate.jyutping,candidate.meaning,candidate.explanation,false]};play('preview');});
window.addEventListener('canto-notes-changed',()=>{if(current!==null&&!rowFor(current)){stop();current=null;$('replay').disabled=true;}render();});
window.addEventListener('canto-show-personal',()=>{showView('personal');$('library').scrollIntoView({block:'start'});});
window.addEventListener('canto-search',event=>{showView('all');$('search').value=event.detail;render();$('library').scrollIntoView({block:'start'});});
window.addEventListener('canto-note-deleted',event=>{saved.delete(event.detail);done.delete(event.detail);persist();render();});
window.addEventListener('canto-progress-restored',()=>{saved=readSet('canto-saved');done=readSet('canto-done');validProgress();render();});
fetch('phrases.json').then(r=>{if(!r.ok)throw Error('load');return r.json()}).then(data=>{phrases=data;validProgress();render()}).catch(()=>{$('grid').textContent='内置语库加载失败，个人词库仍可使用。请刷新页面重试。';render();});
