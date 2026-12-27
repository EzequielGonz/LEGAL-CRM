'use strict'
// Ejecutar dentro del mismo ámbito que escena.js, una vez armadas las instancias.
window.mejorarInterior = function ({ THREE: T, scene, renderer, camera, preparar }) {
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
  // Dar trabajo a la GPU mientras se calculan veta, textiles y anatomía.
  const room=roomLight()
  const backlight=lit(1.62,1.47,-3.28,0x77ddec,1.3,2.85)
  const polished=[bronze,alum,brass,ink,charcoal,cream,coffee,oak,stone,glass,...tapetes]
  for(const m of polished)m.envMap=room
  // Compartir programas PBR. Un texel neutro mantiene constantes los canales
  // opcionales de color, relieve y rugosidad de los materiales del mismo grupo.
  const white=tex(1,1,c=>{c.fillStyle='#fff';c.fillRect(0,0,1,1)},false)
  const prepared=new Set()
  function prepararMaterial(o){
    const m=o.material
    if(!m?.isMeshStandardMaterial||prepared.has(m)||plantCols.includes(m))return
    prepared.add(m)
    m.map??=white
    m.bumpMap??=white
    if(m.envMap)m.roughnessMap??=white
  }
  scene.traverse(prepararMaterial)
  preparar?.()
  const veneer=surface(512,512,(u,v)=>{
    const f=field(u,v,4,4), ripple=field(u,v,8,16)
    const z=v+.036*f+.005*ripple+.0012*field(u,v,32,64)+.014*Math.sin(turn*(u+v))
    const growth=field(u,z,2,32), w=turn*(37*z+.7*growth+.24*field(u,z,4,64))
    const pores=field(u,z,32,256)
    return 180 + 34*f+18*growth+21*field(u,z,4,128) + 12*ripple +
      12*Math.sin(w) - 26*Math.pow(.5+.5*Math.cos(w),10) + 18*pores + (random()-.5)*18
  })
  const marble=surface(512,512,(u,v)=>{
    const broad=field(u,v,4,4), fineVein=field(u,v,16,16)
    const t=u+.24*broad+.046*fineVein+.015*field(u,v,64,64)+.003*field(u,v,256,256)
    const b=Math.abs(Math.sin(turn*(2*t+v)))
    return 172+26*broad+13*fineVein+7*field(u,v,128,128)+
      Math.max(0,1-5*b)*16+Math.max(0,1-25*b)*38+(random()-.5)*19
  })
  // Lijado longitudinal y pátina. El microrelieve y el brillo usan la misma
  // dirección para que las marcas se vean sólo al ras de la luz.
  const satin=surface(256,256,(u,v)=>208+21*field(u,v,4,256)+15*field(u,v,32,128)
    +9*field(u,v,4,4)+(random()-.5)*19)
  const wool=surface(256,256,(u,v,x,y)=>{
    const over=((x>>2)+(y>>2))%2,twist=Math.cos((over?x:y)*pi*.5)
    return 183+26*twist+12*Math.sin((x+y)*pi*.5)+19*field(u,v,8,8)+57*(random()-.5)
  })
  // Grano prensado y cantos lustrados del cuero.
  const hide=surface(256,256,(u,v)=>{
    const cell=field(u+.009*field(u,v,32,32),v,64,64)
    const edge=Math.min(u,v,1-u,1-v)
    return 189+17*field(u,v,4,4)+21*field(u,v,128,128)
      -38*Math.max(0,1-Math.abs(cell)*6)+22*Math.max(0,1-35*edge)+21*(random()-.5)
  })
  const ceramic=surface(192,128,(u,v)=>{
    const clay=field(u,v,16,4)+.43*field(u,v,64,32)
    return 225+10*clay+5*Math.cos(42*turn*v)+15*Math.pow(v,9)-(random()>.996?52:0)
  })
  finish(oak,0xb67c51,veneer,.56,.0023)
  finish(grain,0x935b3f,veneer,.54,.0027)
  finish(darkOak,0x734734,veneer,.57,.0021)
  finish(stone,0xe5c9a3,marble,.32,.0017)
  finish(floorM,0x534f4d,repeat(marble.clone(),3,3),.71,.0015)
  floorM.opacity=.91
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
  finish(cream,0xf1d7b7,ceramic,.3,.0005)
  for(const m of [bronze,alum,brass,ink,charcoal,cream,coffee,oak,stone]){
    m.roughnessMap=m===coffee?satin:m.map
    m.roughness*=1.24
  }
  for(const m of tapetes)finish(m,m.color.getHex(),hide,.62,.002)
  // Vidrio de los paños, con reflejo rasante de la sala. No cubre los monitores.
  glass.color.setHex(0xc3dee1)
  glass.opacity=.085
  glass.side=T.FrontSide
  glass.roughness=.13

  // Reflejos especulares de los ventanales, la garganta y el cielorraso.
  // El mapa de entorno sólo alimenta superficies pulidas. El piso conserva su Reflector.
  // CubeUV de la sala. Las seis caras representan los ventanales a la
  // izquierda y al fondo, la biblioteca, el piso y las tiras del cielorraso.
  // Para cada rugosidad se integra un cono más ancho sobre esas fuentes.
  // El formato de Three reserva seis filtros adicionales de 16 px a la derecha.
  function roomLight(){
    const width=3*7*16,height=4*64
    const pixels=new Uint8Array(4*width*height)
    const faces=[
      (x,y)=>[1,y,x],(x,y)=>[-x,1,-y],(x,y)=>[-x,y,1],
      (x,y)=>[-1,y,-x],(x,y)=>[-x,-1,y],(x,y)=>[x,y,-1]
    ]
    for(let level=6;level>=-2;level--){
      const size=2**Math.max(4,level),blur=[.9,.68,.46,.27,.15,.085,.036,.016,.008][level+2]
      for(const [face,dir] of faces.entries()){
        const ox=face%3*size+Math.max(0,4-level)*48,oy=height-4*size+(face>2?size:0)
        for(let y=0;y<size;y++)for(let x=0;x<size;x++){
          const [a,b,c]=dir((2*x-1)/(size-2)-1,(2*y-1)/(size-2)-1)
          const scale=1/Math.hypot(a,b,c),dx=a*scale,dy=b*scale,dz=c*scale
          const left=Math.max(0,-dx),back=Math.max(0,-dz)
          const horizon=Math.exp(-((dy-.09)**2)/(.067+blur))
          const sky=(left+.35*back)*horizon/(1+blur*2)
          const strip=Math.exp(-((dy-.44)**2)/(.0005+blur*blur))
          const light=(.37+.61*back)*strip*.028/(.028+blur)
          const ceiling=Math.max(0,dy)*(.5+.5*Math.cos(28*dx)/(1+blur*18))
          const k=4*((oy+y)*width+ox+x)
          pixels[k]=255*Math.min(1,.036+.25*sky+.92*light+.165*ceiling)
          pixels[k+1]=255*Math.min(1,.025+.36*sky+.63*light+.105*ceiling)
          pixels[k+2]=255*Math.min(1,.021+.49*sky+.35*light+.051*ceiling)
          pixels[k+3]=255
        }
      }
    }
    const t=new T.DataTexture(pixels,width,height)
    t.mapping=T.CubeUVReflectionMapping
    t.minFilter=t.magFilter=T.LinearFilter
    t.needsUpdate=true
    return t
  }
  for(const m of polished) {
    m.envMapIntensity=m===glass?3.4:m.metalness>.45?1.65:m===oak?.21:.42
    m.needsUpdate=true
  }
  // Luz azul de la fachada y rebotes cálidos de las luminarias.
  skyLight.color.setHex(0xbedbff);skyLight.groundColor.setHex(0xb48970);skyLight.intensity=1.18
  key.color.setHex(0x91bfff);key.intensity=.78
  key.position.set(-10,6.65,-2.65)
  fill.color.setHex(0xffd8b3);fill.intensity=.84
  const lights=scene.children.filter(o=>o.isPointLight&&o!==backlight)
  for (const l of lights) {
    if(l.position.z < -3) {l.position.set(1.7,4.51,-3.09); l.intensity=4.6; l.distance=5.7}
    else if (l.position.x<0){l.position.set(-3.56,2.91,-1.26);l.intensity=6.9;l.distance=6.4}
    else {l.position.set(2.3,3.24,1.15);l.intensity=9.8;l.distance=6.6}
  }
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
  panel(-4,2.62,-4.286,6,4.8,glass,details)
  panel(-7.032,2.62,1.25,11,4.8,glass,details).rotation.y=pi/2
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
      const ripple=1+fold*(.044*Math.sin(7*angle-3*v)+.041*Math.sin(4*angle+21*v)+.028*Math.sin(3*angle-42*v))
      const w=rx*ripple*Math.sin(angle),h=ry*ripple*Math.cos(angle)
      return [x+w,y-dz*h/len,z+dy*h/len]
    },true)
    return mesh(g,m,0,0,0,parent)
  }
  // El hilo sigue el crecimiento desde la nuca. El brillo se corta por mechón.
  const strandMap=surface(512,256,(u,v)=>{
    const x=u+.003*field(u,v,8,4)+.002*field(u,v,32,8)
    return 163+43*field(x,v,32,2)+51*field(x,v,128,4)+36*field(x,v,256,4)+23*(random()-.5)
  })
  const jewel=mat(0xb58952,.23,.8,{envMap:room,envMapIntensity:1.8})
  const darkTrim=mat(0x242328,.34,.27,{envMap:room,envMapIntensity:.85})
  const thread=mat(0xe9d2a2,.58)
  const smoothPoint=(x,y,z,s,m,p)=>{const o=mesh(cached('beadV3',()=>new T.SphereGeometry(1,12,8)),m,x,y,z,p);o.scale.set(...s);return o}
  const paperBlue=mat(0x9baabc,.51)
  const hairTones=[0x3c2723,0x2c1f1c,0x58382b,0x6e3b2c]
  const skinTones=[0xca8868,0x995d46,0xb87556,0xe4a384]
  const outfit=[0x405780,0xbd653c,0x347968,0x959ca5]
  const jacket=[0x243752,0x814128,0x1d5046,0x505962]
  const personal=[],up=new T.Vector3(0,1,0)
  const complexion=surface(128,128,(u,v)=>238+7*field(u,v,8,8)+6*field(u,v,16,16)+13*(random()-.5))
  for(const [n,head] of faces.entries()){
    const body=head.parent,hair=haircolors[n],shirt=fabrics[n],sk=skin[n]
    const coat=finish(mat(0),jacket[n],wool,.79,.0011)
    const trim=n%2?paperBlue:thread
    finish(hair,hairTones[n],strandMap,n===1?.61:.49,.00038)
    hair.envMap=room;hair.envMapIntensity=.65
    finish(sk,skinTones[n],complexion,.62,.00015)
    sk.envMap=room;sk.envMapIntensity=.47
    shirt.color.setHex(outfit[n]);shirt.bumpScale=.0008
    // Apoyo en la cadera y torsión hacia la pantalla. Las mangas siguen el
    // hombro, mientras los puntos de apoyo de las manos quedan en la mesa.
    const bob=n===3,bun=n===0,wide=!bob&&!bun
    body.rotation.y=armAngles[n]*.54
    const shift=[-.047,-.044,.044,.096][n]
    const height=[.003,.019,.012,-.005][n]
    head.position.set(shift,1.206+height,bob?-.087:-.115)
    head.scale.set(wide?.87:.84,wide?.89:.86,wide?.88:.85)
    const wear=group(0,0,0,body)
    const sections=[
      [.44,.153,.109,0],[.55,.167,.128,-.009],[.65,.151,.11,-.029],
      [.727,.154,.106,-.042],[.82,.173,.119,-.06],[.918,.19,.13,-.079],
      [.987,.201,.116,-.09],[1.018,.192,.104,-.096],[1.049,.137,.087,-.099],
      [1.071,.081,.069,-.102],[1.076,.044,.04,-.105]
    ]
    function backPoint(u,v) {
      const t=v*(sections.length-1),i=Math.min(Math.floor(t),sections.length-2)
      const [y,rx,rz,z]=sections[i].map((a,k)=>a+(sections[i+1][k]-a)*(t-i))
      const a=u*turn, sx=Math.sin(a),cz=Math.cos(a)
      const h=T.MathUtils.smoothstep(y,.56,1.08),x=rx*sx*(wide?1.02:.94)
      const seam=Math.abs(sx),shoulder=Math.exp(-((y-.901)**2)/.0039)
      // Pinzas que nacen en las axilas y pliegues de compresión en la cintura.
      const pinch=(y-.92+.42*(.18-Math.abs(x)))*88
      const waist=Math.exp(-((y-.725)**2)/.0054)
      const wave=.0075*waist*Math.sin(116*y+19*x+n)+.006*seam*shoulder*Math.sin(pinch+n)
        +.0038*Math.sin(57*x+6*y+n)*h+.004*Math.sin(32*x-13*y)*shoulder
      const ridge=.009*shoulder*Math.cos(34*x-3.1)
      return [x+shift*h*.66+sx*wave,y+height*h,z+cz*(rz+wave+ridge)+.013*h*(bob?1:0)]
    }
    mesh(surfaceGrid(40,46,backPoint,true),shirt,0,0,0,wear)
    const seamLine=(u,v,du,dv,r,m)=>{
      const pts=Array.from({length:12},(_,i)=>{
        const p=backPoint(u+du*i/11,v+dv*i/11);p[2]+=.0009;return p
      })
      bend(pts,r,m,wear,14)
    }
    const neckX=shift*.72,neckZ=bob?-.086:-.103
    loft([[1.017,.085,.074],[1.05,.073,.065],[1.089,.058,.055],[1.128,.054,.054],[1.17,.065,.066]]
      .map(([y,w,d],i)=>[y+height,w,d,neckZ-i*.002,neckX+i*shift*.06]),sk,wear)
    // Cuello vuelto en los sacos, puño de punto en las otras dos prendas.
    const stand=n===0||n===1
    const collar=group(neckX,1.055+height,neckZ,wear)
    collar.rotation.z=-shift*.77
    loft([[-.016,.091,.081],[.008,.081,.074],[.014,.078,.072],[stand?.041:.022,.073,.066],
      [stand?.043:.024,.062,.06],[.005,.059,.057]],coat,collar)
    if(stand)loft([[-.009,.093,.085],[.014,.09,.082],[.037,.081,.076],[.043,.074,.068]],
      n===0?shirt:coat,collar)
    const chain=torus(0,stand?.04:.023,0,.071,.0013,n===0||n===3?jewel:trim,collar)
    chain.scale.x=1.05
    for(const s of [-1,1]){
      seamLine(s*.077,.81,s*.114,-.19,.00145,coat)
      if(stand)seamLine(s*.081,.807,s*.114,-.19,.00088,shirt)
    }
    if(n===1||n===3)seamLine(-.156,.563,.312,0,.0011,coat)
    if(n===0||n===1)seamLine(0,.55,0,-.36,.001,coat)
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
    // Una superficie continua de la coronilla a las puntas. El largo, la
    // dirección de peinado y el contorno de las sienes cambian en cada cabeza.
    function lockPoint(u,v,offset=0){
      const a=u*turn, ca=Math.cos(a), sa=Math.sin(a)
      const rear=Math.max(0,ca),front=Math.max(0,-ca)
      const fall=bob?T.MathUtils.smoothstep(ca,-.42,.23):0
      const edge=1.85+(wide?.48:.82)*rear-.66*front+.073*Math.sin(a*3)+.029*Math.sin(a*21)
      const d=1-v, sweep=n===2?.53:bun?-.28:.21
      const phi=edge*d, curl=n===1?.005*Math.cos(24*a+13*v)*Math.cos(32*v+5*a):0
      const lock=.0024*Math.sin(23*a+3*Math.cos(phi))+.0017*Math.sin(39*a+2*phi)+curl
      const angle=a+sweep*v+.085*Math.sin(phi*3+2*a)+fall*.076*Math.sin(16*d+3*a)
      const t=Math.sin(phi),r=t*(1+.024*Math.sin(a*4-5*phi))
      const wave=fall*d*d*(.012*Math.cos(12*d+a*3)+.006*Math.sin(28*d+a*5))
      const fade=wide?1-.089*d**5:1
      let x=((bob?.107:.102)+offset+lock)*r*Math.sin(angle)*fade
      let z=.006+((wide?.122:.129)+offset+lock)*r*Math.cos(angle)*fade
      let y=.024+(.133+lock+offset)*Math.cos(phi)+.004*Math.sin(3*a)*r
      if(n===2){x-=.034*v*v;y+=.01*r*Math.sin(a+1.4)*v}
      if(bun){y+=rear*.026*v;z+=.018*rear*r}
      if(bob){
        const depth=d**2.3*fall
        x+=sa*(.086*depth+.014*Math.sin(d*4)*fall)+wave
        y+=depth*(-.174+.015*Math.cos(17*a)+.011*Math.sin(9*a)-.021*ca)
        z+=depth*(.12+.039*ca)+wave+.018*fall*Math.sin(pi*d)
      }
      return [x,y,z]
    }
    mesh(surfaceGrid(fine?96:72,bob?40:26,(u,v)=>lockPoint(u,v),true),hair,0,0,0,face)
    // Mechones finos con punta afinada que siguen la misma curva del cuero cabelludo.
    const highlights=hair.clone()
    highlights.color.multiplyScalar(n===1?1.36:1.54)
    for(let j=0;j<(bob?48:32);j++){
      const base=(j+.19*Math.sin(41*j))/(bob?48:32)
      const ends=.62+.3*(.5+.5*Math.sin(j*19))
      const strand=surfaceGrid(2,bob?17:11,(u,v)=>{
        const w=Math.sin(pi*v)**.6
        const a=base+.006*Math.sin(j+9*v)+(u-.5)*w*(bob?.009:.011)
        const p=lockPoint(a,v*ends,.0023+.003*w*Math.sin(pi*u))
        p[1]-=(1-v)**5*(bob?.022:.009)*(.5+.5*Math.sin(j*11))
        return p
      })
      mesh(strand,j%3?hair:highlights,0,0,0,face)
    }
    if(bob){hair.side=highlights.side=T.DoubleSide}
    if(n===1){
      // Rizos cortos, aplanados en las sienes y agrupados hacia la frente.
      for(let j=0;j<68;j++){
        const u=j*.618034%1,v=.24+.62*(j/68)
        const arc=Array.from({length:7},(_,i)=>{
          const a=turn*i/7+j
          return lockPoint(u+.028*Math.cos(a),v+.04*Math.sin(a),.002+.002*Math.sin(a))
        })
        bend(arc,.0045,j%6?hair:highlights,face,7)
      }
    }
    if(bun){
      const chignon=surfaceGrid(56,20,(u,v)=>{
        const a=turn*u,h=v*pi,r=Math.sin(h)*(.068+.005*Math.sin(11*a+4*h)+.003*Math.sin(17*a-3*h))
        return [r*Math.sin(a)-.012*v,-.06*Math.cos(h)+.113,.122+r*Math.cos(a)]
      },true)
      mesh(chignon,hair,0,0,0,face)
      const tie=torus(0,.088,.11,.05,.005,jewel,face);tie.rotation.x=.62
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
        torus(s*.13,-.026,0,.022,.0014,bronze,face).rotation.set(0,pi/2,0)
      }
      bend([[.125,-.043,-.008],[.12,-.074,-.08],[.087,-.088,-.117],[.05,-.089,-.128]],.0027,darkTrim,face,12)
      smoothPoint(.048,-.089,-.128,[.012,.006,.006],darkTrim,face)
    }
    combine(face)
    for(const s of [-1,1]){
      const handIndex=2*n+(s===1?1:0),arm=gestures[handIndex]
      arm.clear()
      // Coordenadas de la tecla o del ratón llevadas al espacio del cuerpo.
      const mouse=s===1, angle=body.rotation.y
      const tx=mouse?.238:[-.095,-.073,-.117,-.064][n],tz=mouse?.224:.244
      const w=tx*Math.cos(angle)-(tz-.685)*Math.sin(angle)
      const wz=tx*Math.sin(angle)+(tz-.685)*Math.cos(angle)
      const elbow=s*(wide?.252:.231)+shift*.54, shoulder=s*(wide?.174:.159)+shift*.62
      const y=1+height, ez=-.201
      const fore=(t,r,h)=>[elbow+(w-elbow)*t,.837-.004*t,ez+(wz-ez)*t,r,h]
      sweep([
        [shoulder*.79,y+.027,-.077,.027,.027],[shoulder*.95,y+.014,-.093,.055,.059],
        [shoulder,y-.011,-.092,.07,.076],[shoulder+s*.012,y-.042,-.102,.069,.071],
        [shoulder+s*.028,y-.073,-.113,.061,.065],[shoulder+s*.032,y-.089,-.122,.062,.063],
        [shoulder+s*.038,y-.104,-.131,.058,.06],[elbow-s*.011,.871,-.147,.06,.056],
        [elbow-s*.006,.863,-.152,.055,.053],[elbow,.855,-.16,.061,.057],
        [elbow,.844,-.176,.057,.054],fore(0,.057,.052),
        fore(.07,.056,.05),fore(.12,.05,.046),fore(.16,.057,.05),fore(.21,.052,.045),
        fore(.31,.049,.044),fore(.42,.047,.043),fore(.56,.044,.039),
        fore(.64,.045,.042),fore(.68,.04,.036),fore(.73,.044,.037),fore(.8,.038,.033)
      ],shirt,arm,1,24)
      sweep([fore(.77,.038,.032),fore(.79,.041,.035),fore(.9,.038,.031),
        fore(.916,.039,.032),fore(.926,.037,.031),fore(.93,.021,.016)],coat,arm,.42)
      const hand=group(w,.834,wz,arm)
      hand.rotation.y=-angle+(mouse?.035:s*.18)
      sweep([[0,0,.029,.027,.023],[0,0,.012,.03,.024],[0,0,0,.029,.02],
        [0,.002,-.022,.032,.019],[0,.004,-.043,.038,.018],[.002*s,.006,-.06,.04,.016],
        [.002*s,.006,-.071,.035,.014],[0,.004,-.078,.019,.008],[0,0,-.08,.002,.002]],sk,hand)
      const keys=[]
      for(let k=0;k<4;k++){
        const x=s*(k-1.5)*.018, length=-(mouse?.067:.076)+[.006,0,.007,.018][k]
        const finger=group(x,.005,-.064,hand), spread=(k-1.3)*s*.004
        const tip=mouse?-.018:-.02, arch=mouse?.001:.009
        sweep([[0,0,.009,.009,.011],[0,.003,0,.0098,.01],
          [spread*.35,arch,length*.29,.009,.008],[spread*.52,arch-.001,length*.44,.0088,.009],
          [spread*.8,.001,length*.67,.0077,.0077],[spread,-.006,length*.82,.008,.0076],
          [spread,tip+.004,length,.0067,.0065],[spread,tip,length-.001,.003,.003]],sk,finger,0,10)
        if(!mouse&&k<3)keys.push(finger)
      }
      sweep([[-s*.019,-.002,-.022,.014,.014],[-s*.033,-.003,-.04,.013,.013],
        [-s*.044,-.009,-.052,.011,.011],[-s*.051,-.014,-.067,.01,.009],
        [-s*.05,-.016,-.08,.008,.008],[-s*.049,-.017,-.083,.003,.003]],sk,hand,0,12)
      if(!mouse||bob){
        sweep([[0,0,.002,.031,.025],[0,0,-.013,.031,.024]],mouse?jewel:darkTrim,hand)
        if(!mouse){
          cyl(0,.025,-.006,.016,.005,jewel,hand)
          cyl(0,.028,-.006,.013,.002,darkTrim,hand)
          line([-.004,.029,-.002],[.001,.029,-.014],.0008,thread,hand)
        }
      }
      // Sólo quedan articulados los dedos que pulsan teclas.
      for(const finger of keys){
        finger.position.applyAxisAngle(up,hand.rotation.y).add(hand.position)
        finger.rotation.order='YXZ'
        finger.rotation.y=hand.rotation.y
        hand.remove(finger)
      }
      combine(arm)
      if(keys.length)arm.add(...keys)
      personal.push({n,s,arm,head,wear,keys,baseY:head.position.y})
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
  for(const [x,z,s] of macetas){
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
  const leather=finish(mat(0),0x704532,hide,.58,.0019)
  const paper=finish(mat(0),0xefdbbe,satin,.78,.001)
  const glaze=mat(0xa25432,.21,.13,{envMap:room,envMapIntensity:.72})
  const crema=unlit(0xffdfae,{map:tex(192,192,(c,w,h)=>{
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
  const contact=unlit(0x09090d,{transparent:true,depthWrite:false,opacity:.82,map:tex(384,192,(c,w,h)=>{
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
  const cueros=[0x2b426b,0x8e4522,0x24604f,0x5d666d].map(c=>finish(mat(0),c,hide,.59,.0019))
  for(const m of [...cueros,leather,...tapetes]){
    m.envMap=room;m.envMapIntensity=.54;m.roughnessMap=hide
  }
  const walnutShell=finish(mat(0),0x6f4431,veneer,.36,.0016)
  const workstationGlow=unlit(0xffad65,{map:gradient([[0,'#ffffffe0'],[.4,'#ffffff68'],[1,'#ffffff00']]),transparent:true,opacity:.102,blending:T.AdditiveBlending,depthWrite:false})
  const occlusion=unlit(0x150b0a,{map:gradient([[0,'#ffffffff'],[.6,'#ffffff88'],[1,'#ffffff00']]),transparent:true,opacity:.74,depthWrite:false})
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
  const lampShade=bronze.clone()
  lampShade.color.setHex(0xc19268)
  const fanGlow=unlit(0xfac999)
  const stations=[[-3.27,-.812,.19],[-1.18,-.916,-.08],[1.06,.736,.033],[3.22,.73,-.116]]
  stations.forEach(([x,z,a],n)=>{
    const p=group(x,0,z,details)
    p.rotation.y=a
    const q=n%2===1?-.58:.589
    const flat=(cx,y,cz,w,d,m)=>{const s=panel(cx,y,cz,w,d,m,p);s.rotation.x=-pi/2;return s}
    // Huella corta en la base y penumbra al lado opuesto del ventanal.
    const pad=(cx,cz,w,d,y=.7828,rot=0)=>{
      flat(cx,y,cz,w*1.2,d*1.54,contact).rotation.z=rot
      flat(cx+.026,y+.0002,cz+.017,w*1.72,d*2.05,occlusion).rotation.z=rot
    }
    pad(0,.18,.76,.31)
    pad(-q,.105,.237,.296,.7828,-.17)
    pad(q,-.207,.193,.274,.7828,.16*Math.sign(q))
    flat(q+.018,.783,.18,.213,.206,occlusion)
    flat(.238,.7897,.157,.146,.195,occlusion)
    flat(-.08,.813,.145,.185,.11,occlusion)
    flat(-.07,.7894,.227,.162,.171,occlusion)
    flat(.216,.7894,.23,.15,.16,occlusion)
    const foot=(n===0||n===3)
    flat(foot?-1.435*q:-q,.783,foot?.14:-.177,foot?.119:.273,foot?.119:.273,occlusion)
    for(const side of [-1,1]){
      pad(.809*side,0,.092,.692,.0513)
      flat(.16*side,.052,.268,.196,.356,occlusion)
    }
    pad(0,-.185,.267,.169)
    pad(-.043,.143,.383,.129,.7896)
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
      // Vivo de la tapicería y pespunte sobre el borde del respaldo.
      bend(Array.from({length:12},(_,i)=>{
        const [x,y,z]=profileSeat(.92*s,i/11)
        return [x*.96,y,z+.017]
      }),.00125,thread,chair,13)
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
    if(!foot)flat(-q,.783,-.2,.34,.317,occlusion)
    flat(0,.7898,.146,.592,.218,occlusion)
    flat(0,.7831,-.152,.68,.351,occlusion)
    for(const s of [-1,1]){
      flat(s*.807,.055,0,.304,1.031,occlusion)
      box(s*.808,.372,.369,.019,.5,.013,walnutShell,.004,p)
    }
    flat(n%2===1?-.542:.514,.7822,.04,.61,.714,workstationGlow)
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
    panel(0,.0195,0,.127,.245,contact,tray).rotation.x=-pi/2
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
    const milk=mesh(new T.CircleGeometry(.0485,40),crema,q,.899,.17,p)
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
  scene.traverse(prepararMaterial)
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
    for(const {n,s,arm,head,wear,keys,baseY} of personal){
      const phase=n*1.87,breath=Math.sin(a*(8+n)+phase)
      const typing=smooth(Math.max(0,Math.sin((6+n)*a+phase)))
      if(s===-1){
        wear.scale.y=1+.004*breath
        wear.position.y=-.0018*breath
        head.position.y=baseY+.0024*breath
        head.rotation.x=-.087+.016*breath-.063*typing
        head.rotation.z=.017*Math.sin(5*a+phase)
        head.rotation.y=(n%2?-.086:.079)+.062*Math.sin(6*a+phase)
        for(let k=0;k<keys.length;k++){
          const strike=Math.max(0,Math.cos((109+k*6)*a+k*2.09+phase))
          keys[k].rotation.x=.052-typing*.103*strike**3
        }
      }
      // La muñeca queda apoyada mientras el hombro acompaña la respiración.
      arm.rotation.x=.005*breath
      arm.position.y=-.0022*breath
    }
    for(let i=1;i<blade.attributes.position.count;i+=5){
      const y=blade.attributes.uv.getY(i),delta=.014*y*y*Math.sin(5*a+y*4)
      for(let k=i-1;k<i+4;k++)blade.attributes.position.setY(k,y-.075*y**5+delta)
    }
    blade.attributes.position.needsUpdate=true
    // Respetar el encendido progresivo controlado por aplicarLuz.
    backlight.intensity*=1+.039*Math.sin(8*a)
  }
  scene.userData.animarInterior=animate
  return animate
}