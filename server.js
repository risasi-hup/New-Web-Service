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
/* zaman çarkı: gerçek izleyici ölçümü ve sahibin girdiği satışlar (Türkiye saati, UTC+3) */
const PF=path.join(DATA,'pilot.json');let pl={ilk:0,gun:{},satis:{}};try{pl=JSON.parse(fs.readFileSync(PF))}catch{}
let cur='',seenIds=new Set(),perIp=new Map(),dirty=false;
function slot(){const d=new Date(Date.now()+108e5),g=d.toISOString().slice(0,10),m=d.getUTCHours()*60+d.getUTCMinutes();
if(cur!==g+m){cur=g+m;seenIds=new Set();perIp=new Map()}
const a=pl.gun[g]||(pl.gun[g]={});if(a[m]===undefined){a[m]=0;dirty=true}if(!pl.ilk)pl.ilk=Date.now();return{g,m,a}}
const save=()=>{fs.writeFileSync(PF,JSON.stringify(pl));dirty=false};
slot();setInterval(()=>{slot();if(dirty)save()},10000);
app.post('/pilot/ping',(q,r)=>{const{m,a}=slot(),id=String(q.get('x-id')||'').slice(0,40),ip=String(q.get('x-forwarded-for')||q.socket.remoteAddress).split(',').pop().trim();
if(id&&!seenIds.has(id)&&(perIp.get(ip)||0)<20){seenIds.add(id);perIp.set(ip,(perIp.get(ip)||0)+1);a[m]++;dirty=true}r.json({})});
app.get('/pilot/state',(q,r)=>{const{g,m,a}=slot(),gun=/^\d{4}-\d\d-\d\d$/.test(q.query.gun)?q.query.gun:g,dk=new Array(1440).fill(null);
for(const[k,v]of Object.entries(pl.gun[gun]||{}))dk[k]=v;
r.json({t:Date.now(),gun,bugun:g,basla:Date.parse(gun+'T00:00:00+03:00'),ofset:180,ad:'KindWave',fiyat:+process.env.FIYAT||1,para:'USDT',simdi:a[m],ilk:pl.ilk,dakika:dk,satis:pl.satis[gun]||[],sartlar:null,gezgin:'https://bscscan.com/tx/',muhur:null})});
app.post('/pilot/satis',auth,express.json(),(q,r)=>{const{gun,b,n,k,tx}=q.body||{};const l=pl.satis[gun]||[];
if(!/^\d{4}-\d\d-\d\d$/.test(gun)||!Number.isInteger(b)||!Number.isInteger(n)||b<0||n<1||b+n>1440||!k||l.some(x=>b<x.b+x.n&&x.b<b+n))return r.sendStatus(400);
l.push({b,n,k:String(k).slice(0,60),tx:/^0x[0-9a-fA-F]{64}$/.test(tx)?tx:''});pl.satis[gun]=l.sort((x,y)=>x.b-y.b);save();r.json({})});
app.delete('/pilot/satis/:gun/:b',auth,(q,r)=>{const g=q.params.gun;if(pl.satis[g]){pl.satis[g]=pl.satis[g].filter(x=>x.b!==+q.params.b);save()}r.json({})});
app.listen(process.env.PORT||3000);
