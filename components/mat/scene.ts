// @ts-nocheck
// The 3D competition table: renderer, printed mat, mission models, robot and its route planner.
// Plain three.js (no React) so the frame loop stays out of React's way; MatPortfolio.tsx owns the
// page around it and talks to it through the callbacks below.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { missions, stops, MAT, type Mission, type MissionId } from '@/content/mat';

export type MatEvents = {
  /** The program the robot is running, and the block it is on. */
  onProgram: (blocks: string[], on: number) => void;
  onStats: (s: { done: MissionId[]; cm: number; seconds: number }) => void;
  /** The robot arrived (stop is the route stop reached, for the route mission). */
  onArrive: (id: MissionId, stop?: number) => void;
  onBusy: (busy: boolean) => void;
};

export type MatScene = {
  drive: (id: MissionId) => Promise<void>;
  skip: () => void;
  setPanelOpen: (open: boolean) => void;
  dispose: () => void;
};

export function createMatScene(canvas: HTMLCanvasElement, portrait: string, ev: MatEvents): MatScene {
const HEAD=portrait;
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const S=MAT.mm/1000, CY=MAT.lane, CM=MAT.mm/10;
const wx=x=>(x-MAT.w/2)*S, wz=y=>(y-MAT.h/2)*S;
const M=missions;
const byId=Object.fromEntries(M.map(m=>[m.id,m]));
const route=stops.map(s=>({x:s.x,city:s.city,y:s.year}));
const st={x:byId.who.ax,y:byId.who.ay,a:-90,dist:0,time:0,done:new Set(),busy:false};
let disposed=false;
// ---------- renderer / scene
const renderer=new THREE.WebGLRenderer({canvas,antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.0;
renderer.outputColorSpace=THREE.SRGBColorSpace;
const scene=new THREE.Scene();
scene.background=new THREE.Color('#e8e8e4');
scene.fog=new THREE.Fog('#e8e8e4',4.5,9);
const pmrem=new THREE.PMREMGenerator(renderer);
scene.environment=pmrem.fromScene(new RoomEnvironment(),0.04).texture;
scene.environmentIntensity=0.55;
const camera=new THREE.PerspectiveCamera(32,1,0.05,30);
const controls=new OrbitControls(camera,canvas);
controls.enableDamping=true;controls.dampingFactor=0.08;controls.enablePan=false;
controls.minDistance=1.3;controls.maxDistance=3.6;controls.minPolarAngle=0.25;controls.maxPolarAngle=1.15;

const hemi=new THREE.HemisphereLight('#ffffff','#d8d4cc',0.9);scene.add(hemi);
const sun=new THREE.DirectionalLight('#fff6ea',2.2);
sun.position.set(-1.4,3.2,1.6);sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048);
Object.assign(sun.shadow.camera,{left:-1.6,right:1.6,top:1.1,bottom:-1.1,near:0.5,far:7});
sun.shadow.bias=-0.0004;sun.shadow.normalBias=0.02;sun.shadow.radius=4;
scene.add(sun);

const mat=(color,rough=0.6,metal=0,extra={})=>new THREE.MeshStandardMaterial({color,roughness:rough,metalness:metal,...extra});
const rbox=(w,h,d,r,m)=>{const g=new THREE.Mesh(new RoundedBoxGeometry(w,h,d,4,Math.min(r,w/2,h/2,d/2)),m);g.castShadow=true;g.receiveShadow=true;return g};
const cyl=(rt,rb,h,m,seg=32)=>{const g=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,seg),m);g.castShadow=true;g.receiveShadow=true;return g};
const add=(p,o,x=0,y=0,z=0)=>{o.position.set(x,y,z);p.add(o);return o};

const M_={
 frame:mat('#202124',0.45,0.1), wood:mat('#c9b79c',0.75), white:mat('#f4f4f1',0.5), grey:mat('#b9b9b4',0.55),
 dark:mat('#2b2d31',0.45,0.2), red:mat('#e0301a',0.38), rubber:mat('#151515',0.92), metal:mat('#cfd2d6',0.25,1),
 gold:mat('#d8a63a',0.22,1), pcb:mat('#1f6b45',0.5), chip:mat('#141414',0.4), cream:mat('#efe9dc',0.8), glass:mat('#ffffff',0.05,0,{transparent:true,opacity:0.35})
};

