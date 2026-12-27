import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { justicia, motor } from './objetos-a.js';
import { estudio, salud } from './objetos-b.js';

const modelos = {vita:justicia, mkt:estudio, comp:salud, auto:motor};
const tonos = {vita:0xfcd195, mkt:0xff7132, comp:0x79ffd4, auto:0x61beff};

// El mismo contexto dibuja sólo cuando cambia el encuadre. El resto son placas estáticas.
let estudio3d;
function crearEstudio(){
  const lienzo = document.createElement('canvas');
  const contexto = lienzo.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true});
  if(!contexto) return null;
  const render = new T.WebGLRenderer({canvas:lienzo, context:contexto, alpha:true, antialias:true});
  render.setSize(990,550,false);
  render.shadowMap.enabled = true;
  render.shadowMap.type = T.PCFSoftShadowMap;
  render.toneMapping = T.ACESFilmicToneMapping;
  render.toneMappingExposure = 1.16;
  const escena = new T.Scene();
  const ambiente = new RoomEnvironment();
  const pmrem = new T.PMREMGenerator(render);
  const reflejo = pmrem.fromScene(ambiente,0.035);
  escena.environment = reflejo.texture;
  escena.environmentIntensity = 0.92;
  ambiente.dispose();
  pmrem.dispose();
  const cam = new T.PerspectiveCamera(19,1.8,0.1,40);
  cam.position.set(0,2.36,9.45);
  cam.lookAt(0,0,0);
  const luz = (color,intensidad,x,y,z) => {
    const l = new T.DirectionalLight(color,intensidad);
    l.position.set(x,y,z);
    escena.add(l);
    return l;
  };
  const foco = luz(0xffedd6,3.2,-4.5,6,4);
  foco.castShadow = true;
  foco.shadow.mapSize.set(1024,1024);
  Object.assign(foco.shadow.camera,{left:-3.6,right:3.6,top:3.6,bottom:-3.6,near:0.5,far:19});
  foco.shadow.camera.updateProjectionMatrix();
  foco.shadow.normalBias=0.009;
  foco.shadow.bias=-0.00025;
  const borde = luz(0xffffff,4.2,3.5,2.5,-3);
  luz(0xc1ddff,0.85,3,-0.4,3);
  const suelo = new T.Mesh(new T.PlaneGeometry(8,7),new T.ShadowMaterial({opacity:0.45}));
  suelo.rotation.x = -Math.PI/2;
  suelo.position.y = -1.34;
  suelo.receiveShadow=true;
  escena.add(suelo);
  const piezas = new Map();
  const soporte = new T.Group();
  escena.add(soporte);
  let actual;
  function enfocar(id, giro=0, altura=0){
    if(actual!==id){
      if(!piezas.has(id)){
        const pieza=modelos[id](T);
        pieza.traverse(mesh=>{
          if(mesh.isMesh){
            mesh.castShadow = !mesh.material.transparent;
            mesh.receiveShadow = true;
          }
        });
        piezas.set(id,pieza);
      }
      soporte.clear().add(piezas.get(id));
      borde.color.setHex(tonos[id]);
      actual=id;
    }
    soporte.rotation.y=giro;
    cam.position.y=2.36+altura;
    cam.lookAt(0,0,0);
    render.render(escena,cam);
    return lienzo;
  }
  lienzo.addEventListener('webglcontextlost',()=>{estudio3d=null});
  return enfocar;
}

export function dibujar(id,giro=0,altura=0) {
  if(estudio3d===undefined) estudio3d=crearEstudio();
  if(!estudio3d) return null;
  return estudio3d(id,giro,altura);
}
export function placas(){
  return Object.fromEntries(Object.keys(modelos).map(id=>[id,dibujar(id).toDataURL('image/webp',0.96)]));
}
