const animExterior=window.mejorarExterior({THREE:T,scene,renderer,camera});
function prepararSala(){
  renderer.setRenderTarget(target)
  renderer.compile(scene,camera)
  renderer.setRenderTarget(null)
}
const animInterior=window.mejorarInterior({THREE:T,scene,renderer,camera,preparar:prepararSala});
// Corrección de luz en espacio lineal. El mapa de profundidad usa el frustum de la escena.
const lente=new T.Vector4(6,1,0,1)
fx.uniforms.lente={value:lente}
fx.fragmentShader=`
varying vec2 coord;
uniform sampler2D zmap,image;
uniform vec2 px;
uniform vec4 lente;
float z(vec2 p){return .035/(1.00025932-texture2D(zmap,p).r);}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
void main(){
 vec2 p=coord;
 float d=z(p);
 vec3 mid=texture2D(image,p).rgb;
 float nearFocus=max(0.,lente.x/max(.32,d)-1.);
 float farFocus=max(0.,1.-lente.x/max(.32,d));
 float radius=clamp(nearFocus*3.5+farFocus*4.25,0.,8.4)*lente.y;
 float mask=smoothstep(.16,1.25,radius);
 vec2 unit=px*clamp(1./(900.*px.y),.76,2.4);
 vec3 b=mid, glow=vec3(0.);
 float w=1., occ=0.;
 vec2 spin=vec2(.793,.609);
 for(int i=0;i<16;i++){
   if(lente.z<.5 && i>=8) break;
   float k=(float(i)+.5)/(lente.z<.5?8.:16.);
   vec2 r=spin*sqrt(k)*unit;
   spin=mat2(-.73737,.67549,-.67549,-.73737)*spin;
   vec2 uv=p+r*(3.+23.*k);
   float q=z(uv);
   float delta=d-q;
   float shadow=smoothstep(.012,.06,delta)*(1.-smoothstep(.09,.5,delta));
   occ+=shadow*(1.-k*.46);
   vec3 tap=texture2D(image,uv).rgb;
   glow+=tap*smoothstep(.54,1.18,lum(tap))*(1.22-k);
   if(mask>.001){
     vec2 at=p+r*radius;
     vec3 c=texture2D(image,at).rgb;
     float wt=(1.+smoothstep(.25,1.2,lum(c))*.75)*(1.-smoothstep(.12,.4,1.-z(at)/d));
     b+=c*wt; w+=wt;
   }
 }
 float amt=lente.z<.5?.125:.0625;
 vec3 c=mix(mid,b/w,mask*.9);
 c*=1.-min(.43,occ*amt*.9);
 c+=glow*(amt*.17);
 float l=lum(c);
 // Luz exterior fría, luminarias de tungsteno. Conservar las pantallas y los negros.
 vec3 low=vec3(.82,.923,1.04), high=vec3(1.04,.985,.93);
 c*=mix(low,high,smoothstep(.026,.45,l));
 // Hombro suave para conservar el color de las altas luces y la veta bajo el sol.
 c*=lente.w;
 vec3 exceso=max(c-1.05,vec3(0.));
 c-=exceso*exceso/(exceso+1.35);
 c+=vec3(.0012,.0023,.0045);
 c=c*(2.12*c+.079)/(c*(1.93*c+.59)+.204);
 c=mix(vec3(lum(c)),c,1.045);
 vec2 v=p-vec2(.49,.52);
 c*=1.035-.41*dot(v,v);
 c=pow(clamp(c,vec3(0.),vec3(1.)),vec3(.4545));
 float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 c+=.011*(grain-.5);
 gl_FragColor=vec4(c,1.);
}`;
fx.needsUpdate=true
function motas(){
 const rnd=(()=>{let n=314159;return()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)})()
 const g=new T.BufferGeometry(),arr=[],seeds=[]
 for(let i=0;i<440;i++){arr.push(13*rnd()-6.5,4.6*rnd()+.2,8*rnd()-3.6);seeds.push(rnd(),rnd(),rnd())}
 g.setAttribute('position',new T.Float32BufferAttribute(arr,3))
 g.setAttribute('seed',new T.Float32BufferAttribute(seeds,3))
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
 uniforms:{clock:{value:0},ratio:{value:1}},
 vertexShader:`
 attribute vec3 seed; uniform float clock,ratio; varying float alpha;
 void main(){
   float a=6.2831853*seed.y+clock*(1.+floor(seed.x*4.));
   vec3 p=position+vec3(.19*sin(a),.26*cos(a*.0+clock*2.+seed.z*49.)+.085*sin(a),.14*cos(a));
   vec4 view=modelViewMatrix*vec4(p,1.);
   gl_Position=projectionMatrix*view;
   float away=length(p.xz-vec2(-3.,-1.2));
   alpha=(.012+.12*pow(max(0.,cos(a)),4.))*(.25+.95*seed.z)*smoothstep(.75,2.,-view.z)*(1.-smoothstep(7.,13.,-view.z))*(.73+.52*exp(-away));
   gl_PointSize=clamp((3.+seed.z*11.)/max(1.,-view.z),1.2,6.)*ratio;
 }`,fragmentShader:`varying float alpha;void main(){vec2 p=gl_PointCoord-.5;
 gl_FragColor=vec4(1.,.77,.47,alpha*exp(-18.*dot(p,p)));}`})
 let points=new T.Points(g,mat);points.frustumCulled=false;scene.add(points)
 return (s,quality,stop)=>{points.visible=quality>0&&!stop;mat.uniforms.clock.value=s;mat.uniforms.ratio.value=Math.min(2.,target.height/860)}
}
const vida=motas()
skyLight.intensity=1.18;fill.intensity=.4;key.intensity=1.93
skyLight.color.setHex(0xd7e5f8)
key.shadow.normalBias=.006
function enfocar(){
 // Mientras el monitor está apagado sólo se ve su superficie oscura.
 // Vincular la textura al encender, también si el usuario omite la transición.
 for(let i=0;i<soportes.length;i++){
   const screen=soportes[i],chart=charts[i]
   if(screen.material!==chart&&chart.color.r>.05){
     screen.material.dispose()
     screen.material=chart
   }
 }
 const range=new T.Vector3(pose[4],pose[5],pose[6]).distanceTo(camera.position)
 const close=1.-T.MathUtils.smoothstep(range,2.0,7.3)
 const quality=nivel
 lente.set(range,quality===0?.14:.28+.71*close,quality>=2?1:0,1.04)
 vida(animTime*tau/42,quality,reduced)
}
window.SALA=window.armarSala(animExterior,animInterior);
// Encolar los programas juntos permite al controlador compilarlos en paralelo
// antes del primer dibujo. La sala se procesa en lineal y la lente en pantalla.
prepararSala()
renderer.compile(post,flat)
charts.push(...window.pantallas({T,tex,unlit}))
// La puerta ya se puede dibujar. Subir cada lienzo en un intervalo libre
// evita cargar las cinco texturas a la vez al encender la sala.
let proximaPantalla=0
function subirPantalla(){
  if(proximaPantalla>=charts.length)return
  const i=proximaPantalla++
  if(soportes[i].material!==charts[i])renderer.initTexture(charts[i].map)
  if(proximaPantalla<charts.length)requestAnimationFrame(subirPantalla)
}
requestAnimationFrame(()=>requestAnimationFrame(subirPantalla))