// ---------- floor + table
const floor=new THREE.Mesh(new THREE.PlaneGeometry(30,30),new THREE.ShadowMaterial({opacity:0.16}));
floor.rotation.x=-Math.PI/2;floor.position.y=-0.78;floor.receiveShadow=true;scene.add(floor);
const T=new THREE.Group();scene.add(T);
const MW=2000*S,MD=1000*S;
add(T,rbox(MW+0.16,0.05,MD+0.16,0.01,M_.wood),0,-0.026,0);
[[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([a,b])=>add(T,rbox(0.06,0.74,0.06,0.01,M_.dark),a*(MW/2-0.05),-0.42,b*(MD/2-0.05)));
// walls
const wallH=0.075,wallT=0.035;
add(T,rbox(MW+wallT*2,wallH,wallT,0.006,M_.frame),0,wallH/2,-MD/2-wallT/2);
add(T,rbox(MW+wallT*2,wallH,wallT,0.006,M_.frame),0,wallH/2,MD/2+wallT/2);
add(T,rbox(wallT,wallH,MD,0.006,M_.frame),-MW/2-wallT/2,wallH/2,0);
add(T,rbox(wallT,wallH,MD,0.006,M_.frame),MW/2+wallT/2,wallH/2,0);

// ---------- printed mat
const TW=4096,TH=2048,k=TW/2000;
const mc=document.createElement('canvas');mc.width=TW;mc.height=TH;const g=mc.getContext('2d');
function printMat(lit){
 g.fillStyle='#fbfbf8';g.fillRect(0,0,TW,TH);
 // grain
 const img=g.getImageData(0,0,TW,TH);for(let i=0;i<img.data.length;i+=4){const n=(Math.random()-.5)*5;img.data[i]+=n;img.data[i+1]+=n;img.data[i+2]+=n}g.putImageData(img,0,0);
 g.strokeStyle='rgba(0,0,0,.045)';g.lineWidth=2;
 for(let x=50;x<2000;x+=50){g.beginPath();g.moveTo(x*k,0);g.lineTo(x*k,TH);g.stroke()}
 for(let y=50;y<1000;y+=50){g.beginPath();g.moveTo(0,y*k);g.lineTo(TW,y*k);g.stroke()}
 // launch area
 const b=byId.who;g.save();g.beginPath();g.roundRect(b.x*k,b.y*k,b.w*k,b.h*k,30);g.clip();
 g.fillStyle='#fde4de';g.fillRect(b.x*k,b.y*k,b.w*k,b.h*k);g.strokeStyle='rgba(229,50,27,.22)';g.lineWidth=12;
 for(let i=-20;i<30;i++){g.beginPath();g.moveTo(b.x*k+i*90,b.y*k+b.h*k);g.lineTo(b.x*k+i*90+b.h*k,b.y*k);g.stroke()}g.restore();
 g.strokeStyle='#e5321b';g.lineWidth=8;g.beginPath();g.roundRect(b.x*k,b.y*k,b.w*k,b.h*k,30);g.stroke();
 // footprints
 for(const m of M){if(m.id=='who'||m.id=='route')continue;
  g.fillStyle=lit&&lit.has(m.id)?'rgba(229,50,27,.08)':'rgba(0,0,0,.03)';g.strokeStyle=lit&&lit.has(m.id)?'#e5321b':'rgba(0,0,0,.18)';g.lineWidth=5;
  g.beginPath();g.roundRect(m.x*k,m.y*k,m.w*k,m.h*k,26);g.fill();g.setLineDash([22,16]);g.stroke();g.setLineDash([]);
  g.fillStyle='rgba(0,0,0,.42)';g.font='600 58px "Archivo Variable", sans-serif';g.textAlign='center';
  g.fillText(m.name.toUpperCase(),(m.x+m.w/2)*k,(m.y<500?m.y+m.h+48:m.y-22)*k);
 }
 g.fillStyle='rgba(0,0,0,.42)';g.font='600 46px "Archivo Variable", sans-serif';g.textAlign='center';g.fillText('LAUNCH',(b.x+b.w/2)*k,(b.y-22)*k);
 // route line
 g.strokeStyle='#151517';g.lineWidth=34;g.lineCap='round';g.beginPath();g.moveTo(route[0].x*k,CY*k);g.lineTo(route[route.length-1].x*k,CY*k);g.stroke();
 g.textAlign='center';
 route.forEach((s,i)=>{g.fillStyle='#151517';g.font='700 56px "Archivo Variable", sans-serif';g.fillText(s.city,s.x*k,(CY-62)*k);g.fillStyle='#e5321b';g.font='600 52px "JetBrains Mono", monospace';g.fillText(s.y,s.x*k,(CY+86)*k)});
 // field print
 g.fillStyle='rgba(0,0,0,.35)';g.font='600 34px "JetBrains Mono", monospace';g.textAlign='left';g.fillText('ABDUL SAMADH · PORTFOLIO FIELD · DUBAI',40*k/2.048*2.048/k*k*0+60,TH-40);
 g.textAlign='right';g.fillText('2362 × 1143 MM',TW-60,TH-40);
}
printMat();
const matTex=new THREE.CanvasTexture(mc);matTex.colorSpace=THREE.SRGBColorSpace;matTex.anisotropy=renderer.capabilities.getMaxAnisotropy();
const matMesh=new THREE.Mesh(new THREE.PlaneGeometry(MW,MD),new THREE.MeshStandardMaterial({map:matTex,roughness:0.78}));
matMesh.rotation.x=-Math.PI/2;matMesh.position.y=0.0005;matMesh.receiveShadow=true;T.add(matMesh);

// ---------- text plaques (3D navigation signs)
function textTex(lines,w=512,h=192,bg='#ffffff',fg='#141416'){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle=bg;x.fillRect(0,0,w,h);x.fillStyle=fg;x.textAlign='center';x.textBaseline='middle';
 lines.forEach((l,i)=>{x.font=l.f;x.fillStyle=l.c||fg;x.fillText(l.t,w/2,h*(lines.length==1?.5:(.36+i*.34)))});const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t}
const groups={},signs={};
function sign(m){
 const s=new THREE.Group();
 const post=cyl(0.006,0.006,0.1,M_.metal);post.position.y=0.05;s.add(post);
 const foot=cyl(0.02,0.024,0.008,M_.dark);foot.position.y=0.004;s.add(foot);
 const board=rbox(0.19,0.07,0.012,0.006,M_.white);board.position.y=0.125;s.add(board);
 const face=new THREE.Mesh(new THREE.PlaneGeometry(0.178,0.06),new THREE.MeshStandardMaterial({map:textTex([{t:m.name,f:'800 110px "Archivo Variable", sans-serif'}]),roughness:0.5}));
 face.position.set(0,0.125,0.0065);s.add(face);
 const back=face.clone();back.rotation.y=Math.PI;back.position.set(0,0.125,-0.0065);s.add(back);
 const dot=new THREE.Mesh(new THREE.SphereGeometry(0.011,24,16),mat('#e5321b',0.3,0,{emissive:'#e5321b',emissiveIntensity:0}));dot.position.set(0.085,0.165,0);dot.castShadow=true;s.add(dot);
 s.userData={board,dot,base:0};
 return s;
}

// ---------- mission models
function brick(w,d,h,color,nx,nz){const gg=new THREE.Group(),m=mat(color,0.32);gg.add(rbox(w,h,d,0.0025,m)).position.y=h/2;
 const sx=w/nx,sz=d/nz;for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){const s=cyl(sx*0.3,sx*0.3,h*0.18,m,20);s.position.set(-w/2+sx*(i+.5),h+h*0.09,-d/2+sz*(j+.5));gg.add(s)}return gg}
