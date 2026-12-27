const B={sc:new K.Scene(),cam:new K.Cam(30,16/9,.01,30),pz:[],let:[]};
B.sc.environment=K.scene.environment;B.sc.environmentIntensity=1.05;
{const a=new K.Dir('#ffffff',1.1);a.position.set(-1.5,2.2,2.6);B.sc.add(a);const b=new K.Dir('#FFE2B0',.8);b.position.set(2.4,.6,1.2);B.sc.add(b)}
let sd=7;const rnd=()=>{sd=(sd*16807)%2147483647;return sd/2147483647},R2=(a,b)=>a+(b-a)*rnd();
const E3=x=>{x=Math.min(1,Math.max(0,x));return 1-Math.pow(1-x,4)};
window.ready=(async()=>{
 const V=K.V3,E=10,letras=await K.load('kyn3d-letras-kyn.glb'),G={};letras.traverse(o=>{if(o.isMesh)G[o.name]=o});
 const ord=['K','Y','N','corazon'];let x=0;const gap=.0045,cen=[];
 for(const n of ord){const g=G[n].geometry.clone();if(n==='corazon')g.scale(.62,.62,.8);g.computeBoundingBox();const b=g.boundingBox;g.translate(-b.min.x,-(b.min.y),-(b.min.z+b.max.z)/2);const w=b.max.x-b.min.x;
  const solid=new K.Mesh(g,new K.Phys({color:new K.Color(n==='corazon'?'#E85DA0':'#3F4A8E'),roughness:.42,clearcoat:.5,clearcoatRoughness:.35,transparent:true,flatShading:!G[n].geometry.attributes.normal}));
  const glass=new K.Mesh(g,new K.Phys({color:new K.Color(n==='corazon'?'#F7C3DB':'#E6EBFF'),emissive:new K.Color(n==='corazon'?'#F29BC4':'#C3CDF5'),emissiveIntensity:.62,roughness:.12,clearcoat:1,clearcoatRoughness:.05,transparent:true,opacity:0,depthWrite:false,flatShading:true,envMapIntensity:1.4}));
  const gr=new K.Group();gr.add(solid,glass);gr.scale.setScalar(E);gr.position.set(x*E,0,0);B.sc.add(gr);B.let.push({n,gr,solid,glass,w:w*E,h:(b.max.y-b.min.y)*E,d:(b.max.z-b.min.z)*E,x0:x*E});x+=w+gap}
 const W=(x-gap)*E;B.let.forEach(l=>{l.x0-=W/2;l.gr.position.x=l.x0;l.gr.position.y=-.13});B.W=W;
 const src={};for(const [k,f,s] of [['th','tornillo-hembra',.03],['tm','tornillo-macho',.03],['d','d-ring',.085],['p','mosqueton-perno',.17],['g','mosqueton-gatillo',.17],['h','paseo-hebilla',.10],['q','paseo-argolla-cuadrada',.085]]){const m=await K.load('kyn3d-'+f+'.glb');const b=new K.Box().setFromObject(m),c=b.getCenter(new V),z=b.getSize(new V);m.position.sub(c);const w=new K.Group();w.add(m);w.scale.setScalar(s/Math.max(z.x,z.y,z.z));if(k==='h')m.traverse(n=>{if(n.material&&n.material.color){n.material.color.r*=1.02;n.material.color.g*=.8;n.material.color.b*=.62}});const o=new K.Group();o.add(w);src[k]=o}
 const T=[];const L=Object.fromEntries(B.let.map(l=>[l.n,l]));const at=(l,fx,fy)=>{if(!l.ok){const g=l.solid.geometry,P=g.attributes.position,I=g.index,n=I?I.count:P.count,zm=g.boundingBox?0:0;let zM=-1;for(let i=0;i<P.count;i++)zM=Math.max(zM,P.getZ(i));const tr=[];for(let i=0;i<n;i+=3){const q=[0,1,2].map(j=>I?I.getX(i+j):i+j);if(q.every(v=>P.getZ(v)>zM-.0012))tr.push(q.map(v=>[P.getX(v)*E,P.getY(v)*E]))}
  const inT=(x,y)=>tr.some(([a,b,c])=>{const s=(p,q)=>(x-q[0])*(p[1]-q[1])-(p[0]-q[0])*(y-q[1]);const u=s(a,b),v=s(b,c),w=s(c,a);return !((u<0||v<0||w<0)&&(u>0||v>0||w>0))});l.ok=[];const R=.0165;for(let i=0;i<=60;i++)for(let j=0;j<=70;j++){const x=l.w*i/60,y=l.h*j/70;let k=inT(x,y);for(let a=0;k&&a<8;a++)k=inT(x+R*Math.cos(a*.785),y+R*Math.sin(a*.785));if(k)l.ok.push([x,y])}}
  let b=[l.w*fx,l.h*fy],m=9;for(const q of l.ok){const e=Math.hypot(q[0]-l.w*fx,q[1]-l.h*fy);if(e<m){m=e;b=q}}return[l.x0+b[0],-.13+b[1],l.d/2+.004]};
 for(const [n,a,b] of [['K',0,1],['K',0,0],['K',1,1],['K',1,0],['Y',0,1],['Y',1,1],['Y',.5,0],['N',0,1],['N',0,0],['N',1,1],['N',1,0]])T.push(at(L[n],a,b));
 const kinds=['th','d','p','th','q','g','tm','h','th','d','tm','p','th','h','g','tm','d','th','q','tm','p','h','th','g','d','tm','th','q','tm','d','h','th'];
 T.forEach(t=>mk('th',t));kinds.forEach(k=>mk(k,null));
 function mk(k,t){const o=src[k].clone(true),a=rnd()*6.283,r=R2(.28,.92),z=R2(-.4,.78);const f=[Math.cos(a)*r*1.25,Math.sin(a)*r*.72+.02,z];const l=B.let[Math.floor(rnd()*3)];B.sc.add(o);
  B.pz.push({o,t,f,s:t||[l.x0+l.w*rnd(),-.13+l.h*rnd(),0],e:[R2(-3,3),R2(-3,3),R2(-3,3)],w:[R2(-.5,.5),R2(-.6,.6),R2(-.4,.4)],dl:R2(0,.16),k})}
 for(let i=0;i<90;i++)B.dust=(B.dust||[]).concat({a:rnd()*6.283,r:R2(.1,1.25),y:R2(.5,.9),z:R2(-.5,.9),s:Math.pow(rnd(),2.2),p:rnd()*6.28,d:R2(0,.25)});
})();
// x: 0 = letras solidas, 1 = piezas flotando; g: brillo
function poseB(x,time,solid,camk){
 for(const l of B.let){l.solid.material.opacity=solid;l.solid.visible=solid>.01;l.solid.material.depthWrite=solid>.6;l.glass.material.opacity=(1-solid)*.5;l.glass.visible=solid<.99}
 for(const p of B.pz){const k=Math.min(1,Math.max(0,x*(1+p.dl)-p.dl*(x<1?1:0))),e=k,fl=time;const f=[p.f[0]*(1+.05*fl),p.f[1]+.03*Math.sin(fl*.9+p.e[0]),p.f[2]+.05*fl*.4];p.o.position.set(L(p.s[0],f[0],e),L(p.s[1],f[1],e)+.05*Math.sin(Math.PI*e),L(p.s[2],f[2],e));
  p.o.rotation.set(L(Math.PI/2,p.e[0]+p.w[0]*fl,e),L(0,p.e[1]+p.w[1]*fl,e),L(0,p.e[2]+p.w[2]*fl,e));p.o.visible=!!p.t||e>.02;const q=p.t?1.45-.3*e:Math.min(1,e*5);p.o.scale.setScalar(Math.max(.001,q))}
 const a=.10*Math.sin(camk*1.1)-.04;B.cam.position.set(Math.sin(a)*1.7,.10,Math.cos(a)*(1.7-.12*Math.sin(camk*.8)));B.cam.lookAt(0,-.02,0);B.cam.updateMatrixWorld();
}
function bg(){const g=o.createLinearGradient(0,0,1920,1080);g.addColorStop(0,'#B9C2E8');g.addColorStop(.55,'#9CA8DB');g.addColorStop(1,'#8795D2');o.globalCompositeOperation='source-over';o.globalAlpha=1;o.filter='none';o.fillStyle=g;o.fillRect(0,0,1920,1080)}
function layer(f){if(f<=0)return;const c=document.getElementById('c');sm.clearRect(0,0,480,270);sm.filter='brightness(0) blur(7px)';sm.drawImage(c,0,0,480,270);o.globalAlpha=.28*f;o.drawImage(sm.canvas,-28,18,2035,1145);o.globalAlpha=f;o.drawImage(c,0,0,1920,1080);o.globalAlpha=1}
function glow(f,y=520){if(f<=0)return;const g=o.createRadialGradient(960,y,0,960,y,900);g.addColorStop(0,`rgba(255,240,205,${.85*f})`);g.addColorStop(.25,`rgba(255,226,170,${.42*f})`);g.addColorStop(1,'rgba(255,226,170,0)');o.globalCompositeOperation='screen';o.fillStyle=g;o.fillRect(0,0,1920,1080);o.globalCompositeOperation='source-over'}
function dust(x,time,f){if(f<=0)return;o.globalCompositeOperation='screen';for(const d of B.dust){const k=x,X=Math.cos(d.a+.05*time)*d.r*k,Y=Math.sin(d.a+.05*time)*d.r*d.y*k+.03*Math.sin(time*.8+d.p),v=new K.V3(X,Y,d.z*k).project(B.cam),px=(v.x+1)*960,py=(1-v.y)*540,s=3+22*d.s,al=f*(.35+.45*Math.sin(time*1.7+d.p)**2);const g=o.createRadialGradient(px,py,0,px,py,s);g.addColorStop(0,`rgba(255,244,214,${al})`);g.addColorStop(.35,`rgba(255,222,160,${al*.45})`);g.addColorStop(1,'rgba(255,222,160,0)');o.fillStyle=g;o.fillRect(px-s,py-s,2*s,2*s)}o.globalCompositeOperation='source-over'}
window.DUR2=18.4;
const TA=3.7,VEL=1.13,TB=15.25;
window.frame=(t)=>{
 bg();
 const inB=t<4.35,outB=t>TB-.05,fA=Math.min(S((t-TA)/.45),S((TB+.45-t)/.45));
 if(inB||outB){let x,time,solid,g,ck,f,du;
  if(inB){const u=t-.75;x=E3(u/1.5);if(u<0)x=0;time=Math.max(0,u);solid=1-S((t-.65)/.55);g=t<.75?S((t-.25)/.5):1-S((t-.75)/1.5);ck=t;f=1-S((t-3.65)/.4);du=S(u/.4)*f}
  else{const u=t-TB;x=1-S((u-.35)/1.45);time=2.6-u*.6;if(time<0)time=0;solid=S((u-1.55)/.5);g=.9*S((u-1.0)/.7)*(1-S((u-1.75)/.9));ck=(t-DUR2)*1;f=S((u-.05)/.45);du=f*S(x*2)}
  poseB(x,time,solid,ck);K.r.render(B.sc,B.cam);glow(g*f*.55);layer(f);dust(x,time,du);glow(g*f*.5)}
 if(fA>0&&t>=TA){window.frameA((t-TA)*VEL);layer(fA)}
};
