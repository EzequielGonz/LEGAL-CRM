'use strict'
// Ejecutar dentro del mismo ámbito que escena.js, una vez armadas las instancias.
window.mejorarInterior = function ({ THREE: T, scene, renderer, camera }) {
  if (scene.userData.animarInterior) return scene.userData.animarInterior
  const pi = Math.PI, turn = 2*pi
  const fine = !matchMedia('(pointer: coarse)').matches
  const maxAniso = Math.min(fine ? 8 : 4, renderer.capabilities.getMaxAnisotropy())
  let state = 73331
  const random = () => (state = Math.imul(state,1664525) + 1013904223 >>> 0) / 4294967296
  const table = Float32Array.from({length: 65536}, () => random() * 2 - 1)
  const smooth = a => a*a*(3-2*a)
  // Ruido periódico. Los bordes envuelven sin costura también en las juntas del piso.
  function field(u,v,n,m) {
    const x=u*n, y=v*m, i=Math.floor(x), j=Math.floor(y)
    const f=smooth(x-i), g=smooth(y-j)
    const ix=i&(n-1), iz=(i+1)&(n-1), iy=(j&(m-1))*256, iw=((j+1)&(m-1))*256
    return (table[ix+iy]*(1-f)+table[iz+iy]*f)*(1-g)+(table[ix+iw]*(1-f)+table[iz+iw]*f)*g
  }
  function surface(w,h,pixel) {
    const t=tex(w,h,c=>{
      const a=c.createImageData(w,h), d=a.data
      for(let y=0,k=0;y<h;y++) for(let x=0;x<w;x++,k+=4) {
        const b=pixel(x/w,y/h,x,y)
        d[k]=d[k+1]=d[k+2]=b
        d[k+3]=255
      }
      c.putImageData(a,0,0)
    },false)
    t.anisotropy=maxAniso
    return repeat(t,1,1)
  }
  function finish(m,color,map,rough,bump,metal=0) {
    m.color.setHex(color)
    Object.assign(m,{map,bumpMap:map,bumpScale:bump,roughness:rough,metalness:metal,needsUpdate:true})
    return m
  }
  const veneer=surface(512,512,(u,v)=>{
    const f=field(u,v,4,4), ripple=field(u,v,8,16)
    const z=v+.027*f+.003*ripple+.0012*field(u,v,32,64)
    const growth=field(u,z,2,32), w=turn*(37*z+.7*growth+.24*field(u,z,4,64))
    const pores=field(u,z,32,256)
    return 192 + 24*f+12*growth+19*field(u,z,4,128) + 9*ripple +
      12*Math.sin(w) - 26*Math.pow(.5+.5*Math.cos(w),10) + 18*pores + (random()-.5)*18
  })
  const marble=surface(512,512,(u,v)=>{
    const broad=field(u,v,4,4), fineVein=field(u,v,16,16)
    const t=u+.24*broad+.046*fineVein+.015*field(u,v,64,64)+.003*field(u,v,256,256)
    const b=Math.abs(Math.sin(turn*(2*t+v)))
    return 172+26*broad+13*fineVein+7*field(u,v,128,128)+
      Math.max(0,1-5*b)*16+Math.max(0,1-25*b)*38+(random()-.5)*19
  })
  const satin=surface(256,256,(u,v)=>210+17*field(u,v,4,256)+9*field(u,v,32,128)+(random()-.5)*16)
  const wool=surface(256,256,(u,v,x,y)=>174+22*Math.cos(x*pi*.5)*Math.sin(y*pi*.5)
    +19*Math.cos((x+y)*pi*.5)+18*field(u,v,8,8)+54*(random()-.5))
  finish(oak,0xc88b5b,veneer,.48,.0036)
  finish(grain,0x8f593e,veneer,.49,.004)
  finish(darkOak,0x693e30,veneer,.52,.0036)
  finish(stone,0xe5c9a3,marble,.32,.0017)
  finish(floorM,0x605957,repeat(marble.clone(),3,3),.46,.001)
  floorM.opacity=.865
  joint.color.setHex(0x252325)
  finish(petrol,0x29534e,wool,.81,.004)
  for (const m of fabrics) {
    m.map=m.bumpMap=wool
    m.bumpScale=.004
  }
  finish(ink,0x1c2326,satin,.29,.0009,.38)
  finish(charcoal,0x25313a,satin,.39,.0006,.34)
  finish(bronze,0xd39a62,satin,.31,.001,.68)
  finish(alum,0xb2afb0,satin,.27,.0008,.68)
  finish(brass,0xf4c98b,satin,.26,.001,.73)
  Object.assign(cream,{roughness:.29,metalness:.045})
  // Reflejos especulares de los ventanales, la garganta y el cielorraso.
  // El mapa de entorno sólo alimenta superficies pulidas. El piso conserva su Reflector.
  const room=tex(512,256,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,0,h)
    for(const [t,col] of [[0,'#594338'],[.28,'#261b1a'],[.46,'#364c60'],[.67,'#131820'],[1,'#493931']])g.addColorStop(t,col)
    c.fillStyle=g;c.fillRect(0,0,w,h)
    for(let i=0;i<10;i++) {
      c.fillStyle=i%3?'#7891bc':'#4d7084'
      c.fillRect(22+i*22,77,20,83)
    }
    c.fillStyle='#ffe1ab'
    c.fillRect(238,80,236,5)
    for(let i=0;i<7;i++)c.fillRect(248+36*i,89,3,55)
    c.fillRect(269,164,122,3)
    for(let i=0;i<5;i++) c.fillRect(15,24+i*10,461,3)
  })
  room.mapping=T.EquirectangularReflectionMapping
  for(const m of [bronze,alum,brass,ink,charcoal,cream,coffee,oak,stone]) {
    m.envMap=room
    m.envMapIntensity=m.metalness>.45?1.45:m===oak?.26:.48
    m.needsUpdate=true
  }
  // Luz azul de la fachada y rebotes cálidos de las luminarias.
  skyLight.color.setHex(0xbedbff);skyLight.groundColor.setHex(0xb48970);skyLight.intensity=1.18
  key.color.setHex(0x91bfff);key.intensity=.78
  key.position.set(-9,4.7,-4.2)
  fill.color.setHex(0xffd8b3);fill.intensity=.84
  const lights=scene.children.filter(o=>o.isPointLight)
  for (const l of lights) {
    if(l.position.z < -3) {l.position.set(1.7,4.51,-3.09); l.intensity=4.6; l.distance=5.7}
    else if (l.position.x<0){l.position.set(-3.56,2.91,-1.26);l.intensity=7.9;l.distance=6.4}
    else {l.position.set(2.3,3.24,1.15);l.intensity=10.8;l.distance=6.6}
  }
  // Las pantallas reciben una luz de relleno fría de muy corto alcance.
  const backlight=lit(1.62,1.47,-3.28,0x77ddec,1.3,2.85)
  warm.color.multiplyScalar(1.55);bright.color.multiplyScalar(1.46)
  const paperLight=tex(256,256,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,0,h)
    for(const [p,tone] of [[0,'#87552f'],[.22,'#eeb979'],[.55,'#fff7e8'],[.83,'#f5ce99'],[1,'#b76932']])g.addColorStop(p,tone)
    c.fillStyle=g;c.fillRect(0,0,w,h)
    for(let j=0;j<512;j++) {
      c.fillStyle='rgba(91,45,10,'+(random()*.1)+')'
      c.fillRect(random()*w,random()*h,1,random()*18)
    }
  })
  const silk=unlit(0xffebc7,{map:paperLight});silk.color.multiplyScalar(1.65)
  scene.traverse(o=>{if(o.geometry===Gball&&o.material===bright)o.material=silk})
  // Reagrupar las piezas nuevas por material, con UV independientes en cada tabla.
  const details=group()
  details.name='Carpintería, iluminación y objetos de trabajo'
  const columns=group(0,0,0,details)
  const slats=new T.RoundedBoxGeometry(.053,4.98,.11,1,.006)
  const frame=new T.Matrix4(), pos=new T.Vector3(), size=new T.Vector3(), quat=new T.Quaternion()
  const walnut=grain.clone()
  walnut.color.setHex(0xad7753)
  for (const o of scene.children) {
    if(!o.isInstancedMesh||o.geometry!==cube||(o.material!==grain&&o.material!==oak))continue
    const keep=[]
    for(let i=0;i<o.count;i++) {
      o.getMatrixAt(i,frame)
      frame.decompose(pos,quat,size)
      if(Math.abs(size.y-4.98)>.001||Math.abs(pos.z+4.2)>.001) {keep.push(frame.clone());continue}
      const slat=mesh(slats,o.material===grain?(random()>.27?grain:walnut):oak,...pos.toArray(),columns)
      slat.userData.grain=[random(),random()]
    }
    keep.forEach((m,i)=>o.setMatrixAt(i,m))
    o.count=keep.length;o.instanceMatrix.needsUpdate=true
    o.boundingSphere=null
  }
  // Tejido y guardas del tapiz, con la trama fina separada del dibujo general.
  const carpet=tex(1024,512,(c,w,h)=>{
    c.fillStyle='#21423f';c.fillRect(0,0,w,h)
    for(let i=0;i<15000;i++){
      c.fillStyle=random()>.54?'#e4cda40c':'#16202718'
      c.fillRect(random()*w,random()*h,random()*28,1)
    }
    for(let s of [-1,1]){
      c.save();c.translate(s<0?w:0,s<0?h:0);c.scale(s,s)
      for(let i=0;i<36;i++){
        c.strokeStyle=i%7?'#a9d5bc1d':'#eac4904a';c.lineWidth=i%7?1:1.5
        c.beginPath();c.moveTo(55+i*12,0)
        c.bezierCurveTo(-130+i*16,230,410+i*4,347,280+i*10,h+20)
        c.stroke()
      }
      c.restore()
    }
    c.strokeStyle='#102a2a';c.lineWidth=17;c.strokeRect(7,7,w-14,h-14)
    c.strokeStyle='#c8a279';c.lineWidth=.9;c.strokeRect(21,21,w-42,h-42)
    c.setLineDash([2,3]);c.strokeRect(6,6,w-12,h-12)
  })
  rug.map=carpet;rug.color.setHex(0xffffff);rug.bumpMap=repeat(wool.clone(),10,6);rug.bumpScale=.005
  // Superficies continuas para telas y anatomía. Las secciones comparten normales.
  function surfaceGrid(cols,rows,at,closed=false){
    const p=[],uvs=[],index=[]
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const u=i/cols,v=j/rows
      p.push(...at(u,v));uvs.push(u,v)
      if(i&&j){const k=j*(cols+1)+i;index.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1)}
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(p,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2))
    g.setIndex(index);g.computeVertexNormals()
    if(closed){
      const n=g.attributes.normal
      for(let j=0;j<=rows;j++){
        const a=j*(cols+1),b=a+cols
        const d=new T.Vector3().fromBufferAttribute(n,a).add(new T.Vector3().fromBufferAttribute(n,b)).normalize()
        n.setXYZ(a,d.x,d.y,d.z);n.setXYZ(b,d.x,d.y,d.z)
      }
    }
    return g
  }
  function sweep(rows,m,parent,fold=0,res=18) {
    const g=surfaceGrid(res,rows.length-1,(u,v)=>{
      const j=Math.round(v*(rows.length-1))
      const [x,y,z,rx,ry]=rows[j],a=rows[Math.max(0,j-1)],b=rows[Math.min(rows.length-1,j+1)]
      const angle=u*turn,dy=b[1]-a[1],dz=b[2]-a[2],len=Math.hypot(dy,dz)||1
      const ripple=1+fold*(.044*Math.sin(7*angle-3*v)+.027*Math.sin(4*angle+19*v))
      const w=rx*ripple*Math.sin(angle),h=ry*ripple*Math.cos(angle)
      return [x+w,y-dz*h/len,z+dy*h/len]
    },true)
    return mesh(g,m,0,0,0,parent)
  }
  // Los dedos y hombros iniciales estaban fusionados; se regeneran en los
  // nodos animados de cada brazo y se agrupan por tejido, piel y accesorio.
  for(const batch of scene.children){
    if(batch.isInstancedMesh&&((batch.geometry===Gball&&fabrics.includes(batch.material))||
      (batch.geometry.isBufferGeometry&&skin.includes(batch.material))))batch.visible=false
  }
  const strandMap=surface(512,256,(u,v)=>{
    const x=u+.003*field(u,v,8,4)+.002*field(u,v,32,8)
    return 174+34*field(x,v,16,2)+38*field(x,v,128,4)+26*field(x,v,256,4)+20*(random()-.5)
  })
  const jewel=mat(0xb58952,.23,.8,{envMap:room,envMapIntensity:1.8})
  const darkTrim=mat(0x242328,.34,.27,{envMap:room,envMapIntensity:.85})
  const wine=mat(0x52272a,.56),thread=mat(0xe9d2a2,.58)
  const smoothPoint=(x,y,z,s,m,p)=>{const o=mesh(cached('beadV3',()=>new T.SphereGeometry(1,12,8)),m,x,y,z,p);o.scale.set(...s);return o}
  const paperBlue=mat(0x9baabc,.51)
  const hairTones=[0x38241e,0x281b19,0x624431,0x734332]
  const skinTones=[0xd49877,0x995b43,0xb97752,0xe6a888]
  const outfit=[0x3f5f96,0xcf6a34,0x2c8267,0x98a1a8]
  const jacket=[0x22365c,0x7c3a1a,0x175040,0x4d565d]
  const personal=[]
  for(const [n,head] of faces.entries()){
    const body=head.parent,hair=haircolors[n],shirt=fabrics[n],sk=skin[n]
    const coat=finish(mat(0),jacket[n],wool,.8,.0018)
    const trim=n%2?paperBlue:thread
    finish(hair,hairTones[n],strandMap,.46,.0008)
    hair.envMap=room;hair.envMapIntensity=.41
    sk.color.setHex(skinTones[n]);sk.roughness=.57
    shirt.color.setHex(outfit[n]);shirt.bumpScale=.0018
    // Integrar cabeza y cuello con un borde de camisa y costuras en el hombro.
    const wear=group(0,0,0,body)
    const torso=body.children.find(o=>o.isMesh&&o.material===shirt)
    if(torso) {
      const a=torso.geometry.attributes.position
      for(let i=0;i<a.count;i++){
        const x=a.getX(i),y=a.getY(i),z=a.getZ(i)
        const weight=smooth(Math.min(1,Math.max(0,1-Math.abs(.812-y)/.23)))
        a.setZ(i,z+weight*(.005*Math.cos(62*y+15*x)+.002*Math.sin(60*x+46*y)))
      }
      torso.geometry.computeVertexNormals()
    }
    loft([[1.043,.104,.091,-.108],[1.067,.098,.087,-.109],[1.092,.084,.078,-.114],[1.098,.073,.072,-.114],[1.095,.061,.064,-.114]],coat,wear)
    const chain=torus(0,1.092,-.115,.080,.0017,n===0||n===3?jewel:trim,wear);chain.scale.x=1.05
    for(const s of [-1,1]){
      bend([[s*.07,1.061,-.037],[s*.125,1.037,-.028],[s*.176,1.008,-.035],[s*.192,.981,-.052]],.0017,coat,wear,9)
    }
    if(n===1||n===3){
      bend([[-.16,.994,-.023],[0,.965,.035],[.16,.994,-.023]],.0016,coat,wear,14)
      bend([[0,.966,.035],[0,.921,.051],[.002,.87,.07]],.0013,coat,wear,9)
    }
    combine(wear)
    // Piel y peinado siguen la cabeza original y conservan sus gestos.
    head.clear()
    const face=group(0,0,0,head)
    const profile=[
      [-.139,.009,.010,-.061],[-.131,.041,.049,-.056],[-.115,.057,.069,-.041],
      [-.092,.069,.082,-.028],[-.068,.081,.091,-.018],[-.044,.088,.100,-.011],
      [-.023,.09,.101,-.005],[0,.091,.105,-.005],[.034,.092,.108,-.002],
      [.072,.09,.099,.003],[.105,.072,.083,.007],[.125,.047,.057,.009],[.136,.003,.004,.011]
    ]
    loft(profile,sk,face)
    const lip=mat(n%2?0x884435:0xa14f40,.59)
    for(const s of [-1,1]){
      smoothPoint(s*.09,-.032,.003,[.013,.027,.018],sk,face).rotation.z=-s*.16
      smoothPoint(s*.097,-.03,.002,[.0058,.017,.012],lip,face)
      bend([[s*.019,-.009,-.105],[s*.04,-.003,-.101],[s*.059,-.009,-.089]],.0031,hair,face,8)
      bend([[s*.022,-.024,-.104],[s*.04,-.026,-.099],[s*.056,-.024,-.087]],.0018,darkTrim,face,7)
      if(n===0||n===3) {
        smoothPoint(s*.098,-.052,.002,[.005,.005,.005],jewel,face)
        torus(s*.099,-.064,.003,.0115,.0018,jewel,face).rotation.set(0,s*.9,0)
      }
    }
    loft([[-.071,.004,.004,-.112],[-.064,.013,.011,-.114],[-.055,.012,.014,-.116],[-.042,.009,.012,-.11],[-.012,.005,.006,-.101]],sk,face)
    bend([[-.019,-.085,-.106],[-.008,-.086,-.112],[0,-.085,-.113],[.009,-.086,-.111],[.019,-.085,-.106]],.0025,lip,face,8)
    const bob=n===3,bun=n===0
    // Cofia esculpida con sienes, raya descentrada y línea de nacimiento irregular.
    const scalp=surfaceGrid(fine?88:60,22,(u,v)=>{
      const theta=turn*u,fringe=Math.max(0,-Math.cos(theta)), rear=Math.max(0,Math.cos(theta))
      const end=1.95+.8*rear-.82*fringe+.085*Math.cos(theta*3)+.025*Math.sin(theta*17)
      const phi=end*(1-v)+.003*v,t=theta+.23*v+.047*Math.sin(4*phi+theta)
      const lock=(n===1?.004:.0018)*Math.sin(24*theta+Math.sin(2*phi)*2)+.0018*Math.cos(11*t-2*phi)
      const r=Math.sin(phi),wave=1+.038*Math.cos(5*phi+theta*4)
      return [(bob?.109:.103)*r*Math.sin(t)*wave+lock*r*Math.sin(t)-.015*v*v,
        .027+(.134+lock)*Math.cos(phi)+.006*Math.sin(3*t)*r,
        .013+(.125+lock)*r*Math.cos(t)+.019*rear*r]
    },true)
    mesh(scalp,hair,0,0,0,face)
    if(bob){
      // El cabello cae hacia la espalda y se curva suavemente sobre los hombros.
      const locks=surfaceGrid(fine?92:62,30,(u,v)=>{
        const t=(u-.5)*3.51, d=1-v, a=t+.12*Math.sin(t*3+d*4)*d
        const wave=.0038*Math.sin(t*23-3*d)+.0027*Math.cos(t*12+4*d)
        const width=.075+.048*Math.sin(Math.min(1,d*2.7)*pi*.5)+.009*Math.sin(d*8+t)+wave
        return [width*Math.sin(a)-.009*Math.cos(9*d)+.007*Math.sin(22*d+t)*d,
          .111-.329*d+d*d*(.013*Math.cos(13*t)+.019*Math.sin(4*t)-.022*Math.cos(t)),
          .026+.105*d*d+(.052+.069*Math.sin(pi*d)+wave)*Math.cos(a)+.007*Math.sin(10*d+2*t)]
      })
      hair.side=T.DoubleSide
      mesh(locks,hair,0,0,0,face)
    }
    if(bun){
      const chignon=surfaceGrid(60,22,(u,v)=>{
        const a=turn*u,h=v*pi,r=Math.sin(h)*(.069+.004*Math.sin(12*a+3*h))
        return [r*Math.sin(a),-.061*Math.cos(h)+.115,.124+r*Math.cos(a)]
      },true)
      mesh(chignon,hair,0,0,0,face)
      const tie=torus(0,.092,.108,.049,.005,jewel,face);tie.rotation.x=.62
    }
    if(n===1||n===3){
      // Gafas de lectura finas y patillas apoyadas en las orejas.
      for(const s of [-1,1]){
        const frame=torus(s*.04,-.026,-.113,.031,.0023,n===1?darkTrim:jewel,face)
        frame.rotation.set(0,-s*.18,0);frame.scale.set(1.11,1,.8)
        bend([[s*.075,-.018,-.108],[s*.092,-.014,-.07],[s*.098,-.006,.004],[s*.096,-.022,.027]],.0025,darkTrim,face,8)
      }
      bend([[-.009,-.021,-.115],[0,-.018,-.12],[.009,-.021,-.115]],.0019,jewel,face,5)
    }
    if(n===0){
      // Diadema de Atención, con micrófono y almohadillas.
      bend([[-.109,-.021,.005],[-.112,.051,.006],[-.087,.126,.01],[0,.171,.02],[.087,.126,.01],[.112,.051,.006],[.109,-.021,.005]],.009,darkTrim,face,32)
      for(const s of [-1,1]){
        smoothPoint(s*.105,-.026,0,[.019,.042,.04],darkTrim,face)
        cyl(s*.119,-.026,0,.033,.011,bronze,face).rotation.z=pi/2
        cyl(s*.126,-.026,0,.029,.008,darkTrim,face).rotation.z=pi/2
        torus(s*.13,-.026,0,.022,.0014,bronze,face).rotation.z=pi/2
      }
      bend([[.125,-.043,-.008],[.12,-.074,-.08],[.087,-.088,-.117],[.05,-.089,-.128]],.0027,darkTrim,face,12)
      smoothPoint(.048,-.089,-.128,[.012,.006,.006],darkTrim,face)
    }
    combine(face)
    for(const s of [-1,1]){
      const handIndex=2*n+(s===1?1:0),arm=gestures[handIndex]
      arm.clear()
      const w=s===1?.204:-.095, elbow=.25*s,shoulder=s*(bun||bob?.161:.179)
      const fx=f=>elbow+(w-elbow)*f
      sweep([
        [shoulder*.88,1.018,-.08,.01,.012],[shoulder*.98,1.002,-.095,.048,.052],
        [shoulder,.973,-.108,.069,.075],[shoulder*1.11,.921,-.137,.064,.069],
        [s*.222,.88,-.167,.058,.061],[s*.24,.84,-.198,.057,.054],
        [elbow,.816,-.229,.055,.053],[elbow,.813,-.263,.053,.051],
        [fx(.12),.818,-.297,.051,.05],[fx(.23),.821,-.328,.05,.048],
        [fx(.29),.823,-.346,.053,.051],[fx(.32),.824,-.356,.049,.046],
        [fx(.39),.825,-.372,.052,.049],[fx(.43),.826,-.385,.044,.04],
        [fx(.54),.829,-.415,.042,.038],[fx(.66),.828,-.449,.041,.035],
        [fx(.71),.828,-.464,.039,.032]
      ],shirt,arm,1)
      sweep([[fx(.68),.828,-.456,.041,.035],[fx(.7),.828,-.46,.043,.036],
        [fx(.78),.827,-.48,.041,.034],[fx(.8),.827,-.485,.036,.029],
        [fx(.81),.827,-.487,.023,.016]],coat,arm,.36)
      sweep([[fx(.76),.826,-.474,.032,.026],[fx(.83),.826,-.49,.03,.024],
        [fx(.94),.825,-.517,.029,.021],[w,.826,-.536,.034,.019],
        [w,.83,-.554,.038,.018],[w,.833,-.573,.036,.017],[w,.829,-.589,.027,.012],
        [w,.827,-.592,.003,.003]],sk,arm)
      const keys=[]
      for(let k=0;k<4;k++){
        const x=w+s*(k-1.5)*.016, z=-.632+[.006,0,.008,.016][k]+(s>0?.004:0)
        const finger=group(x,.832,-.572,arm)
        const length=z+.572
        sweep([[0,0,0,.009,.01],[0,.001,length*.25,.0087,.0085],
          [s*.001,-.002,length*.60,.008,.008],[s*.002,-.008,length*.85,.0074,.007],
          [s*.002,-.014,length,.005,.005],[s*.002,-.016,length-.002,.001,.001]],sk,finger,0,8)
        if(s===-1&&k<3)keys.push(finger)
      }
      sweep([[w-s*.021,.824,-.537,.011,.012],[w-s*.034,.819,-.55,.012,.011],
        [w-s*.041,.814,-.566,.009,.009],[w-s*.042,.813,-.577,.007,.008],[w-s*.041,.813,-.581,.003,.003]],sk,arm,0,10)
      if(s===-1||n===3){
        sweep([[fx(.82),.826,-.489,.032,.026],[fx(.88),.826,-.505,.032,.026]],s===1?jewel:darkTrim,arm)
        if(s===-1) {
          cyl(fx(.85),.852,-.497,.016,.006,jewel,arm)
          cyl(fx(.85),.856,-.497,.013,.002,darkTrim,arm)
          line([fx(.85)-.004,.858,-.493],[fx(.85)+.001,.858,-.505],.0008,thread,arm)
        }
      }
      for(const finger of keys)arm.remove(finger)
      combine(arm)
      for(const finger of keys)arm.add(finger)
      personal.push({n,s,arm,head,body,keys})
    }
  }
  // Nervaduras en la vegetación existente, también en las macetas de escritorio.
  const foliage=tex(96,256,(c,w,h)=>{
    const l=c.createLinearGradient(0,0,w,0)
    for(const [p,v] of [[0,'#989b7a'],[.38,'#ced3a4'],[.49,'#f1f7de'],[.51,'#b6b99e'],[1,'#7a9062']])l.addColorStop(p,v)
    c.fillStyle=l;c.fillRect(0,0,w,h)
    c.strokeStyle='#fffed973';c.lineWidth=1.4
    for(const sign of [-1,1])for(let i=0;i<13;i++){
      c.beginPath();c.moveTo(48,i*19+24);c.quadraticCurveTo(48+32*sign,i*19+17,48+49*sign,i*19-11);c.stroke()
    }
    c.fillStyle='#ffedb3b3';c.fillRect(47,0,2,h)
  })
  // Hojas arqueadas con la nervadura en relieve. Comparten la geometría por grupo.
  const blade=surfaceGrid(4,fine?9:6,(u,v)=>{
    const x=u*2-1,r=Math.pow(Math.max(0,Math.sin(pi*v)),.79)
    return [.16*x*r*(1+.13*Math.sin(11*v))+.049*v*v,
      v-.075*v**5,.11*r-.065*r*Math.abs(x)+.04*r*x*Math.sin(4*v)-.112*v**4]
  })
  const colors=[0x456448,0x5b804d,0x8fa955,0x709153,0x345743]
  for(const [i,m] of plantCols.entries()){
    m.map=foliage;m.color.setHex(colors[i]);m.roughness=.39;m.needsUpdate=true
    m.envMap=room;m.envMapIntensity=.39
  }

  for(const o of scene.children) {
    if(o.isInstancedMesh&&o.geometry===leafG) {
      o.geometry=blade;o.boundingSphere=null
      for(let i=0;i<o.count;i++){
        o.getMatrixAt(i,frame)
        const light=.54+.42*Math.min(1,Math.max(0,(frame.elements[13]-.32)/2))+.12*random()
        o.setColorAt(i,new T.Color(light,light,light))
      }
    }
  }
  const stoneware=finish(mat(0),0xd9c7ac,surface(256,128,(u,v)=>180+44*Math.sin(54*u*turn)+10*field(u,v,16,8)),.44,.0039)
  for(const o of scene.children)if(o.material===plaster&&o.geometry?.type==='CylinderGeometry')o.material=stoneware
  for(const [x,z,s] of [[-5.89,-3.05,1.17],[-1.26,-3.63,.92],[3.67,-3.01,.72],[5.53,2.66,1.25],[-4.21,3.24,.98]]){
    const planter=group(x,0,z,details);planter.scale.setScalar(s)
    cyl(0,.024,0,.31,.045,bronze,planter,1.016)
    torus(0,.549,0,.374,.007,brass,planter)
  }
  // Luz indirecta y sombras de contacto. Perfiles continuos en lugar de filas de luces.
  function spill(color,amount,mode=0) {
    const map=tex(128,128,(c,w,h)=>{
      const g=c.createLinearGradient(0,0,0,h)
      for(const [t,b] of [[0,1],[.07,.66],[.28,.29],[.59,.088],[1,0]])g.addColorStop(t,'rgba(255,255,255,'+b+')')
      c.fillStyle=g;c.fillRect(0,0,w,h)
      const edge=c.createLinearGradient(0,0,w,0)
      for(const [t,v] of [[0,'#fff0'],[.05,'#fff'],[.95,'#fff'],[1,'#fff0']])edge.addColorStop(t,v)
      c.globalCompositeOperation='destination-in';c.fillStyle=edge;c.fillRect(0,0,w,h)
    })
    return unlit(color,{map,transparent:true,opacity:amount,blending:mode?T.NormalBlending:T.AdditiveBlending,depthWrite:false})
  }
  const amber=spill(0xffa348,.39), baseLight=spill(0xffb56d,.32), ao=spill(0x110e13,.71,1)
  panel(1.52,3.84,-4.136,5.1,1.8,amber,details)
  panel(1.52,.834,-4.137,4.4,.34,baseLight,details)
  panel(3,.006,-3.105,8.32,.98,baseLight,details).rotation.x=-pi/2
  panel(3,.43,-3.612,7.92,.39,ao,details)
  box(3,.611,-3.607,7.98,.012,.011,brass,0,details)
  for(let k=0;k<10;k++)box(-.555+k*.73,.505,-3.603,.191,.014,.024,bronze,.005,details)
  for(const [x,z,angle,n] of [[5.47,-4.09,0,2.82],[6.84,-1.07,-pi/2,4.35]]) {
    const p=group(x,0,z,details);p.rotation.y=angle
    for(let k=0;k<4;k++) {
      const y=.71+k*.9
      panel(0,y+.444,.081,n-.044,.832,amber,p)
      panel(0,y+.035,.256,n-.045,.36,ao,p).rotation.x=-pi/2
      box(0,y-.003,.447,n,.009,.006,bronze,0,p)
    }
  }
  for(const x of [-1.195,5.117])for(const y of [.067,4.857])box(x,y,-3.732,.277,.075,.49,bronze,.039,details)
  // Juntas y pie de lámpara, canal de luz bajo el asiento.
  for(const [x,y,z,r] of [[-4.65,3.61,-1.6,.52],[-3.63,3.16,-1.87,.37],[-4.77,2.84,-.65,.29]]) {
    cyl(x,4.965,z,.076,.064,bronze,details)
    cyl(x,y-r*.809,z,.069,.022,bronze,details)
    for(const d of [-1,1])torus(x,y+d*r*.782,z,.26*r,.007,bronze,details)
  }
  const lounge=group(-6.22,0,.465,details)
  lounge.rotation.y=pi/2
  box(0,.069,0,2.69,.067,.88,bronze,.024,lounge)
  torus(.124,.424,1.33,.59,.006,brass,lounge)
  torus(.124,.097,1.33,.317,.007,bronze,lounge)
  const leather=finish(mat(0),0x734835,wool,.58,.0016)
  const paper=finish(mat(0),0xefdbbe,satin,.78,.001)
  const glaze=mat(0xa25432,.21,.13,{envMap:room,envMapIntensity:.72})
  const crema=unlit(0xe7ac68,{map:tex(192,192,(c,w,h)=>{
    const g=c.createRadialGradient(96,96,11,96,96,96)
    for(const [t,v] of [[0,'#744939'],[.78,'#482218'],[.96,'#e9a14c'],[1,'#875326']])g.addColorStop(t,v)
    c.fillStyle=g;c.fillRect(0,0,w,h)
    c.lineCap='round'
    for(let j=0;j<7;j++)for(const d of [-1,1]){
      c.strokeStyle='#fff3dc';c.lineWidth=4+j*.86
      const y=55+j*12
      c.beginPath();c.moveTo(94,y+7);c.bezierCurveTo(94+d*48,y-8,94+d*(55-j*5),y-38,94+d*9,y-24);c.stroke()
    }
    c.beginPath();c.moveTo(94,68);c.lineTo(94,153);c.stroke()
  })})
  const decal=unlit(0xffffff,{map:tex(1024,344,(c,w,h)=>{
    c.fillStyle='#e6ddd6';c.textAlign='center';c.textBaseline='middle';c.font='500 27px Arial'
    const rows=['1234567890-+=','QWERTYUIOP[]|','ASDFGHJKL;:.~','⇧ZXCVBNM,./←→']
    for(let j=0;j<4;j++)for(let i=0;i<13;i++)c.fillText(rows[j][i],(i+.5)*w/13,(j+.5)*h/4)
  }),transparent:true,opacity:.67,depthWrite:false})
  const haze=unlit(0x6dcabb,{map:gradient([[0,'#fff'],[.5,'#fff5'],[1,'#fff0']]),transparent:true,opacity:.067,depthWrite:false,blending:T.AdditiveBlending})
  // Sombreado local justo debajo de teclado, apoyos, tazas y costuras.
  const contact=unlit(0x09090d,{transparent:true,depthWrite:false,opacity:.69,map:tex(384,192,(c,w,h)=>{
    c.fillStyle='#fff'
    for(const blur of [10,3]){
      c.filter='blur('+blur+'px)'
      c.fillRect(25,30,w-50,h-60)
    }
  })})
  const vapor=[]
  const steamGeo=new T.PlaneGeometry(1,1,1,18)
  const steam=unlit(0xfff5e0,{map:tex(64,128,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,w,0)
    for(const [v,a] of [[0,0],[.23,.22],[.52,.85],[.76,.33],[1,0]])g.addColorStop(v,'rgba(255,255,255,'+a+')')
    c.fillStyle=g;c.fillRect(0,0,w,h)
    const e=c.createLinearGradient(0,0,0,h)
    for(const [v,a] of [[0,0],[.55,.45],[.85,.82],[1,0]])e.addColorStop(v,'rgba(255,255,255,'+a+')')
    c.globalCompositeOperation='destination-in';c.fillStyle=e;c.fillRect(0,0,w,h)
  }),transparent:true,opacity:.17,depthWrite:false,side:T.DoubleSide})
  const cueros=[0x2b426b,0x8e4522,0x24604f,0x5d666d].map(c=>finish(mat(0),c,wool,.54,.0013))
  const walnutShell=finish(mat(0),0x6f4431,veneer,.36,.0016)
  const workstationGlow=unlit(0xffad65,{map:gradient([[0,'#ffffffe0'],[.4,'#ffffff68'],[1,'#ffffff00']]),transparent:true,opacity:.18,blending:T.AdditiveBlending,depthWrite:false})
  const occlusion=unlit(0x150b0a,{map:gradient([[0,'#ffffffff'],[.6,'#ffffff88'],[1,'#ffffff00']]),transparent:true,opacity:.63,depthWrite:false})
  // Luminarias rasantes: reforzar el reflejo difuso de la pared sin sumar luces por píxel.
  for(let k=0;k<5;k++){
    const x=-.6+k*1.1
    cyl(x,4.934,-3.515,.084,.082,bronze,details)
    cyl(x,4.889,-3.515,.072,.017,bright,details)
    panel(x,4.116,-4.125,1.66,2.07,workstationGlow,details)
  }
  const curtain=spill(0xffbd71,.24)
  panel(-4,.018,-3.699,6,.73,curtain,details).rotation.x=-pi/2
  const cove=group(-6.83,0,1.25,details);cove.rotation.y=pi/2
  panel(0,.018,.37,10.99,.74,curtain,cove).rotation.x=-pi/2
  box(0,.175,.012,10.98,.011,.024,warm,0,cove)
  // Franja de sombra bajo cada zócalo. La alfombra conserva su relieve.
  panel(3,.0065,-3.51,8.1,.29,ao,details).rotation.x=-pi/2
  const lampShade=mat(0xc19268,.28,.73,{envMap:room,envMapIntensity:1.7})
  const fanGlow=unlit(0xfac999)
  const stations=[[-3.27,-.812,.19],[-1.18,-.916,-.08],[1.06,.736,.033],[3.22,.73,-.116]]
  stations.forEach(([x,z,a],n)=>{
    const p=group(x,0,z,details)
    p.rotation.y=a
    const q=n%2===1?-.58:.589
    const flat=(cx,y,cz,w,d,m)=>{const s=panel(cx,y,cz,w,d,m,p);s.rotation.x=-pi/2;return s}
    flat(0,.7825,.18,.868,.429,contact)
    flat(0,.783,-.185,.326,.219,contact)
    flat(-.043,.7896,.143,.446,.177,contact)
    flat(-.048,.8128,.139,.351,.12,decal)
    flat(0,.7835,-.087,.96,.52,haze)
    // Respaldo acolchado con carcasa de nogal curvada y nervio de soporte.
    flat(0,.052,.682,1.13,.95,occlusion)
    const chair=group(0,0,.674,p)
    function profileSeat(x,v) {
      const edge=Math.abs(x)**4
      return [x*(.231+.016*Math.sin(pi*v)),.454+.516*v-.039*edge*(2*v-1),.212+.058*v+.029*Math.sin(pi*v)-.045*x*x]
    }
    const chairBack=surfaceGrid(22,14,(u,v)=>profileSeat(2*u-1,v))
    mesh(chairBack,walnutShell,0,0,0,chair)
    const cushion=surfaceGrid(22,14,(u,v)=>{
      const [px,py,pz]=profileSeat(2*u-1,v)
      return [px*.954,py-.002,pz+.013+.006*Math.cos(u*turn*6)*Math.sin(pi*v)]
    })
    mesh(cushion,cueros[n],0,0,0,chair)
    for(const s of [-1,1]){
      bend([0,.1,.32,.65,.93,1].map(t=>profileSeat(s,t)),.009,walnutShell,chair,13)
      bend([[s*.027,.385,0],[s*.073,.356,.217],[s*.109,.49,.257],[s*.173,.606,.263]],.014,alum,chair,15)
      bend([[s*.021,.387,0],[s*.059,.357,.226],[s*.105,.485,.265],[s*.174,.607,.27]],.005,brass,chair,13)
    }
    for(const v of [0,1])bend([-1,-.83,-.4,0,.4,.83,1].map(t=>profileSeat(t,v)),.008,walnutShell,chair,18)
    box(0,.575,.282,.102,.019,.005,bronze,.002,chair)
    cyl(0,.22,0,.045,.068,ink,chair)
    for(let i=0;i<5;i++){
      const a=i*turn/5
      flat(.276*Math.cos(a),.053,.674+.276*Math.sin(a),.145,.105,occlusion)
    }
    flat(q,.783,.168,.25,.236,occlusion)
    flat(-q,.783,-.2,.34,.317,occlusion)
    flat(0,.7898,.146,.592,.218,occlusion)
    flat(0,.7831,-.152,.68,.351,occlusion)
    for(const s of [-1,1]){
      flat(s*.807,.055,0,.304,1.031,occlusion)
      box(s*.808,.372,.369,.019,.5,.013,walnutShell,.004,p)
    }
    flat(n%2===1?-.542:.514,.7831,.04,.785,.746,workstationGlow)
    // Cada puesto tiene una luz de lectura integrada al borde superior del monitor.
    box(0,1.408,-.159,.351,.017,.022,lampShade,.007,p)
    box(0,1.402,-.146,.322,.004,.005,fanGlow,0,p)
    flat(0,.7836,-.05,1.22,.589,workstationGlow)
    // Carga inalámbrica y bandeja de útiles.
    const tray=group(q,.783,-.207,p)
    tray.rotation.y=.16*(q<0?-1:1)
    box(0,.009,0,.193,.015,.274,leather,.007,tray)
    box(0,.016,0,.182,.006,.265,walnutShell,.003,tray)
    box(0,.024,0,.086,.011,.172,alum,.005,tray)
    box(0,.03,0,.083,.003,.168,ink,.001,tray)
    box(0,.032,0,.078,.001,.162,darkTrim,0,tray)
    box(0,.0328,.075,.031,.0006,.0019,cream,0,tray)
    box(0,.0328,-.049,.055,.0006,.002,mint,0,tray)
    for(const k of [0,1,2])box(-.011,.0328,-.039+.005*k,.033,.0006,.001,alum,0,tray)
    flat(q,.7827,-.207,.283,.359,occlusion)
    // Canto incrustado, tacos y zapatas a juego.
    for(const s of [-1,1]){
      box(0,.753,s*.45,1.909,.005,.002,bronze,0,p)
      box(s*.809,.085,0,.085,.046,.728,bronze,.012,p)
      box(s*.809,.676,0,.087,.021,.721,brass,.006,p)
      box(s*.809,.376,.366,.027,.503,.005,bronze,.002,p)
      box(s*.433,1.155,-.17,.004,.455,.018,alum,.002,p)
    }
    box(0,1.396,-.17,.822,.005,.026,alum,.002,p)
    box(0,.915,-.151,.83,.004,.006,alum,0,p)
    cyl(.38,.916,-.147,.002,.002,mint,p).rotation.x=pi/2
    cyl(-.172,.783,-.337,.036,.004,bronze,p)
    cyl(-.172,.786,-.337,.028,.003,ink,p)
    bend([[-.172,.786,-.337],[-.156,.814,-.309],[-.049,.824,-.252],[0,.864,-.224],[0,.943,-.197]],.004,ink,p)
    // Libreta con lomo y elástico, y una lapicera de dos materiales.
    const book=group(-q,.804,.105,p);book.rotation.y=-.17
    box(.002,0,0,.236,.019,.297,paper,.005,book)
    box(-.11,0,0,.021,.034,.298,leather,.007,book)
    box(.084,.017,0,.009,.002,.295,leather,.001,book)
    box(-.068,.017,-.105,.039,.001,.004,brass,0,book)
    line([-q+.002,.832,.038],[-q+.019,.832,.116],.0063,ink,p)
    line([-q+.037,.831,.193],[-q+.041,.831,.212],.0058,bronze,p,.12)
    line([-q+.003,.837,.041],[-q+.013,.837,.084],.0019,brass,p)
    // Porcelana, posavasos y café.
    cyl(q,.786,.17,.081,.007,leather,p)
    torus(q,.79,.17,.074,.0016,brass,p)
    torus(q,.798,.17,.047,.0025,glaze,p)
    torus(q,.897,.17,.051,.0021,cream,p)
    const milk=mesh(new T.CircleGeometry(.0485,40),crema,q,.8985,.17,p)
    milk.castShadow=false;milk.rotation.x=-pi/2;milk.rotation.z=n
    const cup=new T.Mesh(steamGeo,steam)
    cup.position.set(x+Math.cos(a)*q+.17*Math.sin(a),1.013,z-Math.sin(a)*q+.17*Math.cos(a))
    cup.castShadow=false;cup.scale.set(.045,.223,1);scene.add(cup);vapor.push(cup)
    // Pequeñas costuras en el tapete, el respaldo y el cuero de las sillas.
    for(const s of [-1,1]) {
      box(s*.369,.7892,.182,.0015,.0006,.278,stitch,0,p)

    }


  })
  // Un solo dibujo por acabado, sin recalcular geometría estática durante el recorrido.
  combine(details)
  function combine(root){
  root.updateWorldMatrix(true,true)
  const local=new T.Matrix4().copy(root.matrixWorld).invert()
  const parts=new Map()
  root.traverse(o=>{
    if(!o.isMesh)return
    const m=o.material
    if(!parts.has(m))parts.set(m,{p:[],n:[],uv:[],idx:[]})
    const a=parts.get(m), offset=a.p.length/3, g=o.geometry, v=new T.Vector3()
    const rel=new T.Matrix4().multiplyMatrices(local,o.matrixWorld)
    const normal=new T.Matrix3().getNormalMatrix(rel)
    const attrs=g.attributes, grainUV=o.userData.grain
    for(let i=0;i<attrs.position.count;i++){
      v.fromBufferAttribute(attrs.position,i).applyMatrix4(rel)
      a.p.push(v.x,v.y,v.z)
      v.fromBufferAttribute(attrs.normal,i).applyNormalMatrix(normal)
      a.n.push(v.x,v.y,v.z)
      const u=attrs.uv.getX(i), w=attrs.uv.getY(i)
      if(grainUV)a.uv.push(grainUV[0]+w*1.54,grainUV[1]+u*.065)
      else a.uv.push(u,w)
    }
    if(g.index)for(const i of g.index.array)a.idx.push(i+offset)
    else for(let i=0;i<attrs.position.count;i++)a.idx.push(i+offset)
  })
  root.clear()
  parts.forEach((a,m)=>{
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(a.p,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(a.n,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(a.uv,2))
    g.setIndex(a.idx)
    mesh(g,m,0,0,0,root)
  })
  parts.clear()
  }
  renderer.shadowMap.needsUpdate=true
  const attr=steamGeo.attributes.position
  const movement=matchMedia('(prefers-reduced-motion: reduce)')
  function animate(seconds){
    const a=(movement.matches?0:seconds)*turn/42
    for(let i=0;i<attr.count;i++){
      const h=attr.getY(i)+.5
      const side=(i%2-.5)*(.42+h)
      attr.setX(i,side+.32*h*Math.sin(9*h-a*15)+.16*h*Math.sin(16*h-a*23))
    }
    attr.needsUpdate=true
    for(const cup of vapor)cup.quaternion.copy(camera.quaternion)
    // Respiración, pequeños giros de atención y digitación en ráfagas.
    for(const {n,s,arm,head,body,keys} of personal){
      const phase=n*1.87,breath=Math.sin(a*(8+n)+phase)
      const typing=smooth(Math.max(0,Math.sin(6*a+phase)))
      const lean=.019*Math.sin(a*(4+n)+phase)
      if(s===-1){
        body.position.z=.685+.005*breath+.19*lean
        body.position.y=.0018*breath
        head.rotation.x=-.095+.024*breath+.053*typing
        head.rotation.z=.027*Math.sin(5*a+phase)
        head.rotation.y=(n%2?-.144:.122)+.083*Math.sin(6*a+phase)+lean
        for(let k=0;k<keys.length;k++)keys[k].rotation.x=.025+typing*.087*Math.sin((83+k*11)*a+k*6.5+phase)
      }
      arm.position.y=.0009*breath+.0015*typing*Math.sin(54*a+phase)
      arm.rotation.x=.0016*typing*Math.cos(49*a+phase)
      arm.rotation.z=.0024*Math.sin(11*a+phase)
    }
    for(let i=1;i<blade.attributes.position.count;i+=5){
      const y=blade.attributes.uv.getY(i),delta=.014*y*y*Math.sin(5*a+y*4)
      for(let k=i-1;k<i+4;k++)blade.attributes.position.setY(k,y-.075*y**5+delta)
    }
    blade.attributes.position.needsUpdate=true
    backlight.intensity=1.3+.056*Math.sin(8*a)
  }
  scene.userData.animarInterior=animate
  return animate
}