function book(w,d,h,color){const gg=new THREE.Group();const cm=mat(color,0.55);
 add(gg,rbox(w,h*0.12,d,0.002,cm),0,h*0.06,0);add(gg,rbox(w,h*0.12,d,0.002,cm),0,h*0.94,0);
 add(gg,rbox(w*0.96,h*0.78,d*0.97,0.001,M_.cream),w*0.01,h*0.5,0);add(gg,rbox(w*0.06,h,d,0.003,cm),-w/2+w*0.02,h/2,0);return gg}
function robotModel(sc=1,flat=false){
 const r=new THREE.Group();
 const body=rbox(0.15*sc,0.05*sc,0.11*sc,0.014*sc,M_.dark);body.position.y=0.045*sc;r.add(body);
 const top=rbox(0.11*sc,0.03*sc,0.1*sc,0.012*sc,M_.red);top.position.set(-0.012*sc,0.08*sc,0);r.add(top);
 const scr=new THREE.Mesh(new THREE.PlaneGeometry(0.04*sc,0.026*sc),mat('#111',0.3,0,{emissive:'#36d6ff',emissiveIntensity:0.55}));scr.rotation.x=-Math.PI/2;scr.position.set(-0.02*sc,0.0955*sc,0);r.add(scr);
 const btn=cyl(0.007*sc,0.007*sc,0.004*sc,M_.white);btn.position.set(0.02*sc,0.096*sc,0);r.add(btn);
 const wheels=[];
 [-1,1].forEach(sd=>{const w=new THREE.Group();const tire=cyl(0.036*sc,0.036*sc,0.022*sc,M_.rubber,40);tire.rotation.x=Math.PI/2;w.add(tire);
  for(let i=0;i<16;i++){const tr=rbox(0.006*sc,0.004*sc,0.022*sc,0.001,M_.rubber);const a=i/16*Math.PI*2;tr.position.set(Math.cos(a)*0.036*sc,Math.sin(a)*0.036*sc,0);tr.rotation.z=a;w.add(tr)}
  const hub=cyl(0.02*sc,0.02*sc,0.024*sc,M_.metal,24);hub.rotation.x=Math.PI/2;w.add(hub);
  const spoke=rbox(0.034*sc,0.006*sc,0.026*sc,0.002,M_.red);w.add(spoke);
  w.position.set(0.02*sc,0.036*sc,sd*0.068*sc);r.add(w);wheels.push(w)});
 [-1,1].forEach(sd=>{const e=cyl(0.011*sc,0.011*sc,0.016*sc,M_.metal);e.rotation.z=Math.PI/2;e.position.set(0.082*sc,0.05*sc,sd*0.022*sc);r.add(e);
  const ein=cyl(0.007*sc,0.007*sc,0.002*sc,M_.chip);ein.rotation.z=Math.PI/2;ein.position.set(0.0905*sc,0.05*sc,sd*0.022*sc);r.add(ein)});
 const cast=new THREE.Mesh(new THREE.SphereGeometry(0.012*sc,20,14),M_.metal);cast.position.set(-0.06*sc,0.012*sc,0);cast.castShadow=true;r.add(cast);
 const sens=new THREE.Mesh(new THREE.CylinderGeometry(0.008*sc,0.008*sc,0.004*sc,20),mat('#fff',0.3,0,{emissive:'#ff4030',emissiveIntensity:1.2}));sens.position.set(0.065*sc,0.016*sc,0);r.add(sens);
 r.userData.wheels=wheels;return r}

