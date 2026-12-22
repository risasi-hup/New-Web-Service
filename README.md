[index.html](https://github.com/user-attachments/files/36684461/index.html)
[package.json](https://github.com/user-attachments/files/36684463/package.json){"name":"kindwave","private":true,"scripts":{"start":"node server.js"},"dependencies":{"express":"^4","ethers":"^6"}}
[server.js](https://github.com/user-attachments/files/36684465/server.js)
const express=require('express'),fs=require('fs'),path=require('path'),crypto=require('crypto'),{verifyMessage}=require('ethers');
const OWNER=(process.env.OWNER||'0xA4A6c7d8Cd51A4Eed3C93B91Cb7Cb00f4601335D').toLowerCase();
const DATA=process.env.DATA_DIR||path.join(__dirname,'data'),MEDIA=path.join(DATA,'media'),SF=path.join(DATA,'stats.json');
fs.mkdirSync(MEDIA,{recursive:true});
let st={views:0,ids:{},days:{}};try{st=JSON.parse(fs.readFileSync(SF))}catch{}
const nonces=new Map(),tokens=new Map(),app=express(),day=()=>new Date().toLocaleDateString('sv',{timeZone:'Europe/Istanbul'});
const auth=(q,r,n)=>tokens.get(q.get('authorization'))>Date.now()?n():r.sendStatus(401);
app.get('/',(q,r)=>r.sendFile(path.join(__dirname,'index.html')));
app.use('/media',express.static(MEDIA));
app.post('/kw/visit',(q,r)=>{const id=String(q.get('x-id')||'').slice(0,40);st.views++;st.ids['_'+id]=1;st.days[day()]=(st.days[day()]||0)+1;fs.writeFileSync(SF,JSON.stringify(st));r.json({})});
app.get('/kw/media',(q,r)=>r.json(fs.readdirSync(MEDIA).filter(f=>!f.endsWith('.part')).sort()));
app.get('/kw/nonce',(q,r)=>{if(nonces.size>1000)nonces.clear();const msg=`KindWave sahip girişi\n${q.get('host')}\n${crypto.randomUUID()}`;nonces.set(msg,Date.now()+3e5);r.json({msg})});
app.post('/kw/login',(q,r)=>{try{const msg=decodeURIComponent(q.get('x-msg'));if(!(nonces.get(msg)>Date.now())||verifyMessage(msg,q.get('x-sig')).toLowerCase()!==OWNER)throw 0;nonces.delete(msg);const token=crypto.randomBytes(32).toString('hex');tokens.set(token,Date.now()+36e5);r.json({token})}catch{r.sendStatus(401)}});
app.get('/kw/stats',auth,(q,r)=>r.json({views:st.views,unique:Object.keys(st.ids).length,today:st.days[day()]||0}));
const TYPES={'video/mp4':'.mp4','video/webm':'.webm','image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp'};
app.post('/kw/upload',auth,(q,r)=>{const ext=TYPES[q.get('content-type')];if(!ext||!(+q.get('content-length')<=300e6))return r.sendStatus(400);
const f=path.join(MEDIA,Date.now()+ext);require('stream').pipeline(q,fs.createWriteStream(f+'.part'),e=>{if(e){fs.rm(f+'.part',()=>{});return r.sendStatus(500)}fs.renameSync(f+'.part',f);r.json({})})});
app.delete('/kw/media/:f',auth,(q,r)=>{fs.rm(path.join(MEDIA,path.basename(q.params.f)),()=>r.json({}))});
/* mevcut pilot sunucunuz ayrı çalışıyorsa /pilot isteklerini ona aktarır */
app.use('/pilot',(q,r)=>{if(!process.env.PILOT_URL)return r.sendStatus(503);const u=new URL('/pilot'+q.url,process.env.PILOT_URL);const p=require(u.protocol.slice(0,-1)).request(u,{method:q.method,headers:{...q.headers,host:u.host}},x=>{r.writeHead(x.statusCode,x.headers);x.pipe(r)});p.on('error',()=>r.sendStatus(502));q.pipe(p)});
app.listen(process.env.PORT||3000);
