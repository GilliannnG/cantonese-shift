import {APIError} from '../server/translate.mjs';
export function reserveQuota(previous,{now=Date.now(),limit=30,requestID}){
 if(!Number.isInteger(limit)||limit<1||limit>1000)throw new APIError(503,'bad_configuration','后端调用限额配置不正确。');
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Hong_Kong'}).format(new Date(now));
 if(previous!=null&&(typeof previous!=='object'||!Number.isInteger(previous.count)||previous.count<0||typeof previous.day!=='string'||!Array.isArray(previous.minute)||!Array.isArray(previous.leases)))throw new APIError(503,'quota_state','调用计数暂时不可用，请稍后重试。');
 const state=previous||{day,count:0,minute:[],leases:[]};
 const minute=state.minute.filter(time=>Number.isFinite(time)&&now-time<60000),leases=state.leases.filter(item=>typeof item?.id==='string'&&item.until>now);
 if(minute.length>=5||leases.length>=2)throw new APIError(429,'rate_limit','请求太快，请稍后再试。');
 const count=(state.day===day?state.count:0)+1;
 if(count>limit)throw new APIError(429,'daily_limit','今天的 AI 调用次数已用完；本机词库仍可查询。');
 return {day,count,minute:[...minute,now],leases:[...leases,{id:requestID,until:now+35000}]};
}
export function releaseQuota(state,id){return state?{...state,leases:state.leases.filter(item=>item.id!==id)}:state;}