function drone(){const d=new THREE.Group();d.add(rbox(0.05,0.018,0.05,0.008,M_.dark)).position.y=0.03;
 const props=[];[[1,1],[1,-1],[-1,1],[-1,-1]].forEach(([a,b])=>{const arm=rbox(0.065,0.006,0.008,0.002,M_.dark);arm.position.set(a*0.022,0.03,b*0.022);arm.rotation.y=Math.atan2(-b,a);d.add(arm);
  const mo=cyl(0.008,0.008,0.012,M_.metal);mo.position.set(a*0.045,0.036,b*0.045);d.add(mo);
  const p=new THREE.Group();p.add(rbox(0.05,0.0015,0.007,0.0007,mat('#e0301a',0.4)));p.position.set(a*0.045,0.044,b*0.045);d.add(p);props.push(p);
  const guard=new THREE.Mesh(new THREE.TorusGeometry(0.027,0.0016,8,40),M_.grey);guard.rotation.x=Math.PI/2;guard.position.set(a*0.045,0.044,b*0.045);d.add(guard)});
 [-1,1].forEach(s=>{const leg=rbox(0.004,0.028,0.05,0.001,M_.dark);leg.position.set(s*0.018,0.012,0);d.add(leg)});
 d.userData.props=props;return d}

function trophy(){const pts=[];const prof=[[0,0],[0.03,0],[0.03,0.008],[0.012,0.014],[0.008,0.04],[0.012,0.05],[0.034,0.07],[0.04,0.11],[0.038,0.112],[0.03,0.075],[0.0,0.068]];prof.forEach(([x,y])=>pts.push(new THREE.Vector2(x,y)));
 const m=new THREE.Mesh(new THREE.LatheGeometry(pts,48),M_.gold);m.castShadow=true;return m}

function flag(){const gg=new THREE.Group();const pole=cyl(0.004,0.004,0.24,M_.metal);pole.position.y=0.12;gg.add(pole);
 const c=document.createElement('canvas');c.width=256;c.height=160;const x=c.getContext('2d');for(let i=0;i<8;i++)for(let j=0;j<5;j++){x.fillStyle=(i+j)%2?'#141416':'#fafafa';x.fillRect(i*32,j*32,32,32)}
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
 const geo=new THREE.PlaneGeometry(0.12,0.075,16,6);geo.translate(0.06,0,0);
 const f=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({map:t,side:THREE.DoubleSide,roughness:0.8}));f.position.y=0.2;f.castShadow=true;gg.add(f);gg.userData.cloth=f;f.userData.base=geo.attributes.position.array.slice();return gg}

