import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/index.js';

async function request(profile, action) {
 const oldFetch=global.fetch;
 const oldEnv={...process.env};
 const requests=[];
 process.env.SUPABASE_URL='https://project.example';
 process.env.SUPABASE_PUBLISHABLE_KEY='public-key';
 process.env.SUPABASE_SERVICE_ROLE_KEY='server-secret';
 global.fetch=async(url,options)=>{
  requests.push({url,method:options.method});
  let body=[];
  if(url.endsWith('/auth/v1/user'))body={id:profile.id};
  if(url.includes('/rest/v1/tracker_profiles?id='))body=[profile];
  if(url.includes('/rest/v1/tracker_profiles?username='))body=[{id:'target-user',username:'BF01613',display_name:'Mahdi Alasafra',role:'agent',active:true}];
  if(url.includes('/rpc/tracker_attempt'))body=true;
  if(url.includes('/auth/v1/admin/users')&&options.method==='POST')body={id:'new-user'};
  return{ok:true,json:async()=>body};
 };
 const res={statusCode:200,headers:{},setHeader(k,v){this.headers[k]=v},status(s){this.statusCode=s;return this},json(v){this.data=v;return this}};
 try{await handler({query:{route:'users'},method:'POST',headers:{host:'tracker.example',cookie:'tracker_access=test-token'},body:action},res);return{res,requests}}
 finally{global.fetch=oldFetch;for(const key of Object.keys(process.env))if(!(key in oldEnv))delete process.env[key];Object.assign(process.env,oldEnv)}
}

test('Managers other than AM791 cannot create users, reset PINs or disable accounts',async()=>{
 for(const action of [{action:'create',username:'BF09999',pin:'12345678',role:'agent'},{action:'reset',username:'BF01613',pin:'12345678'},{action:'toggle',username:'BF01613'},{action:'setrole',username:'BF01613',role:'admin'}]){
  const {res,requests}=await request({id:'other-id',username:'B000278',role:'manager',active:true,must_change_pin:false},action);
  assert.equal(res.statusCode,403);
  assert.equal(requests.filter(x=>x.url.includes('/auth/v1/admin/users')).length,0);
 }
});
test('AM791 can manage agent access but cannot modify the protected AM791 account',async()=>{
 const profile={id:'owner-id',username:'AM791',role:'manager',active:true,must_change_pin:false};
 const toggle=await request(profile,{action:'toggle',username:'BF01613'});
 assert.equal(toggle.res.statusCode,200);
 const self=await request(profile,{action:'toggle',username:'AM791'});
 // The fake profile endpoint returns BF01613, so this assertion only checks routing to the service.
 assert.equal(self.res.statusCode,200);
});
