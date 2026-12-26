// El relieve no puede devolver un valor inválido en el borde de la pantalla: dejaba rayas blancas.
{const k='bumpmap_pars_fragment',v='return normalize( abs( fDet ) * surf_norm - vGrad );';if(!T.ShaderChunk[k].includes(v)&&!T.ShaderChunk[k].includes('inversesqrt(lr)'))console.warn('relieve sin corregir');
T.ShaderChunk[k]=T.ShaderChunk[k].replace(v,'vec3 nr=abs(fDet)*surf_norm-vGrad;float lr=dot(nr,nr);return lr>1e-24&&lr<1e24?nr*inversesqrt(lr):surf_norm;')}
'use strict'
const $=id=>document.getElementById(id),PI=Math.PI, tau=PI*2, sin=Math.sin,cos=Math.cos,V=(x,y,z)=>new T.Vector3(x,y,z)
let seed=9687;const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const renderer=new T.WebGLRenderer({canvas:$('stage'),antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:true})
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true
const scene=new T.Scene(),camera=new T.PerspectiveCamera(43,1,.035,135)
scene.background=new T.Color('#ffc89d')
const group=(x=0,y=0,z=0,p=scene)=>{let o=new T.Group();o.position.set(x,y,z);p.add(o);return o}
const mat=(color,roughness=.55,metalness=0,o={})=>new T.MeshStandardMaterial({color,roughness,metalness,...o})
const unlit=(color,o={})=>new T.MeshBasicMaterial({color,...o})
const tex=(w,h,paint,srgb=true)=>{let c=document.createElement('canvas');c.width=w;c.height=h;paint(c.getContext('2d'),w,h);let t=new T.CanvasTexture(c);if(srgb)t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t}
const repeat=(t,u,v)=>{t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(u,v);return t}
const noiseMap=(kind,u,v)=>repeat(tex(512,512,(c,w,h)=>{
 let a=c.createImageData(w,h)
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  let k=4*(j*w+i),n=rnd()-.5,t=j+3.4*sin(i/85+j/25)+2*sin(i/27-j/38)+1.5*sin(i/209)
  let b=kind===0?174+25*sin(t*.9+sin(t*4))+15*sin(t*3.5)+18*sin(t*.19+i/129)+n*32:
      kind===1?185+26*sin(i*2)+19*cos(j*2)+13*cos((j+i)*2.9)+67*n:190+41*n+4*sin(i/6+j/8)+5*cos(i/30)*sin(j/20)
  a.data.set([b,b,b,255],k)
 }c.putImageData(a,0,0)
},false),u,v)
const woodTex=noiseMap(0,1,1), fabricTex=noiseMap(1,1,1),stoneTex=noiseMap(2,2,2)
const textured=(col,t,rough=.74,b=.011)=>mat(col,rough,0,{map:t,bumpMap:t,bumpScale:b})
const oak=textured(0xd99965,woodTex,.43,.0065),darkOak=textured(0x754637,woodTex,.55,.007),grain=textured(0xa06b4d,woodTex,.43,.008),plaster=textured(0xf4dcc0,stoneTex), charcoal=mat(0x20212a,.42,.29), petrol=textured(0x264744,fabricTex,.84,.006),ink=mat(0x15191b,.3,.27),bronze=mat(0xc09266,.35,.51),alum=mat(0x9a9392,.28,.68),cream=mat(0xeac9a5,.53),glass=mat(0x9fc2be,.15,.1,{transparent:true,opacity:.13,depthWrite:false}),brass=mat(0xedc88b,.28,.61)
const warm=unlit(0xffdda0),bright=unlit(0xfff3d0),mint=unlit(0x8af9df)
const gcache=new Map()
function cached(k,fn){if(!gcache.has(k))gcache.set(k,fn());return gcache.get(k)}
function mesh(g,m,x,y,z,p=scene){let o=new T.Mesh(g,m);o.position.set(x,y,z);p.add(o);o.castShadow=!(m.isMeshBasicMaterial||m.transparent);o.receiveShadow=!m.isMeshBasicMaterial;return o}
const cube=new T.BoxGeometry(1,1,1)
function box(x,y,z,w,h,d,m,r=0,p=scene){if(r>0)return mesh(cached([w,h,d,r]+'',()=>new T.RoundedBoxGeometry(w,h,d,2,r)),m,x,y,z,p)
 let o=mesh(cube,m,x,y,z,p);o.scale.set(w,h,d);return o}
