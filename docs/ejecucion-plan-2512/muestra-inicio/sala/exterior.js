'use strict';
/* Waterfront seen from the west and south glazing. All distances use scene units. */
window.mejorarExterior = function mejorarExterior({ THREE: T, scene, renderer }) {

  const installed = scene.getObjectByName('Oficina · muelle nocturno');
  if (installed) return installed.userData.animate;
  const root = new T.Group();
  root.name = 'Oficina · muelle nocturno';
  scene.add(root);
  const turn = Math.PI * 2;
  let seed = 50831;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function canvasTexture(width, height, draw) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    draw(canvas.getContext('2d',{willReadFrequently:true}), width, height);
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    return texture;
  }
  // ponerHora modifica la ganancia de los materiales básicos. Conservar el
  // albedo de cada pieza por separado evita perder piso, cubierta y casco.
  const painted=[];
  function basic(color,extra={}){
    const material=new T.MeshBasicMaterial({color,...extra});
    if(color!==0xffffff)painted.push([material,material.color.clone()]);
    return material;
  }
  function add(geometry, material, parent = root) {
    const obj = new T.Mesh(geometry, material);
    parent.add(obj);
    return obj;
  }
  const sky = canvasTexture(2048, 1024, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    for (const [y, c] of [[0,'#101b35'], [.23,'#213955'], [.38,'#3d5875'], [.48,'#6b7e90'], [.54,'#8b8794'], [.61,'#3d5369'], [.72,'#20374d'], [1,'#11263b']]) grad.addColorStop(y,c);
    ctx.fillStyle = grad;
    ctx.fillRect(0,0,w,h);
    for (let i=0; i<135; i++) {
      const x=random()*w, y=random()**1.22*h*.47, radius=.25+random()*.75;
      ctx.fillStyle='rgba(224,238,247,'+(.05+random()*.20)*(1-y/h)+')';
      ctx.beginPath(); ctx.arc(x,y,radius,0,turn); ctx.fill();
    }
    for (let i=0; i<95; i++) {
      const x=random()*w, y=220+random()*290, breadth=30+random()*140;
      const g=ctx.createRadialGradient(0,0,0,0,0,1);
      g.addColorStop(0,'rgba(164,177,193,.033)'); g.addColorStop(1,'rgba(164,177,193,0)');
      for(const shift of [-w,0,w]) {
        ctx.save(); ctx.translate(x+shift,y); ctx.scale(breadth,2+random()*4);
        ctx.fillStyle=g; ctx.fillRect(-1,-1,2,2); ctx.restore();
      }
    }
    // Broad layers of coastal haze and warm city glow; low contrast, no hard horizon.
    for(const [cy,rx,ry,alpha,col] of [[410,740,76,.18,'147,156,172'],[463,950,42,.23,'185,162,151'],[505,1150,32,.27,'115,150,167']]){
      for(const cx of [w*.2,w*.75]){
        ctx.save();ctx.translate(cx,cy);ctx.scale(rx,ry);
        const haze=ctx.createRadialGradient(0,0,0,0,0,1);
        haze.addColorStop(0,'rgba('+col+','+alpha+')');haze.addColorStop(1,'rgba('+col+',0)');
        ctx.fillStyle=haze;ctx.fillRect(-1,-1,2,2);ctx.restore();
      }
    }
    // Low distant blocks give a second scale behind the actual 3D skyline.
    for(let x=0; x<w;) {
      const width=2+random()*8, y=546-random()**2*35;
      ctx.fillStyle='#354a60'; ctx.fillRect(x,y,width,h-y);
      x+=width+random()*3;
    }
  });
  const oldSky=scene.children.find(o=>o.geometry?.type==='CylinderGeometry' &&
    o.geometry.parameters?.radiusTop===46 && o.material?.side===T.BackSide);
  if(oldSky) {
    oldSky.material.map=sky;
    oldSky.material.needsUpdate=true;
  } else {
    const skyMesh=add(new T.CylinderGeometry(48,48,54,96,1,true),basic(0xffffff,{map:sky,side:T.BackSide}));
    skyMesh.position.y=1;
  }
  scene.background=new T.Color('#122239');

  // Batch solid details and tree crowns. Exterior materials are independent of office lights.
  const cube=new T.BoxGeometry(1,1,1);
  // Crossed foliage cards keep the crown irregular at oblique viewpoints.
  // Every cluster is drawn once into a shared alpha-tested texture.
  const leaves=canvasTexture(256,256,(ctx,w,h)=>{
    for(let i=0;i<1050;i++){
      const a=random()*turn, r=Math.sqrt(random()), x=w*.5+Math.cos(a)*r*(103+10*Math.sin(5*a)),
        y=h*.5+Math.sin(a)*r*(98+11*Math.sin(7*a+.8));
      const size=2+random()*7, value=130+Math.floor(random()*115);
      ctx.save();ctx.translate(x,y);ctx.rotate(random()*turn);
      ctx.fillStyle='rgb('+value+','+Math.min(255,value+14)+','+Math.max(80,value-15)+')';
      ctx.beginPath();ctx.moveTo(-size,0);ctx.quadraticCurveTo(-size*.12,-size*.68,size,0);
      ctx.quadraticCurveTo(size*.1,size*.48,-size,0);ctx.fill();ctx.restore();
    }
  });
  const crown=new T.BufferGeometry();
  const leafPos=[],leafUV=[],leafIndex=[];
  for(let k=0;k<4;k++){
    const a=k*Math.PI/4,dx=Math.cos(a),dz=Math.sin(a),base=leafPos.length/3;
    leafPos.push(-dx,-1,-dz,dx,-1,dz,dx,1,dz,-dx,1,-dz);
    leafUV.push(0,0,1,0,1,1,0,1);leafIndex.push(base,base+1,base+2,base,base+2,base+3);
  }
  crown.setAttribute('position',new T.Float32BufferAttribute(leafPos,3));crown.setAttribute('uv',new T.Float32BufferAttribute(leafUV,2));crown.setIndex(leafIndex);
  const bars=new T.CylinderGeometry(.55,1,1,7), batches=new Map();
  const dummy=new T.Object3D(), up=new T.Vector3(0,1,0);
  // Tonos diurnos por plano de profundidad, en espacio lineal.
  const mist=new T.Color('#bed1dc'),sun=new T.Color('#f4eada');
  const brick=new T.Color('#b97c5d'),pane=new T.Color('#8aabbc');
  function instance(geometry,position,scale,color,angle=0,quaternion=null) {
    dummy.position.set(...position); dummy.scale.set(...scale);
    dummy.rotation.set(0,angle,0);
    if(quaternion) dummy.quaternion.copy(quaternion);
    dummy.updateMatrix();
    if(!batches.has(geometry)) batches.set(geometry,[]);
    const night=new T.Color(color),day=night.clone();
    const distance=Math.hypot(position[0],position[2]);
    if(distance>40)day.lerp(mist,.58);
    else if(distance>35)day.lerp(mist,.37);
    else if(distance>28){
      if(color==='#cbab78'||color==='#73858a')day.copy(pane);
      else if(color==='#624941'||color==='#574941')day.lerp(brick,.64);
      day.lerp(mist,.15);
    }else if(distance>16)day.lerp(sun,.17);
    else if(color==='#ffe2a6')day.set('#a9afb0');
    else day.multiplyScalar(1.36);
    batches.get(geometry).push([dummy.matrix.clone(),night,day]);
  }
  function beam(a,b,radius,color) {
    const start=new T.Vector3(...a), end=new T.Vector3(...b);
    const direction=end.clone().sub(start), len=direction.length();
    instance(bars,start.lerp(end,.5).toArray(),[radius,len,radius],color,0,
      new T.Quaternion().setFromUnitVectors(up,direction.normalize()));
  }
  const positions=[], uvs=[], indices=[], colors=[];
  function quad(a,b,c,d,uv,shade) {
    const base=positions.length/3;
    positions.push(...a,...b,...c,...d); uvs.push(...uv);
    for(let i=0;i<4;i++) colors.push(shade,shade,shade);
    indices.push(base,base+1,base+2,base,base+2,base+3);
  }
  const atlas=canvasTexture(1024,512,(ctx)=>{
    for(let cell=0;cell<8;cell++) {
      const left=cell*128, floors=15+(cell%4)*4, columns=cell%4===1?4:6+cell%3;
      const base=['#243747','#344654','#304452','#25374b','#3b4b55','#293745','#4b4850','#2c4555'][cell];
      ctx.fillStyle=base; ctx.fillRect(left,0,128,512);
      for(let row=0;row<floors;row++) {
        const y=Math.floor(row*512/floors), rh=Math.floor(512/floors);
        ctx.fillStyle='#1a2a39';ctx.fillRect(left,y,128,2);if(row%6===0){ctx.fillStyle='rgba(126,156,172,.16)';ctx.fillRect(left,y+2,128,1);}
        for(let col=0;col<columns;col++) {
          const x=left+col*128/columns+2, cw=128/columns-3;
          const light=random()+(Math.sin(row*.73+cell*2.5)+Math.cos(col*1.2+row*.24))*.14;
          ctx.fillStyle=light<.095?['#c7ae85','#cda989','#a9bfcb'][Math.floor(random()*3)]:
            light<.29?['#657987','#766e6b','#4d6c85'][Math.floor(random()*3)]:
            ['#203649','#2b4557','#344c5e'][Math.floor(random()*3)];
          const lit=ctx.fillStyle;
          ctx.fillStyle='#172633';ctx.fillRect(x-1,y+2,cw+2,rh-3);
          ctx.fillStyle=lit;ctx.fillRect(x+1,y+4,cw-2,rh-8);
          ctx.fillStyle='rgba(10,22,34,.38)';ctx.fillRect(x+1,y+4,cw-2,2);
          ctx.fillStyle='rgba(154,182,199,.15)';ctx.fillRect(x+1,y+rh-5,cw-2,1);
          if(light<.12 && random()<.68){
            ctx.fillStyle='rgba(34,42,49,.35)';ctx.fillRect(x+1,y+4,cw*.4,rh-8);
          }
          if(random()<.44){ctx.fillStyle='rgba(19,39,51,.53)';ctx.fillRect(x,y+3,cw,3+random()*(rh*.45));}
          if(cell%3===0){ctx.fillStyle='#314456';ctx.fillRect(x+cw*.55,y+3,1,rh-6);}
        }
      }
    }
  });
  // Las mismas fachadas de día: revoque claro, vidrio que refleja el cielo y cortinas a medio correr.
  let sd=77;const azar=()=>(sd=(sd*16807)%2147483647)/2147483647;
  const atlasDia=canvasTexture(1024,512,(ctx)=>{
    for(let cell=0;cell<8;cell++) {
      const left=cell*128, floors=15+(cell%4)*4, columns=cell%4===1?4:6+cell%3;
      ctx.fillStyle=['#a9b3b8','#c3b8a6','#8f9ea8','#b4a08d','#bcc2c1','#9aa6ab','#cbbfa9','#a3aeb4'][cell];ctx.fillRect(left,0,128,512);
      for(let i=0;i<260;i++){ctx.fillStyle=azar()<.5?'rgba(255,255,255,.05)':'rgba(40,46,52,.05)';ctx.fillRect(left+azar()*128,azar()*512,1+azar()*5,4+azar()*26)}
      // El horizonte reflejado es continuo a lo ancho de una fachada.
      const glazing=cell%3===2;
      for(let row=0;row<floors;row++) {
        const y=Math.floor(row*512/floors), rh=Math.floor(512/floors);
        ctx.fillStyle='rgba(38,44,52,.4)';ctx.fillRect(left,y,128,2);ctx.fillStyle='rgba(255,250,238,.3)';ctx.fillRect(left,y+2,128,1);
        for(let col=0;col<columns;col++) {
          const x=left+col*128/columns+2, cw=128/columns-3;
          ctx.fillStyle=glazing?'#7090a3':'#667983';ctx.fillRect(x-1,y+3,cw+2,rh-4);
          const g=ctx.createLinearGradient(0,y+4,0,y+rh-3),n=azar();
          const high=row/floors<.47+.11*Math.sin(col*.7+cell);
          g.addColorStop(0,high?'#c3dfec':n<.21?'#aec9da':'#8aafc3');
          g.addColorStop(1,high?'#83aec6':glazing?'#638295':'#556e80');
          ctx.fillStyle=g;
          if(glazing)ctx.fillRect(x,y+1,cw+1,rh-2);
          else ctx.fillRect(x+1,y+5,cw-2,rh-8);
          ctx.fillStyle='rgba(18,28,38,.45)';ctx.fillRect(x+1,y+5,cw-2,2);
          if(azar()<(glazing?.085:.26)){ctx.fillStyle='rgba(226,218,202,.6)';ctx.fillRect(x+1,y+6,cw-2,2+azar()*rh*.4);}
          ctx.fillStyle='rgba(255,252,244,.4)';ctx.fillRect(x-1,y+rh-2,cw+2,1);
          if(cell%3===0){
            ctx.fillStyle='rgba(255,238,214,.72)';ctx.fillRect(x-2,y,3,rh);
            ctx.fillStyle='rgba(38,55,70,.25)';ctx.fillRect(x+1,y+1,3,rh-1);
          }
        }
      }
    }
  });
  const lightBearings=[];
  const liveWindows=[];
  function building(x,z,width,depth,height,angle,index) {
    const cs=Math.cos(angle), sn=Math.sin(angle), base=-2.15;
    function point(u,y,v){return [x+cs*u+sn*v,y,z-sn*u+cs*v];}
    const corners=[[-width/2,depth/2],[width/2,depth/2],[width/2,-depth/2],[-width/2,-depth/2]];
    for(let s=0;s<4;s++){
      const a=corners[s],b=corners[(s+1)%4],tile=index%8;
      const l=(tile*128+2)/1024, r=((tile+1)*128-2)/1024;
      const floors=15+(tile%4)*4;
      const v=Math.min(.998,Math.round(height/.51)/floors);
      const light=Math.max(0,-Math.sin(angle+s*turn/4)-.42*Math.cos(angle+s*turn/4));
      quad(point(a[0],base,a[1]),point(b[0],base,b[1]),point(b[0],base+height,b[1]),point(a[0],base+height,a[1]),[l,.004,r,.004,r,v,l,v],.74+.31*light+.085*(index%3));
    }
    instance(cube,[x,base+height+.045,z],[width+.07,.09,depth+.07],'#526573',angle);
    if(index%3===0) instance(cube,point(0,base+height+.27,0),[width*.44,.46,depth*.54],'#314453',angle);
    if(index%7===0){
      instance(cube,point(0,base+height+.58,0),[width*.68,1.1,depth*.64],'#3b4d5c',angle);
      instance(cube,point(0,base+height+1.22,0),[width*.37,.26,depth*.39],'#6e7c85',angle);
    }
    if(index%4===1){
      for(let u of [-.34,.28])instance(cube,point(width*u,base+height*.53,depth*.501),[.045,height*.94,.035],'#50677a',angle);
    }
    if(index%5===0) {
      const yy=base+height+.12;
      instance(cube,point(0,yy,depth*.5),[width,.035,.03],'#a7c3c6',angle);
      beam(point(0,yy,0),point(0,yy+.85,0),.032,'#566879');
    }
    if(index%4===2){
      // Losas voladas y una medianera vertical rompen la repetición de la grilla.
      for(let floor=1;floor<height/.54;floor++){
        instance(cube,point(-width*.21,base+floor*.54,depth*.51),[width*.55,.046,.16],'#879399',angle);
      }
      instance(cube,point(width*.065,base+height*.5,depth*.51),[.065,height,.13],'#697b85',angle);
    }
    for(let k=0;k<3;k++){
      const u=(random()-.5)*width*.78;
      liveWindows.push([point(u,base+height*(.24+random()*.62),depth*.5+.017),angle]);
    }
    lightBearings.push([Math.atan2(z,x),.32+random()*.65]);
  }
  // Arcs preserve an open channel and a largely unobstructed view of the bridge.
  let serial=0;
  for(let angle=0;angle<turn;){
    const radius=37+random()*3, width=1.5+random()*2.3, depth=1.2+random()*1.2;
    let height=3+random()**1.8*9;
    if(angle>3.74 && angle<4.04) height*=.6;
    building(Math.cos(angle)*radius,Math.sin(angle)*radius,width,depth,height,-angle-Math.PI/2,serial++);
    angle+=(width+.45+random()*1.5)/radius;
  }
  // Far shoreline behind the main arc. Vary the silhouette, and reserve the
  // opening around the bridge rather than filling it with repetitive towers.
  for(let a=2.45;a<4.92;){
    const r=42.1+random()*1.6,w=.65+random()*1.65,h=2.0+random()**1.9*7.9;
    const x=Math.cos(a)*r,z=Math.sin(a)*r;
    instance(cube,[x,-2.1+h*.5,z],[w,h,.94+random()*.7],
      ['#3b5166','#465e72','#435469','#536575'][Math.floor(random()*4)],-a-Math.PI/2);
    if(random()<.21)instance(cube,[x,-2.1+h+.17,z],[w*.68,.34,.67],'#6b7682',-a-Math.PI/2);
    a+=(w+.54+random()*.6)/r;
  }
  // Low brick warehouses border the opposite quay.
  for(let i=0;i<8;i++) {
    const theta=2.86+i*.236, radius=31;
    const x=Math.cos(theta)*radius,z=Math.sin(theta)*radius;
    const rot=-theta-Math.PI/2;
    instance(cube,[x,-1.58,z],[5.35,1.42,1.95],i%2?'#624941':'#574941',rot);
    instance(cube,[x,-.83,z],[5.52,.15,2.08],'#404957',rot);
    for(let j=-4;j<=4;j++) {
      const u=j*.52;
      instance(cube,[x+Math.cos(rot)*u+Math.sin(rot)*.99,-1.48,z-Math.sin(rot)*u+Math.cos(rot)*.99],
        [.30,.46,.022],j%3===0?'#cbab78':'#73858a',rot);
    }
  }
  const facades=new T.BufferGeometry();
  facades.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  facades.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  facades.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  facades.setIndex(indices);
  const fachada=basic(0xffffff,{map:atlas,vertexColors:true,side:T.DoubleSide});
  fachada.userData={noche:atlas,dia:atlasDia};add(facades,fachada);

  const clock={value:0};
  const reflectionTexture=canvasTexture(1024,8,(ctx,w,h)=>{
    ctx.fillStyle='#0b1520';ctx.fillRect(0,0,w,h);
    for(const [bearing,power] of lightBearings){
      const x=(bearing/turn+.5)*w;
      for(let k=0;k<5;k++){
        const width=.6+random()*1.8, offset=(random()-.5)*8;
        ctx.fillStyle=random()<.58?'rgba(224,189,135,'+(.52*power)+')':'rgba(139,179,206,.40)';
        for(const shift of [-w,0,w])ctx.fillRect(x+offset+shift,0,width,h);
      }
    }
  });
  reflectionTexture.wrapS=T.RepeatWrapping;
  const water=add(new T.CircleGeometry(44,96),new T.ShaderMaterial({
    uniforms:{uDia:{value:0},uTono:{value:new T.Vector3(.2,.33,.42)},uTime:clock,uReflections:{value:reflectionTexture}},
    vertexShader:'varying vec2 worldXZ; void main(){vec4 wp=modelMatrix*vec4(position,1.);worldXZ=wp.xz;gl_Position=projectionMatrix*viewMatrix*wp;}',
    fragmentShader:`varying vec2 worldXZ; uniform sampler2D uReflections; uniform float uTime; uniform float uDia; uniform vec3 uTono;
      float n2(vec2 p) {
        vec2 q=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        float a=fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);
        float b=fract(sin(dot(q+vec2(1.,0.),vec2(127.1,311.7)))*43758.5453);
        float c=fract(sin(dot(q+vec2(0.,1.),vec2(127.1,311.7)))*43758.5453);
        float d=fract(sin(dot(q+vec2(1.,1.),vec2(127.1,311.7)))*43758.5453);
        return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
      }
      void main(){
        vec2 p=worldXZ;
        vec2 ray=normalize(p-cameraPosition.xz+vec2(.0001,.0001));
        vec2 across=vec2(-ray.y,ray.x);
        vec2 q=vec2(dot(p,across),dot(p,ray));
        // Project the water point along the observer's ray towards the city ring.
        // Reflections follow the viewpoint rather than an arbitrary fixed centre.
        float b=dot(p,ray), hit=max(0.,b*b+38.*38.-dot(p,p));
        vec2 shore=p+ray*max(0.,-b+sqrt(hit));
        float a=atan(shore.y,shore.x)/6.2831853+.5;
        float coarse=n2(q*vec2(.65,1.7)+vec2(uTime*.034,-uTime*.11));
        float small=n2(q*vec2(2.6,7.)+vec2(-uTime*.16,uTime*.42));
        float ripple=n2(q*vec2(.36,18.)+vec2(.5*sin(uTime*.07),uTime*.31));
        float drift=(coarse-.5)*.006+(small-.5)*.003;
        vec3 light=texture2D(uReflections,vec2(a+drift,.5)).rgb;
        vec3 halo=texture2D(uReflections,vec2(a+drift+.002,.5)).rgb+
                  texture2D(uReflections,vec2(a+drift-.002,.5)).rgb;
        float glint=pow(max(0.,ripple*.75+small*.25),4.)*(.3+.7*coarse);
        float broken=smoothstep(.25,.72,ripple)*(.14+.86*glint);
        float shoreline=smoothstep(6.,34.,length(p));
        float fresnel=pow(1.-clamp(abs(cameraPosition.y+2.21)/max(length(p-cameraPosition.xz),1.),0.,.96),2.);
        vec3 dark=mix(vec3(.003,.009,.018),vec3(.009,.022,.037),fresnel);
        dark+=vec3(.006,.011,.02)*(small-.3)*.38;
        vec3 reflected=(light*.37+halo*.055)*broken*(.65+.35*shoreline);
        // El cielo y las torres se quiebran en bandas sobre el agua diurna.
        float tower=smoothstep(.38,.77,n2(vec2(a*90.+drift*64.,3.7)));
        vec3 claro=uTono*(.57+.57*fresnel+.43*(ripple-.4)*(.4+coarse));
        claro*=1.-.26*tower*shoreline;
        claro+=vec3(.16,.18,.19)*glint*fresnel;
        gl_FragColor=vec4(mix(dark+reflected,claro,uDia),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  water.rotation.x=-Math.PI/2; water.position.y=-2.21;

  // The pedestrian bridge has a lit, inclined spar and a backstay fan.
  const bridgeOrigin=[-18.2,-1.35,-18.5], bridgeAngle=-.43;
  function bridgePoint(u,y,v=0) {
    return [bridgeOrigin[0]+Math.cos(bridgeAngle)*u+Math.sin(bridgeAngle)*v,
      bridgeOrigin[1]+y,bridgeOrigin[2]-Math.sin(bridgeAngle)*u+Math.cos(bridgeAngle)*v];
  }
  instance(cube,bridgePoint(0,0),[16,.20,.84],'#9cabb0',bridgeAngle);
  for(const side of [-1,1]){
    instance(cube,bridgePoint(0,.10,side*.43),[16,.035,.03],'#e1bd84',bridgeAngle);
    beam(bridgePoint(-7.9,.35,side*.39),bridgePoint(7.9,.35,side*.39),.018,'#98a6ad');
  }
  const tip=bridgePoint(-2.6,6.8);
  beam(bridgePoint(-5.7,.05),tip,.20,'#b4c8cc');
  for(let i=0;i<11;i++) beam(bridgePoint(-2.75-i*.07,6.52-i*.17),bridgePoint(-2.9+i*.97,.16,.30),.014,'#9dafb6');
  beam(bridgePoint(-7.7,.16),tip,.027,'#a4b4b9');
  for(const u of [-6.15,4.8])instance(cube,bridgePoint(u,-.48),[.47,.94,.8],'#4f6571',bridgeAngle);

  // A planted strip wraps the corner. Its surface sits below the sill line.
  const pathCurve=new T.CatmullRomCurve3([
    [-10,-.81,16],[-10.8,-.81,8],[-9.75,-.81,1],[-10.5,-.81,-5.8],
    [-9.1,-.81,-8.9],[-4.8,-.81,-9.9],[2,-.81,-8.7],[12,-.81,-8.9]
  ].map(p=>new T.Vector3(...p)));
  function atPath(u,offset=0){
    const p=pathCurve.getPointAt(u), dir=pathCurve.getTangentAt(u);
    p.x+=dir.z*offset;p.z-=dir.x*offset;return p;
  }
  // Pavimento curvo. Las juntas y la oclusión de cada apoyo se hornean
  // sobre la misma UV longitudinal, sin una malla por baldosa.
  const paving=canvasTexture(2048,128,(ctx,w,h)=>{
    ctx.fillStyle='#777e80';ctx.fillRect(0,0,w,h);
    for(let j=0;j<4;j++)for(let i=-1;i<64;i++){
      const x=i*32+(j%2)*16;
      ctx.fillStyle=['#bcb8ad','#bcbeb7','#c4c1b7','#afb5b6'][Math.floor(azar()*4)];
      ctx.fillRect(x+1,j*32+1,31,31);
    }
    for(let i=0;i<11000;i++){
      ctx.fillStyle=azar()>.5?'#36404518':'#ffffff26';
      ctx.fillRect(azar()*w,azar()*h,1+azar()*2,1);
    }
    const rim=ctx.createLinearGradient(0,0,0,h);
    for(const [t,c] of [[0,'#1825319e'],[.19,'#18253100'],[.82,'#18253100'],[1,'#18253189']])rim.addColorStop(t,c);
    ctx.fillStyle=rim;ctx.fillRect(0,0,w,h);
    for(const u of [.08,.21,.39,.52,.72,.92]){
      ctx.save();ctx.translate(w*u-17,h*.19);ctx.scale(48,97);
      const gradient=ctx.createRadialGradient(0,0,0,0,0,1);
      gradient.addColorStop(0,'#13263399');gradient.addColorStop(1,'#13263300');
      ctx.fillStyle=gradient;ctx.fillRect(-1,-1,2,2);ctx.restore();
    }
  });
  function strip(left,right,y,color,map=null){
    const pos=[],ix=[],uv=[];
    for(let i=0;i<=72;i++){
      for(const offset of [left,right]){
        const p=atPath(i/72,offset);pos.push(p.x,y,p.z);
        uv.push(i/72,offset===left?0:1);
      }
      if(i){const a=i*2;ix.push(a-2,a-1,a,a-1,a+1,a);}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);
    add(g,basic(color,{side:T.DoubleSide,map}));
  }
  strip(-1.8,1.32,-.86,'#29423b');strip(-.54,.62,-.81,'#8898a4',paving);
  strip(.60,.65,-.80,'#929189');strip(-.57,-.54,-.80,'#777c77');
  const gardenColors=['#16372f','#24493d','#304e3f','#41624c','#52705b'];
  for(let i=0;i<40;i++){
    const u=(i+.2)/41, p=atPath(u,i%3?1.02+random()*.18:-1.15);
    const h=.15+random()*.17;
    instance(crown,[p.x,-.83+h*.62,p.z],[.28+random()*.23,h,.30+random()*.22],gardenColors[i%5],random()*turn);
  }
  for(const u of [.08,.21,.39,.52,.72,.92]){
    const p=atPath(u,1.19),height=1.45+random()*.55;
    const origin=[p.x,-.85,p.z];
    beam(origin,[p.x+.08,-.85+height,p.z],.074,'#554f46');
    for(let j=0;j<24;j++){
      const angle=j*2.40, span=.18+random()*.66, y=-.85+height-.14+random()*.69;
      const x=p.x+Math.cos(angle)*span, z=p.z+Math.sin(angle)*span;
      if(j%3===0)beam([p.x,-.85+height*(.46+random()*.26),p.z],[x,y,z],.026,'#514838');
      instance(crown,[x,y,z],[.30+random()*.31,.31+random()*.34,.30+random()*.33],gardenColors[j%5],angle);
    }
  }
  const lanterns=[];
  for(let j=0;j<15;j++){
    const p=atPath((j+.35)/15,-.75), y=-.80+.68;
    instance(cube,[p.x,-.48,p.z],[.09,.65,.09],'#384647');
    instance(cube,[p.x,y,p.z],[.13,.15,.13],'#ffe2a6');
    instance(cube,[p.x,y+.086,p.z],[.16,.032,.16],'#534f48');
    lanterns.push([p.x,y,p.z]);
  }
  const groups=[];
  for(const [geometry,list] of batches){
    const material=geometry===crown?basic(0xffffff,{map:leaves,alphaTest:.48,side:T.DoubleSide}):basic(0xffffff);
    const obj=new T.InstancedMesh(geometry,material,list.length);
    list.forEach(([matrix,color],i)=>{obj.setMatrixAt(i,matrix);obj.setColorAt(i,color);});
    root.add(obj);groups.push([obj,list]);
  }
  // Glows are depth-tested quads; they illuminate only the visible lamp air.
  const bloom=canvasTexture(64,64,(ctx)=>{
    const grad=ctx.createRadialGradient(32,32,0,32,32,32);
    grad.addColorStop(0,'rgba(255,237,196,.88)');grad.addColorStop(.14,'rgba(255,203,134,.52)');
    grad.addColorStop(.45,'rgba(246,175,104,.11)');grad.addColorStop(1,'rgba(228,151,92,0)');
    ctx.fillStyle=grad;ctx.fillRect(0,0,64,64);
  });
  const dots=new T.BufferGeometry();
  dots.setAttribute('position',new T.Float32BufferAttribute(lanterns.flat(),3));
  root.add(new T.Points(dots,new T.PointsMaterial({size:.72,map:bloom,transparent:true,
    depthWrite:false,blending:T.AdditiveBlending})));

  // Selected panes brighten progressively, grouped in one draw call.
  const active=new T.InstancedMesh(new T.PlaneGeometry(.19,.12),basic(0xffffff,{side:T.DoubleSide}),liveWindows.length);
  const amber=new T.Color('#e1c193'),dark=new T.Color('#334c5b'),tint=new T.Color();
  liveWindows.forEach(([p,angle],i)=>{
    dummy.position.set(...p);dummy.rotation.set(0,angle,0);dummy.scale.set(1,1,1);dummy.updateMatrix();
    active.setMatrixAt(i,dummy.matrix);active.setColorAt(i,dark);
  });
  root.add(active);
  const boat=new T.Group();root.add(boat);
  function boatPart(x,y,z,w,h,d,color) {
    const hull=add(cube,basic(color),boat);hull.position.set(x,y,z);hull.scale.set(w,h,d);
  }
  boatPart(0,0,0,1.32,.16,.40,'#667d88');
  boatPart(-.10,.13,0,.64,.16,.34,'#526777');
  boatPart(-.1,.17,.174,.46,.080,.013,'#eac79a');
  boatPart(-.1,.17,-.174,.46,.080,.013,'#eac79a');
  boatPart(-.05,.25,0,.78,.034,.38,'#98a6aa');
  // Compact distant shore traffic. Body and paired lights share instanced
  // geometry, no dynamic lights or extra meshes per vehicle.
  const road=new T.RingGeometry(33.05,33.54,112,1,-5.02,2.52);
  const lane=add(road,basic('#29333c',{side:T.DoubleSide}));lane.rotation.x=-Math.PI/2;lane.position.y=-1.99;
  const count=17, traffic=new T.InstancedMesh(cube,basic(0xffffff),count*3);
  for(let i=0;i<count;i++){
    traffic.setColorAt(i*3,new T.Color(i%4===0?'#777d83':i%4===1?'#3c4c58':'#6c5a5a'));
    traffic.setColorAt(i*3+1,new T.Color('#ffd5a4'));traffic.setColorAt(i*3+2,new T.Color('#a43e34'));
  }
  traffic.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(traffic);
  function moverTrafico(t){
    for(let i=0;i<count;i++){
      const a=2.5+((i*.167+t*(.014+i%4*.002))%2.5),r=33.27+(i%2-.5)*.16;
      const x=Math.cos(a)*r,z=Math.sin(a)*r,angle=-a-Math.PI/2;
      dummy.rotation.set(0,angle,0);
      for(let k=0;k<3;k++){
        const offset=k===1?.13:k===2?-.13:0;
        dummy.position.set(x-Math.sin(a)*offset,-1.89,z+Math.cos(a)*offset);
        dummy.scale.set(k===0?.29:.022,k===0?.095:.03,k===0?.10:.075);
        dummy.updateMatrix();traffic.setMatrixAt(i*3+k,dummy.matrix);
      }
    }
    traffic.instanceMatrix.needsUpdate=true;
  }
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let lastStep=-1,previousMap=null,previousDay=-1,previousTone=-1;
  function updateDay(){
    const day=water.material.uniforms.uDia.value,tone=water.material.uniforms.uTono.value.x;
    const daylight=fachada.map===atlasDia;
    // La hora puede volver al mismo valor. Restaurar los pigmentos aunque
    // sólo haya cambiado la ganancia que pone el reloj de la sala.
    for(const [m,pigment] of painted){
      m.color.copy(pigment).multiplyScalar(.78+.74*day);
      m.color.r*=1+1.6*(tone-.13);
    }
    for(const [obj] of groups)obj.material.color.setRGB(1+(tone-.13)*1.6,1,1-(tone-.13)*1.45);
    active.visible=!daylight;
    if(day===previousDay&&tone===previousTone&&fachada.map===previousMap)return;
    previousDay=day;previousTone=tone;previousMap=fachada.map;
    for(const [obj,list] of groups){
      list.forEach(([,night,sunlit],i)=>obj.setColorAt(i,tint.copy(night).lerp(sunlit,day)));
      obj.instanceColor.needsUpdate=true;
    }
  }
  function animate(seconds) {
    const t=reduced?.matches?0:seconds;
    updateDay();
    clock.value=t%3600;
    moverTrafico(t);
    const phase=t*.042+.48;
    boat.position.set(-19.8+Math.cos(phase)*7,-2.08+Math.sin(t*.61)*.017,-13.7+Math.sin(phase)*2.2);
    boat.rotation.set(Math.sin(t*.46)*.015,Math.atan2(-Math.cos(phase)*2.2,-Math.sin(phase)*7),0);
    const step=Math.floor(t*4);
    if(active.visible&&step!==lastStep) {
      for(let i=0;i<liveWindows.length;i++){
        const level=Math.sin(i*8.7+t*.12)+.6*Math.cos(i*4.1+t*.17);
        active.setColorAt(i,tint.copy(dark).lerp(amber,T.MathUtils.smoothstep(level,.4,1.1)*.9));
      }
      active.instanceColor.needsUpdate=true;lastStep=step;
    }
  }
  root.userData.animate=animate;
  animate(0);
  return animate;
};