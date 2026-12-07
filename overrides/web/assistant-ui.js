(() => {
  const $=id=>document.getElementById(id),core=CantoAssistantCore;
  const defaultEndpoint='https://canto-shift-api.readingroadmapdissertation.workers.dev';
  $('aiEndpoint').value=defaultEndpoint;
  let corpus=[],revision=0,controller=null,replaceId=null,sessionToken='',events=[];
  const loaded=fetch('phrases.json').then(r=>{if(!r.ok)throw Error();return r.json();}).then(data=>{corpus=data;}).catch(()=>{});
  try{const saved=JSON.parse(localStorage.getItem('canto-ai-connection')||'{}');$('aiEndpoint').value=saved.endpoint||defaultEndpoint;$('aiRemember').checked=!!saved.token;$('aiToken').value=saved.token||'';sessionToken=saved.token||'';}catch{}
  // A private pairing link carries only this backend's connection token, never a provider key.
  try{
    const fragment=location.hash;
    if(fragment.startsWith('#canto-connect=')){
      const token=decodeURIComponent(fragment.slice('#canto-connect='.length));
      history.replaceState(null,'',location.pathname+location.search);
      if(/^[A-Za-z0-9_-]{24,200}$/.test(token)&&!token.startsWith('sk-')){sessionToken=token;$('aiToken').value=token;$('aiEndpoint').value=defaultEndpoint;$('aiConnectionStatus').textContent='本次连接口令已载入。需要在这台个人设备上长期使用时，可勾选记住并保存。';}
    }
  }catch{}
  try{const data=JSON.parse(localStorage.getItem('canto-assistant-events')||'[]');if(Array.isArray(data))events=data.slice(-200);}catch{}
  function record(event,data={}){events.push({at:new Date().toISOString(),event,...data});events=events.slice(-200);try{localStorage.setItem('canto-assistant-events',JSON.stringify(events));}catch{}stats();}
  function stats(){const queries=events.filter(e=>e.event==='lookup').length,generations=events.filter(e=>e.event==='generated'),votes=events.filter(e=>e.event==='feedback');$('askStats').textContent=`本机最近 ${events.length} 条记录：查词 ${queries} 次，成功生成 ${generations.length} 次，保存 ${events.filter(e=>e.event==='saved').length} 次；${votes.length?`有用反馈 ${votes.filter(e=>e.helpful).length} / ${votes.length}`:'尚无有用反馈'}。这些记录不代表语言准确率。`;}
  function status(text){$('askStatus').textContent=text;}
  function stopRequest(){revision++;if(controller)controller.abort();controller=null;$('askGenerate').disabled=false;$('askCancel').hidden=true;}
  function open(query='',id=null){stopRequest();replaceId=id;$('askQuery').value=query;$('askScenario').value='';$('askResults').replaceChildren();status('');stats();$('askDialog').showModal();}
  function node(tag,text,className){const e=document.createElement(tag);e.textContent=text;if(className)e.className=className;return e;}
  function render(candidates,provenance,query){
    $('askResults').replaceChildren(...candidates.map((candidate,index)=>{
      const el=document.createElement('article');el.className='ask-result';
      el.append(node('p',candidate.source==='library'?`来自内置词库 #${candidate.id} · ${candidate.match==='exact'?'文字或预设同义表达匹配':'相关表达，不一定符合原意'}`:`DeepSeek 生成 · ${provenance.model}`,'result-source'));
      el.append(node('h3',candidate.cantonese),node('div',candidate.jyutping,'jp'),node('p',candidate.meaning),node('p',candidate.explanation||'','sub'));
      const check=candidate.checks||core.checkJyutping(candidate.jyutping,candidate.cantonese);
      el.append(node('p',candidate.source==='ai'?`机器检查：粤拼格式${check.format?'通过':'需检查'}，${check.countMatches?'字数与音节数一致':'字数与音节数不一致，请特别核对'}。未核验实际读音或语义。`:'原词条由 AI 整理，粤拼及 Sinji 合成音均待逐条审校。','review-label'));
      if(candidate.uncertainties?.length){const ul=document.createElement('ul');candidate.uncertainties.forEach(text=>ul.append(node('li',text)));el.append(ul);}
      const actions=node('div','','dialog-buttons');
      const listen=node('button',candidate.source==='library'?'听内置合成音':'设备粤语试听','secondary');listen.type='button';listen.onclick=()=>window.dispatchEvent(new CustomEvent('canto-preview',{detail:candidate}));
      const save=node('button','存入我的词库','primary');save.type='button';save.onclick=()=>{
        try{
          CantoNotebook.addCandidate(candidate,{source:candidate.source,sourceId:candidate.source==='library'?`builtin-${candidate.id}`:provenance.requestID||'',query,model:provenance.model||'',promptVersion:provenance.promptVersion||'',generatedAt:provenance.generatedAt||new Date().toISOString()},replaceId);
          record('saved',{source:candidate.source});$('askDialog').close();
        }catch(error){status(error.message);}
      };
      actions.append(listen,save);el.append(actions);
      const votes=node('div','','result-feedback');const prompt=node('span','这条表达是否帮到你？');
      for(const [label,helpful] of [['有用',true],['不合适',false]]){const b=node('button',label);b.type='button';b.onclick=()=>{record('feedback',{source:candidate.source,helpful});votes.replaceChildren(node('span','已记录反馈。语言正确性仍需另外核对。'));};votes.append(b);}
      votes.prepend(prompt);el.append(votes);return el;
    }));
  }
  async function lookup(){stopRequest();const my=revision;const query=$('askQuery').value.trim();if(!query){status('先写下你想表达的话。');return;}await loaded;if(my!==revision)return;const results=core.retrieve(query,corpus);render(results,{},query);record('lookup',{results:results.length,exact:results.some(r=>r.match==='exact')});status(results.length?'找到已有或相关表达；请先确认意思是否符合。':'词库里暂时没有合适表达。可用 DeepSeek 生成，或先保存需求。');}
  function connection(){
    const raw=$('aiEndpoint').value.trim();if(!raw)throw Error('还没有连接 AI 后端。请在下方「AI 连接设置」中填写自己的后端地址；词库查询不受影响。');
    let url;try{url=new URL(raw);}catch{throw Error('后端地址格式不正确。');}
    if(url.username||url.password||url.search||url.hash||url.protocol!=='https:'&&!(url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname)))throw Error('请使用 HTTPS 后端地址；本机测试可用 localhost。');
    const token=$('aiToken').value.trim()||sessionToken;
    if(token.startsWith('sk-'))throw Error('这里填写后端连接口令，不要填写 DeepSeek API Key。');
    if(token.length<24)throw Error('请填写后端设置的连接口令（至少 24 个字符）。');
    return {endpoint:url.href.replace(/\/$/,''),token};
  }
  $('askForm').onsubmit=event=>{event.preventDefault();lookup();};
  $('askQuery').addEventListener('input',()=>{stopRequest();$('askResults').replaceChildren();status('输入已修改，请重新查询或生成。');});
  $('askScenario').onchange=()=>{stopRequest();$('askResults').replaceChildren();status('场景已修改，请重新生成。');};
  $('askGenerate').onclick=async()=>{
    const query=$('askQuery').value.trim();if(!query){status('先写下你想表达的话。');return;}
    stopRequest();const my=revision;let timeout,timedOut=false;
    try{
      const config=connection();controller=new AbortController();const active=controller;timeout=setTimeout(()=>{timedOut=true;active.abort();},30000);$('askGenerate').disabled=true;$('askCancel').hidden=false;status('正在生成候选表达，通常需要几秒…');
      const result=await fetch(config.endpoint+'/api/translate',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+config.token},body:JSON.stringify({query,scenario:$('askScenario').value}),signal:controller.signal});
      const payload=await result.json();if(my!==revision)return;
      if(!result.ok)throw Error(payload.error?.message||'AI 服务暂时不可用。');
      // Treat the endpoint response as untrusted: validate again before rendering or saving.
      const validated=core.validateOutput({needs_clarification:payload.needsClarification,question:payload.question,candidates:payload.candidates});
      if(validated.needsClarification){$('askResults').replaceChildren(node('p',validated.question,'ask-question'));status('需要先补充信息，请修改上方输入后重新生成。');record('clarification');return;}
      const origin=payload.provenance||{};
      const provenance={model:typeof origin.model==='string'?origin.model.slice(0,100):'DeepSeek',promptVersion:typeof origin.promptVersion==='string'?origin.promptVersion.slice(0,50):'',generatedAt:typeof origin.generatedAt==='string'?origin.generatedAt.slice(0,40):'',requestID:typeof payload.requestID==='string'?payload.requestID.slice(0,80):''};
      render(validated.candidates,provenance,query);
      const metrics=payload.metrics||{};record('generated',{latencyMs:Number(metrics.latencyMs)||0,inputTokens:Number(metrics.inputTokens)||0,outputTokens:Number(metrics.outputTokens)||0});
      status('已生成候选表达，尚未人工核对。先看意思、听合成音，再决定是否保存。');
    }catch(error){if(my===revision){status(timedOut?'生成超时，输入仍保留，可稍后重试。':error.name==='AbortError'?'已取消，输入仍保留。':error instanceof SyntaxError?'AI 服务返回格式不正确，未展示结果。':error instanceof TypeError?'连接失败，请检查后端和网络。':error.message||'连接失败，请检查后端和网络。');record('generation_failed');}}
    finally{clearTimeout(timeout);if(my===revision){controller=null;$('askGenerate').disabled=false;$('askCancel').hidden=true;}}
  };
  $('askCancel').onclick=()=>{stopRequest();status('已取消，输入仍保留。');};
  $('askDialog').addEventListener('close',stopRequest);
  $('askSaveRequest').onclick=()=>{
    const query=$('askQuery').value.trim();if(!query){status('先写下你想表达的话。');return;}
    try{
      // Reuse the notebook editor to keep failures and duplicates recoverable, with the draft intact.
      $('askDialog').close();CantoNotebook.open('phrase',replaceId);$('captureText').value=query;$('captureKind').value='request';$('captureGenerate').hidden=false;$('captureLabel').textContent='想学怎么说 · 待转粤语';
    }catch(error){status(error.message);}
  };
  $('aiConnect').onclick=async()=>{
    const healthController=new AbortController();const healthTimeout=setTimeout(()=>healthController.abort(),10000);
    try{
      const config=connection();sessionToken=config.token;
      localStorage.setItem('canto-ai-connection',JSON.stringify({endpoint:config.endpoint,...($('aiRemember').checked?{token:config.token}:{})}));
      $('aiConnectionStatus').textContent='正在检查连接…';const response=await fetch(config.endpoint+'/health',{signal:healthController.signal});const data=await response.json();
      if(!response.ok||data.service!=='canto-translate'||data.ready!==true)throw Error('连接已保存，但后端尚未完成密钥和口令配置。');
      $('aiConnectionStatus').textContent='后端已就绪。生成时仍会验证连接口令；本次检查没有调用模型。';
    }catch(error){$('aiConnectionStatus').textContent=error.name==='AbortError'?'连接检查超时。':error instanceof TypeError?'无法连接后端，请检查地址、网络和来源配置。':error.message||'检查连接失败。';}finally{clearTimeout(healthTimeout);}
  };
  $('aiCopyLink').onclick=async()=>{
    try{
      const config=connection();
      if(config.endpoint!==defaultEndpoint)throw Error('请为这个助手使用已部署的默认后端，或在手机上手动填写自己的后端地址。');
      await navigator.clipboard.writeText('https://gilliannng.github.io/cantonese-shift/#canto-connect='+encodeURIComponent(config.token));
      $('aiConnectionStatus').textContent='手机连接已复制。用 iPhone Safari 打开即可；此链接含连接口令，请只留给自己，不要公开分享。';
    }catch(error){$('aiConnectionStatus').textContent=error.message||'复制失败，请手动填写后端地址和连接口令。';}
  };
  $('aiDisconnect').onclick=()=>{stopRequest();sessionToken='';$('aiToken').value='';$('aiEndpoint').value='';try{localStorage.removeItem('canto-ai-connection');}catch{}$('aiConnectionStatus').textContent='已清除本机连接信息。';};
  $('askExportStats').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify({format:'canto-assistant-usage',version:1,events},null,2)],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download='开口啦-使用记录.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);};
  $('askOpen').onclick=()=>open();window.CantoAsk={open};
})();