const anim=[];
function build(m){
 const G=new THREE.Group();G.userData.id=m.id;
 const cx=wx(m.x+m.w/2),cz=wz(m.y+m.h/2),W=m.w*S,D=m.h*S;G.position.set(cx,0,cz);
 if(m.id=='who'){
  const st_=new THREE.Group();const base=rbox(0.12,0.012,0.05,0.006,M_.white);base.position.y=0.006;st_.add(base);
  const tex=new THREE.TextureLoader().load(HEAD);tex.colorSpace=THREE.SRGBColorSpace;
  const fr=rbox(0.1,0.12,0.008,0.004,M_.dark);fr.position.set(0,0.075,0);fr.rotation.x=-0.18;st_.add(fr);
  const ph=new THREE.Mesh(new THREE.PlaneGeometry(0.088,0.108),new THREE.MeshStandardMaterial({map:tex,roughness:0.35}));ph.position.set(0,0.075,0.0045);ph.rotation.x=-0.18;
  ph.position.y+=Math.sin(0.18)*0;st_.add(ph);st_.position.set(-W*0.22,0,-D*0.28);st_.rotation.y=0.35;G.add(st_);
 }
 if(m.id=='books'){const cols=['#2b2d31','#e0301a','#d9d6cf','#8c8f94'];
  [0,1,2].forEach(i=>{const b=book(0.16-i*0.012,0.115-i*0.006,0.026,cols[i]);b.position.set(-W*0.18,i*0.026,D*0.05);b.rotation.y=0.15*(i-1);G.add(b)});
  for(let i=0;i<5;i++){const h=0.13+((i*37)%5)*0.008,b=book(0.024,0.1,h,cols[(i+1)%4]);b.rotation.z=Math.PI/2;b.rotation.y=Math.PI/2;
   const bb=new THREE.Group();b.rotation.set(0,0,0);const bk=book(0.11,0.024,h,cols[(i+1)%4]);bk.rotation.z=-Math.PI/2;bk.position.y=0.11;bb.add(bk);
   bb.position.set(W*0.08+i*0.028,0,-D*0.08);G.add(bb)}
  const end=rbox(0.012,0.12,0.11,0.004,M_.metal);end.position.set(W*0.08+5*0.028,0.06,-D*0.08);G.add(end);
 }
 if(m.id=='builds'){
  [-1,0,1].forEach(i=>{const p=rbox(W*0.27,0.016,D*0.62,0.006,M_.white);p.position.set(i*W*0.33,0.008,0);G.add(p)});
  const d=drone();d.position.set(-W*0.33,0.016,0);G.add(d);anim.push(t=>d.userData.props.forEach((p,j)=>p.rotation.y=t*(j%2?-22:22)));
  const city=new THREE.Group();[[0,0,.07,'#d9d6cf'],[.035,.02,.11,'#b9b9b4'],[-.035,.03,.05,'#ecebe6'],[.03,-.035,.06,'#e0301a'],[-.03,-.03,.09,'#9fa2a7'],[0,.045,.04,'#d9d6cf']].forEach(([x,z,h,c])=>{const b=rbox(0.03,h,0.03,0.003,mat(c,0.6));b.position.set(x,h/2,z);city.add(b);
   for(let f=0.012;f<h-0.008;f+=0.014){const wdw=new THREE.Mesh(new THREE.PlaneGeometry(0.022,0.005),mat('#2b2d31',0.2));wdw.position.set(x,f,z+0.0152);city.add(wdw)}});
  city.position.set(0,0.016,0);G.add(city);
  const rb=robotModel(0.55);rb.position.set(W*0.33,0.016,0);rb.rotation.y=0.6;G.add(rb);
 }
 if(m.id=='briefs'){const cols=['#d9d6cf','#b9b9b4','#ecebe6','#8c8f94'];
  const tray=rbox(W*0.86,0.008,D*0.78,0.004,M_.dark);tray.position.y=0.004;G.add(tray);
  for(let a=0;a<4;a++)for(let b=0;b<3;b++){const br=brick(0.048,0.048,0.019,(a==3&&b==0)?'#e0301a':cols[(a+b)%4],2,2);br.position.set((a-1.5)*W*0.2,0.008,(b-1)*D*0.24);br.rotation.y=((a*7+b*3)%5-2)*0.03;G.add(br)}
 }
 if(m.id=='contact'){
  const wallM=mat('#141416',0.5);const pw=W*0.5,pd=D*0.62;
  [[0,-pd/2,pw,0.008],[-pw/2,0,0.008,pd],[pw/2,0,0.008,pd]].forEach(([x,z,w,d])=>{const b=rbox(w,0.03,d,0.003,wallM);b.position.set(x,0.015,z-D*0.04);G.add(b)});
  const f=flag();f.position.set(pw/2+0.03,0,-pd/2-D*0.04);G.add(f);
  anim.push(t=>{const geo=f.userData.cloth.geometry,p=geo.attributes.position,b=f.userData.cloth.userData.base;for(let i=0;i<p.count;i++){const x=b[i*3];p.array[i*3+2]=Math.sin(x*60-t*5)*0.006*(x/0.12)}p.needsUpdate=true;geo.computeVertexNormals()});
 }
 if(m.id=='stack'){
  const tray=rbox(W*0.8,0.03,D*0.8,0.006,mat('#d9d6cf',0.55));tray.position.y=0.015;G.add(tray);
  for(let i=1;i<3;i++){const dv=rbox(0.004,0.036,D*0.76,0.001,mat('#c7c5bf',0.6));dv.position.set(-W*0.4+i*W*0.8/3,0.02,0);G.add(dv);const dh=rbox(W*0.76,0.036,0.004,0.001,mat('#c7c5bf',0.6));dh.position.set(0,0.02,-D*0.4+i*D*0.8/3);G.add(dh)}
  const cx_=a=>-W*0.4+(a+.5)*W*0.8/3,cz_=b=>-D*0.4+(b+.5)*D*0.8/3;
  const pcb=g2=>{const p=new THREE.Group();p.add(rbox(0.06,0.003,0.04,0.001,M_.pcb));for(let i=0;i<3;i++){const c=rbox(0.01,0.004,0.008,0.0005,M_.chip);c.position.set(-0.015+i*0.015,0.003,0);p.add(c)}const usb=rbox(0.012,0.006,0.01,0.001,M_.metal);usb.position.set(-0.028,0.004,0.012);p.add(usb);return p};
  [[0,0,'pcb'],[1,0,'brick'],[2,0,'wheel'],[0,1,'brick2'],[1,1,'pcb'],[2,1,'servo'],[0,2,'wheel'],[1,2,'brickr'],[2,2,'pcb']].forEach(([a,b,t])=>{let o;
   if(t=='pcb')o=pcb();if(t=='brick')o=brick(0.04,0.02,0.016,'#ecebe6',4,2);if(t=='brick2')o=brick(0.032,0.032,0.016,'#8c8f94',2,2);if(t=='brickr')o=brick(0.032,0.032,0.016,'#e0301a',2,2);
   if(t=='wheel'){o=new THREE.Group();const w=cyl(0.02,0.02,0.014,M_.rubber,32);o.add(w);w.position.y=0.007;const h=cyl(0.011,0.011,0.016,M_.metal,20);h.position.y=0.008;o.add(h)}
   if(t=='servo'){o=new THREE.Group();o.add(rbox(0.04,0.02,0.02,0.002,M_.dark)).position.y=0.012;const s=cyl(0.005,0.005,0.006,M_.white);s.position.set(0.01,0.025,0);o.add(s)}
   o.position.set(cx_(a),0.031,cz_(b));G.add(o)});
 }
 if(m.id=='scale'){
  [[0,0.05,'#ecebe6'],[-1,0.032,'#d9d6cf'],[1,0.02,'#d9d6cf']].forEach(([i,h,c])=>{const p=rbox(W*0.26,h,D*0.42,0.005,mat(c,0.5));p.position.set(i*W*0.27,h/2,0);G.add(p)});
  const tr=trophy();tr.position.set(0,0.05,0);G.add(tr);
  const md=new THREE.Mesh(new THREE.CylinderGeometry(0.018,0.018,0.004,32),M_.gold);md.rotation.x=Math.PI/2-0.3;md.position.set(-W*0.27,0.052,0);md.castShadow=true;G.add(md);
 }
 if(m.id=='words'){
  [0,1,2].forEach(i=>{const base=rbox(0.13,0.012,0.034,0.004,M_.dark);const gg=new THREE.Group();base.position.y=0.005;gg.add(base);
   const q=[['Clear and','practical'],['Clarity and','structure'],['Thoughtfully','structured']][i];
   const card=new THREE.Mesh(new THREE.BoxGeometry(0.13,0.088,0.004),[M_.white,M_.white,M_.white,M_.white,new THREE.MeshStandardMaterial({map:textTex([{t:'“'+q[0],f:'700 64px "Archivo Variable", sans-serif'},{t:q[1]+'”',f:'700 64px "Archivo Variable", sans-serif',c:'#e0301a'}],512,352),roughness:0.3}),M_.glass]);
   card.position.y=0.054;card.castShadow=true;gg.add(card);gg.position.set((i-1)*W*0.3,0,(i%2?-1:1)*D*0.08);gg.rotation.y=(1-i)*0.25;G.add(gg)});
 }
 return G;
}