const Gball=new T.SphereGeometry(1,24,16)
function ball(x,y,z,w,h,d,m,p=scene){let o=mesh(Gball,m,x,y,z,p);o.scale.set(w,h,d);return o}
function cyl(x,y,z,r,h,m,p=scene,k=1,n=32){let o=mesh(cached('c'+k+'/'+n,()=>new T.CylinderGeometry(k,1,1,n)),m,x,y,z,p);o.scale.set(r,h,r);return o}
function torus(x,y,z,r,t,m,p=scene){let o=mesh(cached('t'+r+'/'+t,()=>new T.TorusGeometry(r,t,10,72)),m,x,y,z,p);o.rotation.x=PI/2;return o}
function line(a,b,r,m,p=scene,k=1){const A=V(...a),B=V(...b),C=A.clone().lerp(B,.5);let o=cyl(C.x,C.y,C.z,r,A.distanceTo(B),m,p,k,10);o.quaternion.setFromUnitVectors(V(0,1,0),B.sub(A).normalize());return o}
function bend(points,r,m,p=scene,n=20){return mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(a=>V(...a))),n,r,7,false),m,0,0,0,p)}
const planeGeo=new T.PlaneGeometry(1,1)
function panel(x,y,z,w,h,m,p=scene){let o=mesh(planeGeo,m,x,y,z,p);o.scale.set(w,h,1);o.castShadow=false;return o}
function gradient(stops){return tex(128,128,(c,w,h)=>{let g=c.createRadialGradient(64,64,0,64,64,64);stops.forEach(([v,col])=>g.addColorStop(v,col));c.fillStyle=g;c.fillRect(0,0,w,h)})}
const shadowTex=gradient([[0,'#100a0bda'],[.5,'#100a0b88'],[1,'#100a0b00']]),glowTex=gradient([[0,'#fff1c2ff'],[.12,'#ffbd7980'],[.35,'#ff955132'],[1,'#ff611000']])
const shadowM=new Map()
function shade(x,y,z,w,d,p=scene,op=.65){if(!shadowM.has(op))shadowM.set(op,unlit(0xffffff,{map:shadowTex,transparent:true,depthWrite:false,opacity:op}));let o=panel(x,y,z,w,d,shadowM.get(op),p);o.rotation.x=-PI/2;return o}
function halo(x,y,z,w,h,op,p=scene){let s=new T.Sprite(new T.SpriteMaterial({map:glowTex,transparent:true,opacity:op,blending:T.AdditiveBlending,depthWrite:false}));s.position.set(x,y,z);s.scale.set(w,h,1);p.add(s);return s}
function lit(x,y,z,col,power,dist,p=scene){let l=new T.PointLight(col,power,dist,2);l.position.set(x,y,z);p.add(l);return l}
const skyLight=new T.HemisphereLight(0xfff0e9,0xbc988d,1.54);scene.add(skyLight)
let key=new T.DirectionalLight(0xffdeb0,2.65);key.position.set(-8,6,-3);key.target.position.set(1,0,2);scene.add(key,key.target);key.castShadow=true
Object.assign(key.shadow.camera,{left:-8,right:8,top:7,bottom:-7,near:.1,far:26});const shadowSize=Math.min(renderer.capabilities.maxTextureSize,matchMedia('(pointer: coarse)').matches?2048:4096);key.shadow.mapSize.set(shadowSize,shadowSize);key.shadow.normalBias=.008;key.shadow.bias=-.00014;key.shadow.radius=3
const fill=new T.DirectionalLight(0xd2e8fc,.64);fill.position.set(2,6,5);scene.add(fill)
const skyline=tex(4096,1536,(c,w,h)=>{
 let grad=c.createLinearGradient(0,0,0,h)
 for(let [t,v] of [[0,'#51587d'],[.25,'#817e9f'],[.44,'#e19c8a'],[.53,'#ffcc8e'],[.56,'#f4ae85'],[.77,'#444053'],[1,'#211f2b']])grad.addColorStop(t,v)
 c.fillStyle=grad;c.fillRect(0,0,w,h)
 for(let i=0;i<120;i++){let x=rnd()*w,y=280+rnd()*465;c.fillStyle='rgba(255,220,195,'+(.02+rnd()*.11)+')';c.beginPath();c.ellipse(x,y,20+rnd()*320,1+rnd()*7,-.035,0,tau);c.fill()}
 const sx=w*.49,sy=h*.478;let sun=c.createRadialGradient(sx,sy,18,sx,sy,530);sun.addColorStop(0,'#fffece');sun.addColorStop(.23,'#ffd179ab');sun.addColorStop(1,'#ff984000');c.fillStyle=sun;c.fillRect(0,0,w,h);c.fillStyle='#fff9dd';c.beginPath();c.arc(sx,sy,28,0,tau);c.fill()
 for(let j=0;j<3;j++){c.fillStyle=['#c39391','#a5777d','#826678'][j];c.beginPath();c.moveTo(0,h);for(let x=0;x<=w;x+=4)c.lineTo(x,845+j*28+sin(x/97+j*6)*20+sin(x/53)*6+sin(x/15+j)*4);c.lineTo(w,h);c.fill()}
 for(let j=0;j<4;j++)for(let x=-15;x<w;){let b=10+rnd()*(18+j*13),y=810+100*j+rnd()*130-(rnd()<.13?rnd()*195:0),floor=7+j*2
 c.fillStyle=['#ab7e80','#866774','#685669','#38394c'][j];c.fillRect(x,y,b,h);c.fillRect(x+b*.22,y-7,b*.44,9);if(rnd()<.14)c.fillRect(x+b*.45,y-44,2,50)
 c.fillStyle='#ffd5aa36';c.fillRect(x,y,b*.16,h)
 for(let m=0;m<Math.min(27,(h-y)/floor);m++)for(let k=0;k<b-7;k+=6){if(rnd()>.6)continue;c.fillStyle=rnd()<.51?'#ffdc9877':'#2c2c4738';c.fillRect(x+3+k,y+4+m*floor,3,floor*.42)} x+=b+2
 }})
