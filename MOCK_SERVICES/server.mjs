import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const fixtureDir = path.resolve(here, '../FIXTURES');
const transactions = JSON.parse(fs.readFileSync(path.join(fixtureDir, 'transactions.json'), 'utf8'));
const samples = JSON.parse(fs.readFileSync(path.join(fixtureDir, 'weather_response_samples.json'), 'utf8'));
const port = Number(process.env.MOCK_PORT || 4100);
const token = process.env.CHANNEL_TOKEN;
if (!token) { console.error('Set CHANNEL_TOKEN in your environment before starting.'); process.exit(1); }
const deliveries=[];
const json=(res,status,body)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(body));};
const readBody=async req=>{let text=''; for await(const part of req){text+=part;if(text.length>32768)throw new Error('body_too_large');}return JSON.parse(text);};
const app=http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,`http://localhost:${port}`);
  if(req.method==='GET'&&url.pathname==='/health')return json(res,200,{ok:true,service:'mock-support'});
  if(req.method==='GET'&&url.pathname.startsWith('/mock/transactions/')){
   const id=decodeURIComponent(url.pathname.split('/').pop());const record=transactions.find(x=>x.transaction_id===id);
   return record?json(res,200,record):json(res,404,{error:'transaction_not_found'});
  }
  if(req.method==='GET'&&url.pathname==='/mock/weather'){
   const lat=Number(url.searchParams.get('latitude'));const lon=Number(url.searchParams.get('longitude'));
   const match=Object.values(samples).find(x=>Math.abs(x.latitude-lat)<0.0002&&Math.abs(x.longitude-lon)<0.0002);
   return match?json(res,200,match):json(res,404,{error:'weather_location_not_found'});
  }
  if(req.method==='GET'&&url.pathname==='/mock/channel/deliveries')return json(res,200,{count:deliveries.length,deliveries});
  if(req.method==='POST'&&url.pathname==='/mock/channel/webhook'){
   if(req.headers['x-channel-token']!==token)return json(res,401,{error:'unauthorized_channel'});
   const payload=await readBody(req);
   if(payload?.event!=='transaction_weather_notification'||typeof payload?.transaction_id!=='string'||typeof payload?.weather?.temperature_c!=='number')return json(res,422,{error:'invalid_notification_shape'});
   const deliveryId=`DEL-${String(deliveries.length+1).padStart(4,'0')}`;
   deliveries.push({delivery_id:deliveryId,received_at:new Date().toISOString(),payload});
   return json(res,201,{accepted:true,delivery_id:deliveryId});
  }
  json(res,404,{error:'not_found'});
 }catch(error){json(res,error.message==='body_too_large'?413:400,{error:'invalid_request'});}
});
app.listen(port,'127.0.0.1',()=>console.log(`Mock transaction/weather/channel services at http://127.0.0.1:${port}`));