const pickables=[];
for(const m of M){if(m.id=='route')continue;const G=build(m);T.add(G);groups[m.id]=G;
 const s=sign(m);const fx=wx(m.x+m.w*(m.id=='who'?0.78:0.88)),fz=m.y<500?wz(m.y+m.h)-0.02:wz(m.y)+0.02;
 if(m.id=='who'){s.position.set(fx,0,wz(m.y)+0.02);}else s.position.set(fx,0,fz);
 s.rotation.y=m.y<500?0:0;T.add(s);signs[m.id]=s;
 G.traverse(o=>{if(o.isMesh)pickables.push(o);o.userData.mid=m.id});s.traverse(o=>{if(o.isMesh)pickables.push(o);o.userData.mid=m.id});
 // invisible hit volume
 const hit=new THREE.Mesh(new THREE.BoxGeometry(m.w*S,0.12,m.h*S),new THREE.MeshBasicMaterial({visible:false}));hit.position.set(wx(m.x+m.w/2),0.06,wz(m.y+m.h/2));hit.userData.mid=m.id;T.add(hit);pickables.push(hit);
}
// route pins
const pins=route.map((s,i)=>{const p=new THREE.Group();const b=cyl(0.016,0.019,0.008,M_.dark);b.position.y=0.004;p.add(b);
 const top=new THREE.Mesh(new THREE.SphereGeometry(0.013,24,16),mat('#ffffff',0.3,0,{emissive:'#e5321b',emissiveIntensity:0}));top.position.y=0.02;top.castShadow=true;p.add(top);
 p.position.set(wx(s.x),0,wz(CY)+0.045);p.userData.top=top;p.traverse(o=>{o.userData.mid='route';if(o.isMesh)pickables.push(o)});T.add(p);return p});
{const hit=new THREE.Mesh(new THREE.BoxGeometry(1250*S,0.06,90*S),new THREE.MeshBasicMaterial({visible:false}));hit.position.set(wx(1020),0.03,0);hit.userData.mid='route';T.add(hit);pickables.push(hit)}