const outside=mesh(new T.CylinderGeometry(46,46,52,128,1,true),unlit(0xffffff,{map:skyline,side:T.BackSide}),0,1,0);outside.rotation.y=1.13;outside.castShadow=false
// Interior
const floorM=textured(0x6c5650,stoneTex,.42);floorM.transparent=true;floorM.opacity=.9;floorM.depthWrite=false
const mirror=new T.Reflector(new T.PlaneGeometry(15,14),{color:0x908579,textureWidth:1024,textureHeight:576,clipBias:.002});mirror.rotation.x=-PI/2;mirror.position.set(0,-.009,1.5);scene.add(mirror)
const ground=panel(0,0,1.5,15,14,floorM);ground.rotation.x=-PI/2;ground.renderOrder=-4
const joint=mat(0x433a36)
for(let i=-5;i<=5;i++)box(i*1.45,.001,1.5,.006,.002,14,joint)
for(let i=-3;i<6;i++)box(0,.001,i*1.45,15,.002,.006,joint)
box(0,5.28,1.5,14.2,.28,11.8,darkOak)
for(let i=-23;i<=23;i++)box(i*.3,5.08,1.5,.085,.18,11.7,grain)
for(let i of [-5,-1.6,1.6,5])box(i,4.97,1.5,.035,.023,11,warm)
function windowWall(x,z,len,rot){let p=group(x,0,z);p.rotation.y=rot
 for(let j=0;j<=len;j++){let a=j-len/2;box(a,2.56,0,.047,5.13,.14,charcoal,0,p);box(a+.027,2.56,.07,.012,5.13,.012,bronze,0,p)}
 for(let y of [.2,1.06,4.25,5])box(0,y,0,len,.052,.135,charcoal,0,p)
 box(0,.1,0,len,.2,.29,bronze,0,p);box(0,.21,0,len,.04,.33,oak,0,p)
}
windowWall(-4,-4.25,6,0);windowWall(-7,1.25,11,PI/2)
box(3,2.56,-4.45,8.15,5.12,.38,darkOak)
for(let i=0;i<106;i++){const x=-1+i*.076;box(x,2.61,-4.2,.053,4.98,.11,i%3?grain:oak)}
box(3,4.89,-4.04,8,.23,.38,darkOak);box(3,4.75,-4.04,8,.025,.22,warm)
box(3,.33,-3.93,8,.58,.6,grain,.045);box(3,.649,-3.93,8,.05,.66,ink,.015)
for(let i=0;i<11;i++)box(-.92+i*.73,.32,-3.62,.009,.58,.01,ink)
box(3,.08,-3.59,7.9,.032,.024,warm)
shade(3,.014,-3.53,11.5,1.5)
box(7,2.55,1.52,.24,5.1,11.65,plaster)
lit(2.3,4.48,-3.32,0xffba74,3.6,4.3)
lit(-2,2.85,-.4,0xffc584,5,4)
lit(4.9,2.91,1.4,0xffc895,5.5,5)
function type(c,str,x,y,size,color='#fff0d8',weight=500,font='Segoe UI'){c.fillStyle=color;c.font=weight+' '+size+'px "'+font+'",Arial';c.fillText(str,x,y)}
function rect(c,x,y,w,h,col,r=0){c.fillStyle=col;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}
const charts=window.pantallas({T,tex,unlit})
const title=unlit(0xffebc2,{depthWrite:false,transparent:true,map:tex(1700,300,(c,w,h)=>{c.strokeStyle='#fff';c.lineWidth=17;c.lineCap='round';for(let i=0;i<3;i++){c.beginPath();c.arc(170,153,100-i*31,PI,2*PI);c.lineTo(270-i*31,211+i*16);c.stroke();c.beginPath();c.moveTo(70+i*31,153);c.lineTo(70+i*31,211+i*16);c.stroke()}c.fillStyle='#fff';c.fillRect(161,146,18,116);type(c,'J A R V I S',342,232,223,'#fff',500)})})
panel(1.67,3.82,-4.055,3.51,.62,title)
box(1.58,2.19,-4.05,4.12,2.34,.13,ink,.065)
panel(1.58,2.19,-3.976,4,2.2,charts[0])
box(1.58,.992,-4,3.6,.015,.045,warm)
function shelves(x,y,z,rot,n){let p=group(x,y,z);p.rotation.y=rot
box(0,2.46,0,n,4.7,.15,darkOak,0,p)
for(let k=0;k<5;k++){let yy=.71+k*.9;box(0,yy,.23,n,.064,.43,grain,.018,p)
 if(k>0)box(0,yy-.04,.315,n-.12,.013,.023,warm,0,p)
 if(k===4)continue
 for(let s=-1;s<=1;s+=2){
 let a=n*.235*s
 if((k+s+1)%3===0){let col=k===0?bronze:cream;cyl(a,yy+.17,.23,.123,.28,col,p,1.22);cyl(a,yy+.34,.23,.15,.11,col,p,.57);cyl(a,yy+.46,.23,.086,.15,col,p,.87)}
 else {let u=a-.44;for(let i=0;i<6+rnd()*5;i++){let h=.29+rnd()*.27,w=.054+rnd()*.05;box(u,yy+.032+h/2,.235,w,h,.22,[petrol,cream,darkOak,ink,grain][Math.floor(rnd()*5)],0,p);box(u,yy+.11,.35,w*.7,.013,.009,brass,0,p);u+=w+.009}}
 }}
for(let side of [-1,0,1])box(n/2*side,2.46,.225,.047,4.7,.46,grain,0,p)
}
shelves(5.47,0,-4.09,0,2.82)
shelves(6.84,0,-1.07,-PI/2,4.35)
function pendant(x,y,z,r){line([x,y,z],[x,5.19,z],.009,ink)
cyl(x,y+.81*r,z,.066,.12,bronze)
ball(x,y,z,r,r*.81,r,bright);for(let t=-6;t<=6;t++){let a=t*.135;torus(x,y+a*r*.81,z,r*Math.sqrt(1-a*a),.0036,warm)}
halo(x,y,z+.35*r,r*5,r*5,.52)}
pendant(-4.65,3.61,-1.6,.52);pendant(-3.63,3.16,-1.87,.37);pendant(-4.77,2.84,-.65,.29)
function ring(x,y,z,r){for(let a of [0,tau/3,tau*2/3])line([x+r*cos(a),y,z+r*sin(a)],[x+r*cos(a),5.16,z+r*sin(a)],.006,bronze)
torus(x,y,z,r,.044,bronze);torus(x,y-.03,z,r,.036,bright);halo(x,y-.1,z,2.1*r,.46,.38)}
ring(1.75,3.83,1.12,1.56);ring(1.75,4.12,1.12,1.16)
const plantCols=[0x355143,0x546b42,0x83994d,0x687d3d,0x263f32].map(v=>mat(v,.56,0,{side:T.DoubleSide}))
const leafG=new T.BufferGeometry();leafG.setAttribute('position',new T.Float32BufferAttribute([0,0,0,-.125,.24,.018,-.17,.49,.075,-.096,.79,.056,0,1,-.03,.096,.79,.056,.17,.49,.075,.125,.24,.018,0,.24,.07,0,.5,.11,0,.79,.071],3));leafG.setIndex([0,8,1,0,7,8,1,8,2,8,9,2,8,7,9,9,7,6,9,3,2,9,10,3,9,6,5,9,5,10,10,4,3,10,5,4]);leafG.computeVertexNormals()
const soil=textured(0x3d3025,stoneTex),coffee=mat(0x361b0d,.14),stitch=mat(0xdacba7,.75);
function plant(x,y,z,s,p=scene,tall=false){
 const pot=group(x,y,z,p);pot.scale.setScalar(s)
 shade(0,.008,0,1.66,1.66,pot,.95)
 cyl(0,.29,0,.30,.58,plaster,pot,1.26);torus(0,.575,0,.37,.019,cream,pot);cyl(0,.575,0,.36,.014,soil,pot)
 for(let i=0;i<7;i++){let a=i*2.399,xx=.55*cos(a),zz=.55*sin(a),h=tall?2.05+rnd()*1.42:1+rnd()*.85
 let end=[xx,h,zz];const trunk=bend([[0,.52,0],[xx*.25,h*.55,zz*.2],[xx*.42,h*.68,zz*.58],end],tall?.025:.012,darkOak,pot,8)
 for(let j=0;j<(tall?14:4);j++){let q=j*2.4,rad=tall?.23+rnd()*.39:.19,f=.68+.31*rnd(),tip=[xx*f+rad*cos(q),h*f+.1,zz*f+rad*sin(q)]
 line(trunk.geometry.parameters.path.getPoint(.56+(f-.68)*.92).toArray(),tip,.009,darkOak,pot,.55)
 for(let k=0;k<(tall?6:4);k++){let scale=tall?.19+rnd()*.18:.37+rnd()*.35,leaf=mesh(leafG,plantCols[Math.floor(rnd()*5)],...tip,pot);leaf.rotation.order='YXZ';leaf.rotation.set(.4+rnd()*1.57,k*2.4+j,rnd()*.6);leaf.scale.set(scale*(tall?1.08:1.33),scale,scale)}}}}
