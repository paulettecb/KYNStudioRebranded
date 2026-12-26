const HEX={sky:'#8795d2',brown:'#8a5a3c',olive:'#5f6b32',navy:'#1f2b43'};
const api=KYN3D.mount(document.getElementById('c'),{colorCorta:HEX.navy,colorLarga:HEX.navy,largo:'1.2',modelUrl:f=>'kyn3d-'+f,dracoPath:'./',mosqueton:'lobster',autoArmar:false,nombre:{texto:'',alto:26,pos:0}});
const K=window.__k,o=document.getElementById('o').getContext('2d');
let cur={p:[.4,0,.4],m:[0,0,0],u:[0,1,0],f:34};
window.__cam=(cam)=>{cam.position.set(...cur.p);cam.up.set(...cur.u);if(cam.fov!==cur.f){cam.fov=cur.f;cam.updateProjectionMatrix()}cam.lookAt(...cur.m)};
function paint(){const g=o.createLinearGradient(0,0,1920,1080);g.addColorStop(0,'#B9C2E8');g.addColorStop(.55,'#9CA8DB');g.addColorStop(1,'#8795D2');o.globalAlpha=1;o.filter='none';o.fillStyle=g;o.fillRect(0,0,1920,1080);const c=document.getElementById('c');o.globalAlpha=.26;o.filter='brightness(0) blur(26px)';o.drawImage(c,34,58,1920,1080);o.globalAlpha=1;o.filter='none';o.drawImage(c,0,0,1920,1080)}
window.probe=(clock,cam,step)=>{ if(step)api.irPaso(step); window.__t=clock;cur=Object.assign(cur,cam);K.tick();paint()};
window.api=api;
const S=x=>{x=Math.min(1,Math.max(0,x));return x*x*x*(x*(6*x-15)+10)},L=(a,b,k)=>a+(b-a)*k;
const lin=(t,ks)=>{for(let i=1;i<ks.length;i++)if(t<=ks[i][0]){const[a,b]=[ks[i-1],ks[i]];return L(a[1],b[1],(t-a[0])/(b[0]-a[0]))}return ks[ks.length-1][1]};
window.DUR=14;
const FE=2.667,CLK=[[0,.22],[3.0,1.93],[3.8,2.5],[4.1,FE],[4.3,FE+.28],[5.8,FE+1.38],[6.3,FE+1.55],[9.1,FE+3.02],[10.4,FE+3.75],[14,FE+5]];
// mira(y), distancia, direccion, bajada
const ST=[{m:[0,-.19,0],d:.23,v:[.30,-.10,.95],b:.012},{m:[0,.16,0],d:.24,v:[.36,.12,.92],b:.012},{m:[0,1.015,0],d:.25,v:[.34,-.12,.93],b:.012},{m:[.05,.385,.1],d:1.08,v:[.38,-.44,.81],b:.03}];
const MV=[[2.75,3.9],[5.8,7.0],[8.95,10.6]];
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),mix=(a,b,k)=>'#'+rgb(a).map((v,i)=>Math.round(L(v,rgb(b)[i],k)).toString(16).padStart(2,'0')).join('');
const COL=[[0,'navy','navy'],[10.7,'brown','navy'],[11.6,'olive','brown'],[12.5,'sky','navy']];
let paso=0;window.fade=1;
const _p=paint;
window.frame=(t)=>{const V=lin(t,CLK);if(!paso){window.__t=0;cur.f=32;api.irPaso(2);paso=2}if(paso===2&&V>=FE){window.__t=FE;K.tick();api.irPaso(3);paso=3}window.__t=V;
 let k=0;for(const[a,b]of MV)k+=S((t-a)/(b-a));const i=Math.min(2,Math.floor(k)),q=k-i,A=ST[i],B=ST[i+1];
 const m=A.m.map((x,j)=>L(x,B.m[j],q)),d=L(A.d,B.d,q)+(i<2?.10*Math.sin(Math.PI*q):0)-.004*Math.sin(t*.7),v=A.v.map((x,j)=>L(x,B.v[j],q));
 v[0]+=.05*Math.sin(t*.55);v[1]+=t>9?.10*(t-9)/5:.03*Math.sin(t*.4);const n=Math.hypot(...v),b=L(A.b,B.b,q);m[0]-=b;
 cur={p:m.map((x,j)=>x+v[j]/n*d),m,u:[1,0,0],f:32};
 let c=['navy','navy'].map(x=>HEX[x]);for(let j=1;j<COL.length;j++){const s=S((t-COL[j][0])/.4);c=[mix(c[0],HEX[COL[j][1]],s),mix(c[1],HEX[COL[j][2]],s)]}api.pintarCorta(c[0]);api.pintarLarga(c[1]);
 K.tick();const f=Math.min(S(t/.5),S((DUR-t)/.45));paint2(f)};
function paint2(f){const g=o.createLinearGradient(0,0,1920,1080);g.addColorStop(0,'#B9C2E8');g.addColorStop(.55,'#9CA8DB');g.addColorStop(1,'#8795D2');o.globalAlpha=1;o.filter='none';o.fillStyle=g;o.fillRect(0,0,1920,1080);const c=document.getElementById('c');sm.clearRect(0,0,480,270);sm.filter='brightness(0) blur(7px)';sm.drawImage(c,0,0,480,270);o.globalAlpha=.28*f;o.drawImage(sm.canvas,-28,18,2035,1145);o.globalAlpha=f;o.drawImage(c,0,0,1920,1080);o.globalAlpha=1}
const sm=Object.assign(document.createElement('canvas'),{width:480,height:270}).getContext('2d');