// robot
const robot=robotModel(1);T.add(robot);
const ring=new THREE.Mesh(new THREE.RingGeometry(0.1,0.108,64),new THREE.MeshBasicMaterial({color:'#e5321b',transparent:true,opacity:0}));ring.rotation.x=-Math.PI/2;ring.position.y=0.002;T.add(ring);
function placeRobot(){robot.position.set(wx(st.x),0,wz(st.y));robot.rotation.y=-st.a*Math.PI/180}
placeRobot();
// planned path (dotted)
let trail=null;
function drawTrail(pts){if(trail){T.remove(trail);trail.geometry.dispose()}const v=[];pts.forEach(p=>v.push(new THREE.Vector3(wx(p[0]),0.002,wz(p[1]))));
 const geo=new THREE.BufferGeometry().setFromPoints(v);trail=new THREE.Line(geo,new THREE.LineDashedMaterial({color:'#e5321b',dashSize:0.012,gapSize:0.018}));trail.computeLineDistances();T.add(trail)}


// ---------- camera framing
let port=false;const camGoal=new THREE.Vector3(),tgtGoal=new THREE.Vector3();
function frame(){const w=canvas.clientWidth||innerWidth,h=canvas.clientHeight||innerHeight;renderer.setSize(w,h,false);camera.aspect=w/h;port=w/h<0.85;
 if(port){camera.fov=54;camera.up.set(1,0,0);camGoal.set(-1.5,2.55,0);tgtGoal.set(-0.1,0,0);controls.enableRotate=false}
 else{camera.fov=w/h<1.3?42:33;camera.up.set(0,1,0);camGoal.set(0.05,1.95,2.15);tgtGoal.set(0,-0.04,0.06);controls.enableRotate=true}
 for(const id in signs)signs[id].rotation.y=port?-Math.PI/2:0;
 camera.updateProjectionMatrix();camera.position.copy(camGoal);controls.target.copy(tgtGoal);controls.update()}
const ro=new ResizeObserver(frame);ro.observe(canvas);frame();

// ---------- picking / hover
const ray=new THREE.Raycaster(),ptr=new THREE.Vector2();let hover=null,downAt=null;
function pick(e){const r=canvas.getBoundingClientRect();ptr.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(ptr,camera);const h=ray.intersectObjects(pickables,false)[0];return h?h.object.userData.mid:null}
const onMove=e=>{hover=pick(e);canvas.style.cursor=hover?'pointer':'grab'};
const onDown=e=>{downAt=[e.clientX,e.clientY]};
const onUp=e=>{if(downAt&&Math.hypot(e.clientX-downAt[0],e.clientY-downAt[1])<6){const id=pick(e);if(id)drive(id)}downAt=null};
canvas.addEventListener('pointermove',onMove);canvas.addEventListener('pointerdown',onDown);canvas.addEventListener('pointerup',onUp);

// ---------- planning: up to the centre lane, along it, then into the mission
const norm=a=>((a+540)%360)-180;
function plan(m){const segs=[],pts=[];let x=st.x,y=st.y,a=st.a;
 const turn=ta=>{const d=norm(ta-a);if(Math.abs(d)<1)return;segs.push({k:'turn',fa:a,ta:a+d,d});a+=d};
 const go=(nx,ny)=>{if(Math.hypot(nx-x,ny-y)<2)return;turn(Math.atan2(ny-y,nx-x)*180/Math.PI);segs.push({k:'move',fx:x,fy:y,tx:nx,ty:ny,d:Math.hypot(nx-x,ny-y)});pts.push([nx,ny]);x=nx;y=ny};
 pts.push([x,y]);
 if(Math.hypot(x-m.ax,y-m.ay)<3){if(m.id=='route'){turn(0);segs.push({k:'follow'})}else turn(m.hd);return{segs,pts}}
 if(Math.abs(y-CY)>2)go(x,CY);go(m.ax,CY);
 if(m.id=='route'){turn(0);segs.push({k:'follow'});return{segs,pts}}
 go(m.ax,m.ay);turn(m.hd);return{segs,pts}}
