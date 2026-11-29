import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
const port= 4129;const secret='ephemeral-check-only';
const mock=spawn(process.execPath,[new URL('../MOCK_SERVICES/server.mjs',import.meta.url).pathname],{env:{...process.env,MOCK_PORT:String(port),CHANNEL_TOKEN:secret},stdio:['ignore','pipe','pipe']});
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const base=`http://127.0.0.1:${port}`;
try {
 let ready=false;
 for(let n=0;n<40;n++){try{const r=await fetch(base+'/health');ready=r.ok;if(ready)break;}catch{}await delay(100);}
 assert.ok(ready,'mock server did not start');
 let r=await fetch(base+'/mock/transactions/TXN-2601101');assert.equal(r.status,200);const tx=await r.json();assert.equal(tx.status,'SUCCESS');
 r=await fetch(`${base}/mock/weather?latitude=${tx.location.latitude}&longitude=${tx.location.longitude}`);assert.equal(r.status,200);const w=await r.json();assert.equal(typeof w.current.temperature_2m,'number');
 r=await fetch(base+'/mock/channel/webhook',{method:'POST',headers:{'Content-Type':'application/json','X-Channel-Token':'wrong'},body:JSON.stringify({event:'transaction_weather_notification',transaction_id:tx.transaction_id,weather:{temperature_c:20}})});assert.equal(r.status,401);
 r=await fetch(base+'/mock/channel/webhook',{method:'POST',headers:{'Content-Type':'application/json','X-Channel-Token':secret},body:JSON.stringify({event:'transaction_weather_notification',transaction_id:tx.transaction_id,weather:{temperature_c:20}})});assert.equal(r.status,201);
 r=await fetch(base+'/mock/channel/deliveries');assert.equal((await r.json()).count,1);
 console.log('PASS: transaction fixture, weather fixture, unauthorized webhook rejection, authorized receiver storage');
} finally {mock.kill('SIGTERM');}
