import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reserveQuota,releaseQuota} from '../cloudflare/quota.mjs';
const now=Date.parse('2026-12-07T03:00:00Z');
test('shared persisted counter survives object recreation and enforces daily limit',()=>{
 let state=reserveQuota(null,{now,limit:2,requestID:'a'});state=releaseQuota(state,'a');
 state=JSON.parse(JSON.stringify(state));state=reserveQuota(state,{now:now+1000,limit:2,requestID:'b'});state=releaseQuota(state,'b');
 assert.equal(state.count,2);assert.throws(()=>reserveQuota(state,{now:now+2000,limit:2,requestID:'c'}),e=>e.code==='daily_limit');
});
test('Hong Kong midnight resets daily count without clearing live leases or minute limits',()=>{
 const before=Date.parse('2026-12-07T15:59:59Z');let state=reserveQuota(null,{now:before,limit:1,requestID:'a'});state=releaseQuota(state,'a');
 const next=reserveQuota(state,{now:before+2000,limit:1,requestID:'b'});assert.equal(next.count,1);assert.notEqual(next.day,state.day);assert.equal(next.minute.length,2);
});
test('concurrent reservations stop at two; expired leases do not lock service forever',()=>{
 let state=reserveQuota(null,{now,requestID:'a'});state=reserveQuota(state,{now,requestID:'b'});
 assert.throws(()=>reserveQuota(state,{now,requestID:'c'}),e=>e.code==='rate_limit');
 const next=reserveQuota(state,{now:now+36000,requestID:'c'});assert.equal(next.leases.length,1);assert.equal(next.count,3);
});
test('invalid quota state and configuration fail closed',()=>{
 assert.throws(()=>reserveQuota({count:'bad'},{now,requestID:'a'}),e=>e.code==='quota_state');
 assert.throws(()=>reserveQuota(null,{now,limit:NaN,requestID:'a'}),e=>e.code==='bad_configuration');
});
