import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const token='test-only-connection-token-12345';
async function start(state){
 const child=spawn(process.execPath,['--import',path.join(root,'tests/provider-fixture.mjs'),path.join(root,'server/server.mjs')],{env:{...process.env,HOST:'127.0.0.1',PORT:'0',CANTO_ACCESS_TOKEN:token,DEEPSEEK_API_KEY:'test-fixture-not-real',CANTO_DAILY_LIMIT:'1',CANTO_STATE_DIR:state},stdio:['ignore','pipe','pipe']});
 return await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{child.kill();reject(Error('Backend did not start'));},5000);let stdout='',stderr='';
  child.stderr.on('data',chunk=>stderr+=chunk);
  child.stdout.on('data',chunk=>{stdout+=chunk;const match=/http:\/\/127\.0\.0\.1:(\d+)/.exec(stdout);if(match){clearTimeout(timer);resolve({child,url:'http://127.0.0.1:'+match[1]});}});
  child.once('exit',code=>{clearTimeout(timer);if(!stdout.includes('http://'))reject(Error('Backend exited '+code+': '+stderr));});
 });
}
async function stop(child){if(child.exitCode!==null)return;await new Promise(resolve=>{child.once('exit',resolve);child.kill('SIGTERM');});}
test('HTTP authentication, origin checks and persisted daily limit work across restart',async()=>{
 const state=await mkdtemp(path.join(os.tmpdir(),'canto-integration-'));let running;
 try{
  running=await start(state);
  const post=auth=>fetch(running.url+'/api/translate',{method:'POST',headers:{'Content-Type':'application/json',Authorization:auth},body:JSON.stringify({query:'请说慢一点'})});
  assert.equal((await post('Bearer wrong')).status,401);
  assert.equal((await fetch(running.url+'/health',{headers:{Origin:'https://unrelated.example'}})).status,403);
  const first=await post('Bearer '+token);assert.equal(first.status,200);assert.equal((await first.json()).candidates[0].reviewStatus,'unreviewed');
  const second=await post('Bearer '+token);assert.equal(second.status,429);assert.equal((await second.json()).error.code,'daily_limit');
  await stop(running.child);running=await start(state);
  const afterRestart=await post('Bearer '+token);assert.equal(afterRestart.status,429);assert.equal((await afterRestart.json()).error.code,'daily_limit');
 }finally{if(running)await stop(running.child);await rm(state,{recursive:true,force:true});}
});