function blocks(segs,m){const o=[];for(const s of segs){if(s.k=='turn')o.push(`turn ${s.d<0?'left':'right'} ${Math.round(Math.abs(s.d))}°`);if(s.k=='move')o.push(`move ${Math.round(s.d*CM)} cm`)}o.push(m.id=='route'?'follow line, stop at each dot':`run mission: ${m.name}`);return o}
const ease=t=>t<.5?2*t*t:1-((-2*t+2)**2)/2;let skipping=false;
function animate(dur,fn){return new Promise(res=>{if(reduce||skipping||disposed){fn(1);return res()}const t0=performance.now();const tick=now=>{const t=Math.min(1,(now-t0)/dur);fn(ease(t));if(t<1&&!skipping&&!disposed)requestAnimationFrame(tick);else{fn(1);res()}};requestAnimationFrame(tick)})}
const wait=ms=>new Promise(r=>setTimeout(r,(reduce||skipping)?0:ms));
const stats=()=>ev.onStats({done:[...st.done],cm:Math.round(st.dist*CM),seconds:st.time});
let wheelRot=0;const WR=0.036;
function roll(dd){wheelRot+=dd*S/WR;robot.userData.wheels.forEach(w=>w.rotation.z=-wheelRot)}
function lightPins(n){pins.forEach((p,i)=>p.userData.top.material.emissiveIntensity=(st.done.has('route')||i<=n)?1.4:0)}
async function drive(id){if(st.busy||disposed)return;const m=byId[id];st.busy=true;skipping=false;ev.onBusy(true);
 const {segs,pts}=plan(m),list=blocks(segs,m);if(id=='route')pts.push([route[route.length-1].x,CY]);drawTrail(pts);let bi=0;
 for(const s of segs){if(s.k!='follow')ev.onProgram(list,bi);const t0=performance.now();
  if(s.k=='turn')await animate(Math.abs(s.d)*3.4+150,t=>{st.a=s.fa+(s.ta-s.fa)*t;placeRobot()});
  if(s.k=='move'){const base=st.dist;let last=0;await animate(s.d*1.6+300,t=>{st.x=s.fx+(s.tx-s.fx)*t;st.y=s.fy+(s.ty-s.fy)*t;roll((t-last)*s.d);last=t;st.dist=base+s.d*t;placeRobot();stats()})}
  if(s.k=='follow'){ev.onProgram(list,bi);for(let i=0;i<route.length;i++){const fx=st.x,d=route[i].x-fx,base=st.dist;let last=0;if(d>1)await animate(d*2.3+200,t=>{st.x=fx+d*t;roll((t-last)*d);last=t;st.dist=base+d*t;placeRobot();stats()});lightPins(i);ev.onArrive('route',i);await wait(650)}}
  st.time+=(performance.now()-t0)/1000;stats();bi++}
 ev.onProgram(list,list.length-1);st.done.add(id);printMat(st.done);matTex.needsUpdate=true;lightPins(route.length-1);
 ring.position.set(wx(st.x),0.002,wz(st.y));ring.material.opacity=0.9;
 stats();ev.onArrive(id,id=='route'?route.length-1:undefined);st.busy=false;ev.onBusy(false)}

let shift=0;
// ---------- loop
const clock=new THREE.Clock();let raf=0;
function loop(){const t=clock.getElapsedTime();
 for(const id in signs){const s=signs[id],on=hover===id;s.userData.base+=((on?0.025:0)-s.userData.base)*0.18;s.position.y=s.userData.base;s.userData.dot.material.emissiveIntensity=on||st.done.has(id)?1.3:0;
  const G=groups[id];G.position.y+=(((hover===id)?0.008:0)-G.position.y)*0.18}
 if(!reduce)anim.forEach(f=>f(t));
 ring.material.opacity*=0.985;
 {const lean=st.busy&&!port?robot.position.x*0.2:0;const gx=tgtGoal.x+(port?0:shift)+lean,dx=(gx-controls.target.x)*0.05;controls.target.x+=dx;camera.position.x+=dx}
 controls.update();renderer.render(scene,camera);raf=requestAnimationFrame(loop)}
loop();

return {
 drive,
 skip:()=>{skipping=true},
 setPanelOpen:open=>{shift=open&&!port&&canvas.clientWidth>760?0.36:0},
 dispose:()=>{disposed=true;cancelAnimationFrame(raf);ro.disconnect();canvas.removeEventListener('pointermove',onMove);canvas.removeEventListener('pointerdown',onDown);canvas.removeEventListener('pointerup',onUp);controls.dispose();
  scene.traverse(o=>{if(o.geometry)o.geometry.dispose();const ms=Array.isArray(o.material)?o.material:o.material?[o.material]:[];ms.forEach(m=>{if(m.map)m.map.dispose();m.dispose()})});pmrem.dispose();renderer.dispose()}
};
}