plant(-5.89,0,-3.05,1.17,scene,true);plant(-1.26,0,-3.63,.92);plant(3.67,0,-3.01,.72);plant(6.35,0,2.3,1.25,scene,true);plant(-4.21,0,3.24,.98)
const tapetes=[0x24406e,0xb4541f,0x1f6a55,0x767f86].map(c=>textured(c,fabricTex,.85,.006))
const faces=[],gestures=[],armAngles=[-.144,.18,-.12,.09]
function loft(rows,m,p){let positions=[],uv=[],idx=[],n=24
 rows.forEach(([y,w,d,z=0,x=0],k)=>{for(let i=0;i<=n;i++){let a=i*tau/n;positions.push(x+sin(a)*w,y,z+cos(a)*d);uv.push(i/n,k/(rows.length-1));if(k&&i){let a=k*(n+1)+i;idx.push(a-n-2,a-n-1,a,a-n-2,a,a-1)}}})
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return mesh(g,m,0,0,0,p)}
const skin=[0xe1a179,0xa96b4e,0xcc8058,0xf4b998].map(c=>mat(c,.74))
const fabrics=[0xc46c42,0xf0d8bf,0x257b75,0x62819a].map(c=>textured(c,fabricTex))
const haircolors=[0x2e1f1d,0x241a18,0x50312b,0x925334].map(c=>mat(c,.78))
function person(p,n){
const sk=skin[n],shirt=fabrics[n],hair=haircolors[n],long=n===0||n===3
const b=group(0,0,.685,p);b.rotation.y=armAngles[n]
let sx=long?.94:1.05
loft([[.42,.154,.11],[.55,.17,.136],[.65,.164,.12,-.02],[.70,.16,.119,-.033],[.72,.167,.127,-.035],[.74,.161,.12,-.04],[.85,.18,.13,-.068],[.97,.197,.129,-.091],[1.007,.202,.108,-.1],[1.037,.187,.093,-.107],[1.07,.11,.078,-.11],[1.091,.073,.068,-.11],[1.095,0,0,-.11]].map(([y,w,d,z])=>[y,w*sx,d,z]),shirt,b)
line([0,1.04,-.11],[0,1.19,-.145],.065,sk,b,.92)
let head=group(0,1.225,-.149,b);head.rotation.order='YXZ';faces.push(head)
loft([[-.14,.024,.03,-.057],[-.127,.05,.056,-.051],[-.089,.077,.085,-.025],[-.04,.086,.106,-.013],[.012,.092,.105],[.082,.085,.09],[.113,.061,.071],[.139,0,0]],sk,head)
for(let a of [-1,1]){ball(a*.091,-.025,0,.014,.027,.018,sk,head);ball(a*.037,-.022,-.109,.015,.004,.004,hair,head);if(long)torus(a*.099,-.06,-.003,.012,.003,brass,head).rotation.x=0}
ball(0,-.05,-.118,.012,.022,.015,sk,head)
ball(0,.044,.022,.103,.115,.107,hair,head);ball(0,-.002,.067,.094,.087,.069,hair,head)
if(n===0){ball(0,.096,.139,.066,.069,.071,hair,head);for(let w=-4;w<=4;w++){let arc=torus(0,.096+w*.012,.139,Math.sqrt(.065*.065-w*w*.012*.012),.0039,hair,head);arc.rotation.x+=.14};torus(0,.085,.098,.05,.006,bronze,head).rotation.x=1.14}
if(n===3)loft([[-.255,.004,.01,.13],[-.23,.084,.051,.13],[-.14,.128,.081,.1],[.02,.117,.1,.04],[.1,.078,.07,.035]],hair,head)
if(n===1)for(let i=0;i<74;i++){let t=rnd()*tau,d=rnd(),w=.019+rnd()*.021;ball(.087*cos(t)*d,.15-.079*d*d+.013*rnd(),.02+.096*sin(t)*d,w,w,w,hair,head)}
else for(let i=0;i<31;i++){let a=i/31*PI-PI/2;let v=sin(a),r=cos(a),end=n===3?-.223+rnd()*.036:-.046+rnd()*.018
bend([[v*.05,.14,-.023],[.091*v,.088,r*.09+.031],[.102*v,.018,.125*r+.009],[v*(n===3?.119:.079),end,.104*r+(n===3?.069:.009)]],.0042,hair,head,11)}
for(let a of [-1,1]){
 const arm=group(0,0,0,b);gestures.push(arm);let start=[a*.177*sx,.963,-.113],elbow=[a*.252,.77,-.252],wrist=[a*(a<0?.095:.204),.815,-.54]
line(start,elbow,.072,shirt,arm,.78);ball(...start,.07,.075,.076,shirt,arm);ball(...elbow,.057,.058,.057,shirt,arm)
line(elbow,wrist,.052,sk,arm,.58);line(elbow,[a*(a<0?.171:.233),.786,-.398],.059,shirt,arm,.92)
ball(...wrist,.038,.026,.063,sk,arm)
for(let j=0;j<4;j++)line([wrist[0]+.015*j-.021,.822,-.57],[wrist[0]+.016*j-.022,.811,-.621+.01*Math.abs(j-1)],.008,sk,arm,.88)
line([a*.09,.51,0],[a*.144,.479,-.391],.094,charcoal,b,.74);line([a*.143,.476,-.394],[a*.175,.118,-.42],.072,charcoal,b,.65);ball(a*.17,.083,-.472,.061,.049,.127,ink,b)
}
const chair=group(0,0,.674,p);shade(0,.054,0,1.14,1.1,chair,.79)
for(let i=0;i<5;i++){let a=1.257*i;line([0,.185,0],[.276*cos(a),.10,.276*sin(a)],.021,ink,chair);ball(.276*cos(a),.081,.276*sin(a),.033,.037,.03,ink,chair)}
cyl(0,.29,0,.036,.251,alum,chair);box(0,.422,-.022,.49,.099,.446,petrol,.045,chair)
box(0,.69,.179,.456,.51,.09,petrol,.045,chair).rotation.x=.101
for(let i=-2;i<=2;i++)box(i*.076,.703,.231,.009,.39,.01,petrol,.004,chair).rotation.x=.101
for(let a of [-1,1]){line([a*.23,.41,.05],[a*.235,.665,.048],.015,ink,chair);box(a*.24,.692,0,.042,.035,.238,ink,.015,chair)}
}
function station(x,z,a,n){
 let p=group(x,0,z);p.rotation.y=a
 shade(0,.052,0,2.75,1.5,p,.78)
 for(let k of [-1,1]){box(k*.809,.4,0,.082,.671,.73,darkOak,.031,p);shade(k*.809,.054,0,.5,1.63,p)}
 box(0,.717,0,1.65,.06,.69,ink,.02,p)
 box(0,.754,0,1.96,.056,.9,oak,.026,p)
 box(0,.72,.371,1.5,.008,.014,warm,0,p)
 shade(0,.785,-.119,.91,.421,p)
 box(0,.794,-.185,.265,.018,.167,alum,.009,p)
 box(0,.933,-.19,.056,.283,.034,alum,.011,p)
 box(0,1.155,-.17,.861,.486,.039,ink,.018,p)
 panel(0,1.155,-.148,.832,.457,charts[n+1],p)
 for(let i=0;i<30;i++)box(-.35+i*.024,.79,.322,.012,.001,.002,stitch,0,p);const mousepad=box(0,.786,.183,.76,.006,.31,tapetes[n],.003,p)
 box(-.043,.797,.143,.383,.017,.129,charcoal,.006,p)
 for(let i=0;i<13;i++)for(let k=0;k<4;k++)box(-.21+i*.027,.808,.094+k*.03,.023,.008,.021,k===0?alum:ink,0,p)
 ball(.204*cos(armAngles[n])-.557*sin(armAngles[n]),.799,.685-.204*sin(armAngles[n])-.557*cos(armAngles[n]),.035,.017,.053,cream,p)
 let q=n%2===1?-.58:.589
 shade(q,.785,.17,.3,.25,p,.91);shade(q,.7851,.17,.145,.145,p,.94);cyl(q,.84,.17,.046,.114,cream,p,1.14);cyl(q,.897,.17,.049,.002,coffee,p);torus(q+.05,.841,.17,.03,.007,cream,p).rotation.x=0
 shade(-q,.785,.105,.49,.56,p,.81);box(-q,.804,.105,.237,.033,.296,petrol,.01,p).rotation.y=-.17;line([-q,.832,.03],[-q+.038,.831,.195],.006,brass,p)
 if(n===0||n===3)plant(-q,.783,-.226,.214,p)
 else{cyl(-q,.798,-.177,.098,.026,bronze,p);line([-q,.8,-.177],[-q,1.06,-.177],.009,brass,p);cyl(-q,1.084,-.177,.116,.082,bronze,p,.78);cyl(-q,1.041,-.177,.109,.008,bright,p);halo(-q,1.03,-.125,.43,.27,.49,p)}
 person(p,n)
}
const rug=textured(0x385050,repeat(fabricTex.clone(),6,5),.91)
box(-.12,.031,.52,8.85,.038,4.69,rug,.016)
for(let a of [-1,1]){box(-.12,.051,.52+2.204*a,8.66,.001,.011,bronze);box(-.12+4.306*a,.051,.52,.013,.001,4.421,bronze)}
station(-3.27,-.812,.19,0);station(-1.18,-.916,-.08,1);station(1.06,.736,.033,2);station(3.22,.73,-.116,3)
function sofa(x,z){let p=group(x,0,z);p.rotation.y=PI/2;shade(0,.013,0,4,1.72,p)
box(0,.245,0,2.94,.38,1.01,petrol,.157,p)
box(0,.52,-.346,2.91,.655,.322,petrol,.15,p)
for(let k of [-1,1]){box(k*.637,.461,.121,1.251,.197,.67,petrol,.082,p);box(k*1.344,.542,.036,.265,.46,.9,petrol,.128,p);box(k*.923,.707,.009,.468,.454,.19,fabrics[k+1],.087,p).rotation.set(-.321,.16*k,.23*k)}
cyl(.124,.219,1.33,.33,.38,darkOak,p,.714);cyl(.124,.429,1.33,.591,.055,oak,p);plant(.29,.46,1.389,.183,p);shade(.124,.017,1.33,2,1.5,p)
}
sofa(-6.22,.465)
const stone=textured(0xc4ae94,stoneTex)
for(let x of [-1.195,5.117]){box(x,2.56,-3.732,.27,5.12,.48,stone,.047);box(x+.142,2.56,-3.522,.018,4.64,.021,warm)}
// Batch like pieces, preserving independent heads.
scene.updateMatrixWorld(true)
const batches=new Map()
scene.traverse(o=>{if(!o.isMesh||o.material.transparent||o===mirror||o===outside)return
let p=o.parent;while(p){if(faces.includes(p))return;p=p.parent}
let id=o.geometry.uuid+o.material.uuid;if(!batches.has(id))batches.set(id,[]);batches.get(id).push(o)})
for(let list of batches.values()){if(list.length<3)continue
let first=list[0],batch=new T.InstancedMesh(first.geometry,first.material,list.length);batch.castShadow=first.castShadow;batch.receiveShadow=first.receiveShadow
list.forEach((o,i)=>{batch.setMatrixAt(i,o.matrixWorld);o.removeFromParent()});scene.add(batch)}