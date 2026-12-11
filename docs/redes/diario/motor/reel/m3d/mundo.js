// Mundo 3D: Buenos Aires hecho por código (fachadas con balcones, rejas, toldos, plátanos, farolas, colectivo),
// interiores porteños y un estudio de producto. Luz física (sol, cielo, retrato con luz de borde), niebla y sombras.
import * as THREE from '../vendor/three.module.min.js';
import {RoundedBoxGeometry} from '../vendor/RoundedBoxGeometry.js';
import {RoomEnvironment} from '../vendor/RoomEnvironment.js';
import {rng, hash, mix, sh} from '../base.js';
import * as T from './texturas.js';
import {UTILERIA, CALLE, instancia} from './ambientes.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const mat = (o) => new THREE.MeshStandardMaterial(Object.assign({roughness: .85, metalness: 0}, o));

// Lote de instancias: muchas piezas iguales en una sola llamada de dibujo
class Lote {
  constructor(geo, material) { this.geo = geo; this.mat = material; this.m = []; this.c = []; }
  add(pos, rot = [0, 0, 0], esc = [1, 1, 1], color = null) { const o = new THREE.Object3D(); o.position.set(...pos); o.rotation.set(...rot); o.scale.set(...esc); o.updateMatrix(); this.m.push(o.matrix.clone()); this.c.push(color); }
  mesh(sombras = true) { if (!this.m.length) return null; const im = new THREE.InstancedMesh(this.geo, this.mat, this.m.length);
    this.m.forEach((m, i) => { im.setMatrixAt(i, m); if (this.c[i]) im.setColorAt(i, new THREE.Color(this.c[i])); });
    im.castShadow = sombras; im.receiveShadow = true; return im; }
}

const PALETA = ['#e9dcc2', '#d8cbb3', '#cfa98c', '#c7c2b6', '#dcc6a8', '#b9b3a8', '#e3cfa2', '#cdb8a8', '#a9a39a', '#d9b8a0'];
const MOMENTOS = {
  tarde: {cielo: ['#3f6aa8', '#f0b984', '#ffd7a6'], sol: '#ffc07a', solI: 3.4, solP: [-14, 8, 16], hemi: ['#9ab8e6', '#6b4a33', 1.0], niebla: '#d9b08c', nC: 22, nL: 120, exp: 1.0, ventanas: .12},
  dia: {cielo: ['#5d8fd6', '#cfe0f0', '#e8eef2'], sol: '#fff1de', solI: 3.0, solP: [10, 22, 14], hemi: ['#c4dcff', '#7a6a5a', 1.15], niebla: '#cddceb', nC: 25, nL: 140, exp: 1.0, ventanas: .04},
  // noche de verdad: cielo casi negro, luna fría y débil, ambiente azul bajo; la luz la ponen los faroles y las ventanas
  noche: {cielo: ['#010208', '#040a1c', '#0b1630'], sol: '#7d98ff', solI: .22, solP: [-6, 16, 10], hemi: ['#1a2a55', '#07060a', .28], niebla: '#050a18', nC: 9, nL: 55, exp: .95, ventanas: .4},
};

export function crearMundo(canvas, M, opt) {
  const R = new THREE.WebGLRenderer({canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance'});
  R.setPixelRatio(1); R.setSize(canvas.width, canvas.height, false); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  R.toneMapping = THREE.ACESFilmicToneMapping; R.outputColorSpace = THREE.SRGBColorSpace;
  const S = new THREE.Scene(); const mo = MOMENTOS[opt.momento] || MOMENTOS.tarde; R.toneMappingExposure = mo.exp;
  const pm = new THREE.PMREMGenerator(R); const AS = opt.assets || {}; const MOD = AS.modelos || {};
  S.environment = AS.hdri ? pm.fromEquirectangular(AS.hdri).texture : pm.fromScene(new RoomEnvironment(), .04).texture; S.environmentIntensity = AS.hdri ? .55 : .35;
  S.fog = new THREE.Fog(mo.niebla, mo.nC, mo.nL);
  const cam = new THREE.PerspectiveCamera(32, canvas.width / canvas.height, .05, 400);
  const r = rng(hash(opt.semilla || 'm'));

  // cielo: esfera con degradé, sin niebla
  const cieloM = new THREE.MeshBasicMaterial({map: T.cielo(...mo.cielo), side: THREE.BackSide, fog: false, depthWrite: false});
  const cielo = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), cieloM); S.add(cielo);
  // sol / luna y cielo
  const sol = new THREE.DirectionalLight(mo.sol, mo.solI); sol.position.set(...mo.solP); sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048);
  Object.assign(sol.shadow.camera, {left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 80}); sol.shadow.bias = -.0004; sol.shadow.normalBias = .03; S.add(sol); S.add(sol.target);
  const hemi = new THREE.HemisphereLight(mo.hemi[0], mo.hemi[1], mo.hemi[2]); S.add(hemi);
  // luces de retrato (las mueve cada plano): principal cálida, relleno y borde con el color de la marca
  const key = new THREE.DirectionalLight('#fff0dc', opt.momento === 'noche' ? 1.6 : .9); const rim = new THREE.DirectionalLight(M.acc, opt.momento === 'noche' ? 3.2 : 2.2);
  const fill = new THREE.DirectionalLight(mo.hemi[0], .35); for (const l of [key, rim, fill]) { S.add(l); S.add(l.target); }

  // modo placa: el personaje se dibuja aparte, así que las luces de retrato se apagan; de noche el ambiente baja
  if (opt.placa) { key.intensity = 0; rim.intensity = 0; fill.intensity = 0; S.environmentIntensity = opt.momento === 'noche' ? (AS.hdri ? .12 : .05) : (AS.hdri ? .5 : .28); }
  const mundo = {R, S, cam, sol, hemi, key, rim, fill, mo, sets: {}, animables: [], momento: opt.momento};

  // ----- materiales comunes -----
  const mRevoque = c => mat({color: c, map: T.revoque(), roughness: .95});
  const mVidrio = mat({color: '#1c2838', roughness: .08, metalness: .6, envMapIntensity: 1.4});
  const mVidrioLuz = new THREE.MeshStandardMaterial({color: '#2a2620', emissive: opt.momento === 'noche' ? '#ffb057' : '#ffc46b', emissiveIntensity: opt.momento === 'noche' ? .55 : 1.4, roughness: .3});
  const mMarco = mat({color: '#efe9dd', roughness: .6});
  const mHierro = mat({color: '#151515', roughness: .5, metalness: .6});
  const mReja = new THREE.MeshStandardMaterial({map: T.reja(), transparent: true, alphaTest: .4, side: THREE.DoubleSide, roughness: .5, metalness: .5, color: '#ffffff'});
  const mPersiana = mat({map: T.persiana(), roughness: .8});
  const mMetalica = mat({map: T.metalica(), roughness: .55, metalness: .5});

  // ----- fila de edificios porteños -----
  function filaFachadas(x0, x1, z, dir, sem, opciones = {}) {
    const g = new THREE.Group(); const rr = rng(sem);
    const L = {vid: new Lote(new THREE.BoxGeometry(1, 1, .06), mVidrio), luz: new Lote(new THREE.BoxGeometry(1, 1, .06), mVidrioLuz), marco: new Lote(new THREE.BoxGeometry(1, 1, 1), mMarco),
      pers: new Lote(new THREE.BoxGeometry(1, 1, .05), mPersiana), losa: new Lote(new THREE.BoxGeometry(1, 1, 1), mat({color: '#d9d2c4', roughness: .8})),
      reja: new Lote(new THREE.PlaneGeometry(1, 1), mReja), corn: new Lote(new THREE.BoxGeometry(1, 1, 1), mat({color: '#ece5d6', roughness: .9})),
      toldo: [], metal: new Lote(new THREE.BoxGeometry(1, 1, .08), mMetalica), vidPB: new Lote(new THREE.BoxGeometry(1, 1, .05), mVidrioLuz), ojo: new Lote(new THREE.CylinderGeometry(.32, .32, .1, 20), mVidrio)};
    let x = x0; const sgn = dir; // dir = 1 la fachada mira a +z
    while (x < x1) {
      const w = 7 + Math.floor(rr() * 5); const pisos = 4 + Math.floor(rr() * 5); const hp = 3.15, pb = 4.3; const H = pb + pisos * hp;
      const color = PALETA[Math.floor(rr() * PALETA.length)]; const cx = x + w / 2;
      const cuerpo = new THREE.Mesh(new THREE.BoxGeometry(w, H, 8), mRevoque(color)); cuerpo.position.set(cx, H / 2, z - sgn * 4); cuerpo.castShadow = cuerpo.receiveShadow = true; g.add(cuerpo);
      const base = new THREE.Mesh(new THREE.BoxGeometry(w, pb, .12), mat({color: sh(color, -.08), map: T.almohadillado(), roughness: .95})); base.position.set(cx, pb / 2, z + sgn * .06); base.receiveShadow = true; g.add(base);
      const nv = Math.max(2, Math.round(w / 2.6)); const paso = w / nv; const corrido = rr() < .45;
      for (let p = 0; p < pisos; p++) { const y0 = pb + p * hp;
        L.corn.add([cx, y0 + .02, z + sgn * .14], [0, 0, 0], [w, .18, .28]);
        if (corrido && p > 0) { L.losa.add([cx, y0 + .08, z + sgn * .55], [0, 0, 0], [w - .4, .16, 1.1]); L.reja.add([cx, y0 + .62, z + sgn * 1.08], [0, dir > 0 ? 0 : Math.PI, 0], [w - .5, 1.0, 1]); }
        for (let i = 0; i < nv; i++) { const wx = x + paso * (i + .5), wy = y0 + 1.45;
          const lit = rr() < mo.ventanas; (lit ? L.luz : L.vid).add([wx, wy, z + sgn * .02], [0, 0, 0], [1.15, 2.25, 1]);
          L.marco.add([wx, wy + 1.22, z + sgn * .1], [0, 0, 0], [1.45, .16, .22]); L.marco.add([wx - .64, wy, z + sgn * .07], [0, 0, 0], [.12, 2.4, .12]); L.marco.add([wx + .64, wy, z + sgn * .07], [0, 0, 0], [.12, 2.4, .12]);
          if (rr() < .4) L.pers.add([wx + (rr() < .5 ? -.92 : .92), wy, z + sgn * .12], [0, (rr() - .5) * .6, 0], [.6, 2.3, 1]);
          if (!corrido && p > 0 && rr() < .7) { L.losa.add([wx, y0 + .08, z + sgn * .38], [0, 0, 0], [1.75, .14, .78]); L.reja.add([wx, y0 + .6, z + sgn * .76], [0, dir > 0 ? 0 : Math.PI, 0], [1.7, 1.0, 1]);
            L.reja.add([wx - .86, y0 + .6, z + sgn * .38], [0, Math.PI / 2, 0], [.75, 1.0, 1]); L.reja.add([wx + .86, y0 + .6, z + sgn * .38], [0, Math.PI / 2, 0], [.75, 1.0, 1]); } } }
      L.corn.add([cx, H - .1, z + sgn * .3], [0, 0, 0], [w + .3, .45, .7]);
      if (rr() < .5) { const m = new THREE.Mesh(new THREE.BoxGeometry(w - .2, 2.4, 3), mat({color: '#3c4048', roughness: .6, metalness: .3})); m.position.set(cx, H + 1.0, z - sgn * 1.2); m.rotation.x = -sgn * .5; m.castShadow = true; g.add(m);
        for (let i = 0; i < nv; i += 2) L.ojo.add([x + paso * (i + .5), H + 1.2, z + sgn * .02], [Math.PI / 2, 0, 0]); }
      // planta baja: local con vidriera y toldo, o persiana metálica, o puerta de madera
      const tipo = rr(); const lw = w * .72;
      if (tipo < (opt.momento === 'noche' ? .22 : .55)) { L.vidPB.add([cx, 1.9, z + sgn * .1], [0, 0, 0], [lw, 2.7, 1]); L.marco.add([cx, 3.3, z + sgn * .14], [0, 0, 0], [lw + .3, .2, .2]);
        if (rr() < .8) { const cols = [['#b8332e', '#f2ece0'], ['#2e5d8a', '#f2ece0'], ['#2f6b4a', '#ece6d6'], ['#7a2e48', '#efe6dc']][Math.floor(rr() * 4)];
          const t = new THREE.Mesh(new THREE.PlaneGeometry(lw + .4, 1.6), mat({map: T.toldo(...cols), side: THREE.DoubleSide, roughness: .9})); t.position.set(cx, 3.55, z + sgn * .75); t.rotation.x = sgn * -1.05; t.castShadow = true; g.add(t); } }
      else if (tipo < .8) L.metal.add([cx, 1.8, z + sgn * .1], [0, 0, 0], [lw, 3.2, 1]);
      else { const p = new THREE.Mesh(new THREE.BoxGeometry(1.8, 3.2, .12), mat({color: '#4a2f1d', roughness: .55})); p.position.set(cx + w * .2, 1.6, z + sgn * .06); g.add(p); L.vid.add([cx - w * .18, 1.9, z + sgn * .06], [0, 0, 0], [w * .3, 2.2, 1]); }
      x += w + .02;
    }
    for (const k in L) { if (Array.isArray(L[k])) continue; const m = L[k].mesh(k !== 'reja' && k !== 'vid' && k !== 'luz' && k !== 'vidPB'); if (m) g.add(m); }
    return g;
  }

  // ----- piezas de calle -----
  function platano(px, pz, sem) { const g = new THREE.Group(); const rr = rng(sem); const tronco = mat({color: '#8f8a74', roughness: .9});
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(.16, .24, 4.8, 10), tronco); tr.position.y = 2.4; tr.castShadow = true; g.add(tr);
    for (let i = 0; i < 9; i++) { const c = new THREE.Mesh(new THREE.IcosahedronGeometry(1.2 + rr() * .9, 1), mat({color: mix('#4f6f2f', '#7a8f3a', rr()), roughness: .95, flatShading: true}));
      c.position.set((rr() - .5) * 3.4, 5.4 + rr() * 2.2, (rr() - .5) * 2.6); c.castShadow = true; c.receiveShadow = true; g.add(c); }
    g.position.set(px, 0, pz); return g; }
  function farola(px, pz, encendida) { const g = new THREE.Group();
    if (MOD[CALLE.farol]) { g.add(instancia(MOD[CALLE.farol], {rot: Math.PI / 2, alto: 4.9}));
      if (encendida) { const s = new THREE.Sprite(new THREE.SpriteMaterial({map: T.brillo(), color: '#ffb766', transparent: true, opacity: opt.momento === 'noche' ? .95 : .5, depthWrite: false, blending: THREE.AdditiveBlending, fog: false})); s.scale.set(2.6, 2.6, 1); s.position.set(0, 4.55, .2); g.add(s); }
      if (encendida && opt.momento === 'noche') { const pl = new THREE.PointLight('#ffa64d', 15, 10, 1.9); pl.position.set(0, 4.3, .4); g.add(pl); }
      g.position.set(px, 0, pz); return g; }
    const p = new THREE.Mesh(new THREE.CylinderGeometry(.07, .11, 4.6, 10), mHierro); p.position.y = 2.3; g.add(p);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(.22, .3, .25, 12), mHierro); b.position.y = .12; g.add(b);
    const f = new THREE.Mesh(new THREE.SphereGeometry(.3, 16, 12), new THREE.MeshStandardMaterial({color: '#fff7e6', emissive: '#ffd79a', emissiveIntensity: encendida ? 2.6 : .4, roughness: .3})); f.position.y = 4.75; g.add(f);
    const c = new THREE.Mesh(new THREE.ConeGeometry(.36, .3, 12), mHierro); c.position.y = 5.08; g.add(c);
    if (encendida) { const s = new THREE.Sprite(new THREE.SpriteMaterial({map: T.brillo(), color: '#ffcf8a', transparent: true, opacity: .75, depthWrite: false, blending: THREE.AdditiveBlending, fog: false})); s.scale.set(3.2, 3.2, 1); s.position.y = 4.75; g.add(s); }
    if (encendida && opt.momento === 'noche') { const pl = new THREE.PointLight('#ffc27a', 22, 16, 1.4); pl.position.y = 4.5; g.add(pl); }
    g.position.set(px, 0, pz); return g; }
  function colectivo(colorA, colorB) { const g = new THREE.Group(); const cuerpo = new THREE.Mesh(new RoundedBoxGeometry(11.5, 3.0, 2.55, 4, .32), mat({color: colorA, roughness: .35, metalness: .2}));
    cuerpo.position.y = 1.85; cuerpo.castShadow = true; g.add(cuerpo); const franja = new THREE.Mesh(new THREE.BoxGeometry(11.6, .5, 2.6), mat({color: colorB, roughness: .4})); franja.position.y = 1.0; g.add(franja);
    const vid = new THREE.Mesh(new THREE.BoxGeometry(10.2, 1.1, 2.62), mVidrio); vid.position.set(-.3, 2.45, 0); g.add(vid);
    const par = new THREE.Mesh(new THREE.BoxGeometry(.1, 1.7, 2.3), mVidrio); par.position.set(5.76, 2.2, 0); g.add(par);
    for (const x of [-3.6, 3.7]) for (const z of [-1.2, 1.2]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.52, .52, .36, 20), mat({color: '#151515', roughness: .8})); r.rotation.x = Math.PI / 2; r.position.set(x, .52, z); g.add(r); }
    return g; }
  mundo.colectivo = colectivo;

  // ----- set CALLE (origen): vereda z 0..3.4, calle 3.4..13, vereda de enfrente 13..16.4 -----
  function setCalle() { const g = new THREE.Group(); const sem = hash(opt.semilla || 'c');
    g.add(filaFachadas(-60, 60, 0, 1, sem)); g.add(filaFachadas(-60, 60, 16.4, -1, sem + 7));
    const ver = new THREE.Mesh(new THREE.BoxGeometry(120, .16, 3.4), mat({map: T.baldosa(), roughness: .85})); ver.position.set(0, .08, 1.7); ver.receiveShadow = true; g.add(ver);
    const ver2 = ver.clone(); ver2.position.z = 14.7; g.add(ver2);
    const cordon = new THREE.Mesh(new THREE.BoxGeometry(120, .17, .18), mat({color: '#d8d2c4', roughness: .8})); cordon.position.set(0, .085, 3.4); g.add(cordon); const c2 = cordon.clone(); c2.position.z = 13; g.add(c2);
    const as = new THREE.Mesh(new THREE.PlaneGeometry(120, 9.6), mat({map: T.asfalto(), roughness: .9})); as.rotation.x = -Math.PI / 2; as.position.set(0, 0, 8.2); as.receiveShadow = true; g.add(as);
    const cebra = new Lote(new THREE.PlaneGeometry(.55, 3.0), mat({color: '#e9e6dc', roughness: .7})); for (let i = 0; i < 9; i++) cebra.add([14 + i * 1.0, .01, 8.2], [-Math.PI / 2, 0, Math.PI / 2]); g.add(cebra.mesh(false));
    const lin = new Lote(new THREE.PlaneGeometry(3, .14), mat({color: '#e8e2d2', roughness: .7})); for (let x = -58; x < 58; x += 6) lin.add([x, .012, 8.2], [-Math.PI / 2, 0, 0]); g.add(lin.mesh(false));
    const rr = rng(sem + 3); const cant = CALLE.canteros.filter(n => MOD[n]);
    if (cant.length) { for (let x = -50; x < 52; x += 7 + rr() * 4) { if (Math.abs(x) > 2.5) g.add(instancia(MOD[cant[Math.floor(rr() * cant.length)]], {x, z: .55, rot: (rr() - .5) * .3, alto: .55 + rr() * .35})); } }
    else for (let x = -54; x < 56; x += 9 + rr() * 3) { if (Math.abs(x) > 2.5) g.add(platano(x, 2.75, sem + Math.round(x * 10))); }
    for (let x = -40; x < 44; x += 22) g.add(farola(x + 4.5, 3.0, opt.momento !== 'dia'));
    if (!cant.length) for (let x = -36; x < 44; x += 16) g.add(platano(x + 2, 13.8, sem + Math.round(x * 7)));
    else for (let x = -40; x < 44; x += 22) g.add(farola(x + 15.5, 13.4, opt.momento !== 'dia'));
    const bus = colectivo(['#d8402f', '#2f6db8', '#f0b429', '#2f8a5a'][sem % 4], '#f5f1e6'); bus.position.set(-80, 0, 6.2); g.add(bus);
    mundo.animables.push(t => { const ciclo = 9; const k = ((t + 3) % ciclo) / ciclo; bus.position.x = -70 + k * 140; });
    // autos estacionados
    for (const x of [-14, 9, 22]) { const a = autoSimple(['#c9c9c9', '#2c3e55', '#7a1f24', '#e8e3d8'][Math.abs(x) % 4]); a.position.set(x, 0, 4.6); g.add(a); }
    S.add(g); return g; }

  function autoSimple(col) { const g = new THREE.Group(); const pint = new THREE.MeshPhysicalMaterial({color: col, roughness: .25, metalness: .4, clearcoat: 1, clearcoatRoughness: .08});
    const b = new THREE.Mesh(new RoundedBoxGeometry(4.3, .8, 1.8, 4, .3), pint); b.position.y = .72; b.castShadow = true; g.add(b);
    const c = new THREE.Mesh(new RoundedBoxGeometry(2.3, .7, 1.62, 4, .3), pint); c.position.set(-.25, 1.38, 0); c.castShadow = true; g.add(c);
    const v = new THREE.Mesh(new RoundedBoxGeometry(2.1, .5, 1.66, 3, .2), mVidrio); v.position.set(-.25, 1.42, 0); g.add(v);
    for (const x of [-1.35, 1.35]) for (const z of [-.86, .86]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.36, .36, .26, 20), mat({color: '#121212'})); r.rotation.x = Math.PI / 2; r.position.set(x, .36, z); g.add(r);
      const l = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, .27, 16), mat({color: '#b9bcc2', metalness: .9, roughness: .25})); l.rotation.x = Math.PI / 2; l.position.set(x, .36, z); g.add(l); }
    for (const z of [-.6, .6]) { const f = new THREE.Mesh(new THREE.BoxGeometry(.05, .14, .34), new THREE.MeshStandardMaterial({color: '#fff', emissive: '#fff4d6', emissiveIntensity: .8})); f.position.set(2.16, .85, z); g.add(f); }
    return g; }
  mundo.autoSimple = autoSimple;
  // auto 0 km de exhibición (11/12): carrocería por perfil extruido con laca brillante, vidrios oscuros, llantas
  // de aleación, faros LED y plataforma giratoria con aro de luz. Sin marcas ni patentes.
  function auto0km(col, aro) { const g = new THREE.Group(); const pint = new THREE.MeshPhysicalMaterial({color: col, roughness: .18, metalness: .55, clearcoat: 1, clearcoatRoughness: .04});
    const perfil = (pts, prof, m, bev = .07) => { const sh = new THREE.Shape(); pts.forEach(([x, y], i) => i ? sh.lineTo(x, y) : sh.moveTo(x, y));
      const geo = new THREE.ExtrudeGeometry(sh, {depth: prof, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 4, curveSegments: 12}); geo.translate(0, 0, -prof / 2);
      const me = new THREE.Mesh(geo, m); me.castShadow = me.receiveShadow = true; g.add(me); return me; };
    perfil([[2.18, .34], [2.24, .6], [2.02, .8], [.95, .98], [-1.82, 1.0], [-2.16, .92], [-2.2, .36]], 1.62, pint, .1);
    perfil([[.92, .99], [.3, 1.33], [-1.02, 1.32], [-1.8, 1.0]], 1.44, new THREE.MeshPhysicalMaterial({color: '#141b24', roughness: .05, metalness: .8, clearcoat: 1}), .05);
    const techo = new THREE.Mesh(new RoundedBoxGeometry(1.36, .07, 1.5, 3, .03), pint); techo.position.set(-.36, 1.37, 0); g.add(techo);
    const pilar = new THREE.Mesh(new THREE.BoxGeometry(.09, .36, 1.52), pint); pilar.position.set(-.3, 1.16, 0); g.add(pilar);
    const negro = mat({color: '#0c0e12', roughness: .4}); const cromo = mat({color: '#d7dbe0', metalness: 1, roughness: .15});
    const grilla = new THREE.Mesh(new THREE.BoxGeometry(.06, .16, 1.0), negro); grilla.position.set(2.27, .5, 0); g.add(grilla);
    const led = (x, y, w, c, e) => { const b = new THREE.Mesh(new THREE.BoxGeometry(.05, .05, w), new THREE.MeshStandardMaterial({color: c, emissive: e, emissiveIntensity: 2.2})); b.position.set(x, y, 0); g.add(b); };
    for (const z of [-.6, .6]) { const f = new THREE.Mesh(new THREE.BoxGeometry(.06, .07, .36), new THREE.MeshStandardMaterial({color: '#fff', emissive: '#eaf4ff', emissiveIntensity: 2.5})); f.position.set(2.22, .7, z); g.add(f); }
    led(-2.21, .84, 1.45, '#ff3b30', '#ff2a20');
    for (const z of [-.86, .86]) { const esp = new THREE.Mesh(new RoundedBoxGeometry(.18, .1, .12, 2, .03), pint); esp.position.set(.75, 1.02, z); g.add(esp);
      const zoc = new THREE.Mesh(new THREE.BoxGeometry(3.2, .1, .02), negro); zoc.position.set(0, .4, z * .96); g.add(zoc); }
    for (const x of [-1.38, 1.38]) for (const z of [-.8, .8]) { const r = new THREE.Group(); r.position.set(x, .37, z); g.add(r);
      const goma = new THREE.Mesh(new THREE.CylinderGeometry(.37, .37, .24, 28), mat({color: '#111214', roughness: .85})); goma.rotation.x = Math.PI / 2; r.add(goma);
      const llanta = new THREE.Mesh(new THREE.CylinderGeometry(.25, .25, .25, 24), cromo); llanta.rotation.x = Math.PI / 2; r.add(llanta);
      for (let k = 0; k < 5; k++) { const ra = new THREE.Mesh(new THREE.BoxGeometry(.05, .4, .02), mat({color: '#2b2f36', metalness: .6, roughness: .3})); ra.rotation.z = k * Math.PI * 2 / 5; ra.position.z = z > 0 ? .13 : -.13; r.add(ra); }
      const arco = new THREE.Mesh(new THREE.TorusGeometry(.43, .05, 8, 24, Math.PI), negro); arco.position.set(x, .37, z * 1.01); g.add(arco); }
    // plataforma de exhibición con aro de luz
    const base = new THREE.Group(); const disco = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 3.0, .14, 72), mat({color: '#1a1f29', roughness: .22, metalness: .3})); disco.position.y = .07; disco.receiveShadow = true; base.add(disco);
    const anillo = new THREE.Mesh(new THREE.TorusGeometry(2.95, .03, 8, 96), new THREE.MeshStandardMaterial({color: aro, emissive: aro, emissiveIntensity: 3})); anillo.rotation.x = Math.PI / 2; anillo.position.y = .14; base.add(anillo);
    const todo = new THREE.Group(); g.position.y = .14; todo.add(base); todo.add(g); return todo; }

  // ----- set INTERIOR (x = 200): ambiente porteño con ventanal a la calle -----
  function setInterior(variante) { const g = new THREE.Group(); const X = 200; const cfg = {
      oficina: {pared: '#d9cfbf', piso: 'parquet'}, casa: {pared: '#e3d5bd', piso: 'parquet'}, clinica: {pared: '#d4e4dc', piso: 'claro'}, local: {pared: '#e8dcc6', piso: 'claro'}, taller: {pared: '#cfd6dd', piso: 'brillo'}}[variante] || {pared: '#d9cfbf', piso: 'parquet'};
    const piso = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), cfg.piso === 'parquet' ? mat({map: T.parquet(), roughness: .55}) : cfg.piso === 'brillo' ? mat({color: '#9aa2ac', roughness: .15, metalness: .2}) : mat({color: '#e6e1d8', roughness: .35}));
    piso.rotation.x = -Math.PI / 2; piso.position.set(X, 0, 0); piso.receiveShadow = true; g.add(piso);
    const mp = mat({map: T.pared(cfg.pared, '#4a3a2c', variante !== 'taller'), roughness: .95});
    // pared del fondo con ventanal (cuatro paños alrededor del hueco)
    const z0 = -3.2, Hh = 3.6; const hueco = {x0: X - 1.9, x1: X + 1.9, y0: .55, y1: 3.0};
    const paño = (w, h, x, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, .25), mp); m.position.set(x, y, z0); m.receiveShadow = true; m.castShadow = true; g.add(m); };
    paño(hueco.x0 - (X - 7), Hh, (X - 7 + hueco.x0) / 2, Hh / 2); paño(X + 7 - hueco.x1, Hh, (hueco.x1 + X + 7) / 2, Hh / 2);
    paño(hueco.x1 - hueco.x0, hueco.y0, X, hueco.y0 / 2); paño(hueco.x1 - hueco.x0, Hh - hueco.y1, X, (Hh + hueco.y1) / 2);
    for (const s of [-1, 1]) { const lat = new THREE.Mesh(new THREE.BoxGeometry(.25, Hh, 12), mp); lat.position.set(X + s * 6.2, Hh / 2, 2.6); lat.receiveShadow = true; g.add(lat); }
    const techo = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), mat({color: '#efeae0'})); techo.rotation.x = Math.PI / 2; techo.position.set(X, Hh, 0); g.add(techo);
    // marco y hojas de la ventana francesa + balcón con reja afuera
    const mm = mat({color: '#f4efe4', roughness: .5}); for (const x of [hueco.x0, X, hueco.x1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(.12, hueco.y1 - hueco.y0, .18), mm); m.position.set(x, (hueco.y0 + hueco.y1) / 2, z0 + .05); g.add(m); }
    for (const y of [hueco.y0, hueco.y1, 1.9]) { const m = new THREE.Mesh(new THREE.BoxGeometry(hueco.x1 - hueco.x0, .1, .16), mm); m.position.set(X, y, z0 + .05); g.add(m); }
    const rj = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.0), mReja); rj.position.set(X, hueco.y0 + .5, z0 - .9); g.add(rj);
    const losa = new THREE.Mesh(new THREE.BoxGeometry(4.2, .15, 1.0), mat({color: '#cfc7b8'})); losa.position.set(X, hueco.y0 - .1, z0 - .55); g.add(losa);
    // la calle de enfrente, vista por la ventana
    const afuera = filaFachadas(X - 30, X + 30, -15, 1, hash(opt.semilla || 'i') + 2); g.add(afuera);
    const calleAf = new THREE.Mesh(new THREE.PlaneGeometry(60, 14), mat({map: T.asfalto(), roughness: .9})); calleAf.rotation.x = -Math.PI / 2; calleAf.position.set(X, -9, -8); g.add(calleAf);
    afuera.position.y = -9; if (!Object.keys(MOD).length) for (let x = -24; x < 26; x += 8) { const p = platano(X + x, -12.5, x * 13); p.position.y = -9; g.add(p); }
    else for (let x = -24; x < 26; x += 12) { const f = farola(X + x, -13.2, opt.momento !== 'dia'); f.position.y = -9; g.add(f); }
    // muebles según el lugar
    const madera = mat({color: '#7a5235', roughness: .6}); const blanco = mat({color: '#f1ede4', roughness: .6});
    const caja = (w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(.04, w / 4, h / 4, d / 4)), m); b.position.set(X + x, y, z); b.castShadow = b.receiveShadow = true; g.add(b); return b; };
    const planta = (x, z, s = 1) => { const m = caja(.5 * s, .55 * s, .5 * s, x, .28 * s, z, mat({color: '#b86a45', roughness: .8})); const rr = rng(hash('pl' + x));
      for (let i = 0; i < 7; i++) { const h = new THREE.Mesh(new THREE.SphereGeometry(.32 * s, 10, 8), mat({color: mix('#2f6b3a', '#5a8f3e', rr()), roughness: .9})); h.scale.set(.6, 1.4, .3); h.position.set(X + x + (rr() - .5) * .5 * s, (.9 + rr() * .7) * s, z + (rr() - .5) * .4 * s); h.rotation.z = (rr() - .5) * 1.2; h.castShadow = true; g.add(h); } return m; };
    const lampara = (x, y, z) => { const c = new THREE.Mesh(new THREE.ConeGeometry(.42, .38, 24, 1, true), mat({color: '#2a2a2a', side: THREE.DoubleSide})); c.position.set(X + x, y, z); g.add(c);
      const b = new THREE.Mesh(new THREE.SphereGeometry(.12, 12, 8), new THREE.MeshStandardMaterial({color: '#fff', emissive: '#ffd9a0', emissiveIntensity: 3})); b.position.set(X + x, y - .12, z); g.add(b);
      const pl = new THREE.PointLight('#ffcf8f', 6, 7, 1.6); pl.position.set(X + x, y - .3, z); g.add(pl); const cab = new THREE.Mesh(new THREE.CylinderGeometry(.01, .01, Hh - y, 4), mHierro); cab.position.set(X + x, (Hh + y) / 2, z); g.add(cab); };
    const util = (UTILERIA[variante] || UTILERIA.casa).filter(([n]) => MOD[n]);
    if (util.length) { for (const [n, o] of util) g.add(instancia(MOD[n], {...o, x: X + o.x}));
      if (variante === 'local') { piso.material = mat({color: '#a99a84', roughness: .5}); const mad2 = mat({color: '#5e4330', roughness: .55}); caja(2.8, 1.0, .85, .2, .5, -1.95, mad2); caja(2.9, .06, .95, .2, 1.03, -1.95, mat({color: '#cfc3ab', roughness: .35}));
        // aberturas de aluminio apoyadas contra la pared (el rubro del local), sin carteles
        const alu = mat({color: '#c3c8cf', metalness: .8, roughness: .3}); const vid = new THREE.MeshPhysicalMaterial({color: '#bcd6e6', roughness: .05, metalness: .1, transmission: .6, transparent: true, opacity: .55});
        for (const [x, w, h, inc] of [[4.85, .95, 1.55, .13], [5.35, .8, 1.3, .18], [-1.55, .7, 1.2, .16]]) { const ab = new THREE.Group(); ab.position.set(X + x, 0, z0 + .28 + Math.sin(inc) * h * .5); ab.rotation.x = -inc;
          for (const [bw, bh, bx, by] of [[w, .05, 0, h], [w, .05, 0, .03], [.05, h, -w / 2, h / 2], [.05, h, w / 2, h / 2], [.04, h, 0, h / 2]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, .05), alu); b.position.set(bx, by, 0); b.castShadow = true; ab.add(b); }
          const vv = new THREE.Mesh(new THREE.PlaneGeometry(w - .06, h - .06), vid); vv.position.set(0, h / 2, 0); ab.add(vv); g.add(ab); } }
      if (variante === 'taller') { piso.material = mat({color: '#454b55', roughness: .16, metalness: .3});
        const a = auto0km(M.apoyo || '#0E4EB2', M.acc); a.position.set(X - .5, 0, -1.25); a.rotation.y = .42; g.add(a);
        for (const x of [-2.6, 0, 2.6]) { const tira = new THREE.Mesh(new THREE.BoxGeometry(1.8, .04, .14), new THREE.MeshStandardMaterial({color: '#fff', emissive: '#f4f8ff', emissiveIntensity: 2.4})); tira.position.set(X + x, Hh - .03, -.6); g.add(tira); }
        for (const x of [-3, 0, 3]) { const sp = new THREE.SpotLight('#ffffff', 40, 12, .5, .6, 1.4); sp.position.set(X + x, 3.4, -.5); sp.target.position.set(X + x, 0, -1.5); g.add(sp); g.add(sp.target); } }
      if (variante !== 'local' && variante !== 'taller') lampara(0, 2.75, -.2);
      // cuadro de pared hecho por código (lienzo con los colores de la marca)
      { const cx = variante === 'local' ? 4.55 : variante === 'taller' ? -3.4 : 3.4; caja(1.0, .74, .05, cx, variante === 'local' ? 2.15 : 1.75, z0 + .16, mat({color: '#c9b48a', roughness: .5})); caja(.86, .6, .02, cx, variante === 'local' ? 2.15 : 1.75, z0 + .2, mat({color: sh(M.apoyo, .15), roughness: .8})); caja(.5, .3, .025, cx + .12, variante === 'local' ? 2.08 : 1.68, z0 + .21, mat({color: M.acc, roughness: .7})); }
      const lz = new THREE.PointLight(opt.momento === 'noche' ? '#ffb36b' : '#ffe2b8', opt.momento === 'noche' ? 9 : 5, 9, 1.6); lz.position.set(X - .5, 2.4, -.8); g.add(lz);
      S.add(g); return g; }
    if (variante === 'oficina' || variante === 'casa' || !variante) {
      for (const s of [-1, 1]) { caja(.4, 2.6, 1.6, s * 5.7, 1.3, -1.2, madera); for (let k = 0; k < 4; k++) { caja(.38, .04, 1.5, s * 5.55, .4 + k * .62, -1.2, madera);
        const rr = rng(k * 7 + s); for (let j = 0; j < 9; j++) caja(.28, .42 + rr() * .08, .1, s * 5.5, .64 + k * .62, -1.85 + j * .15, mat({color: ['#2f4f7a', '#7a2f2f', '#2f6a4a', '#c9a24a', '#e8e2d6'][Math.floor(rr() * 5)], roughness: .7})); } }
      planta(-3.0, -2.6, 1.2); planta(3.4, -2.6, .9); lampara(0, 2.75, -.2);
      const cuadro = caja(1.1, .8, .05, -3.6, 2.2, z0 + .16, mat({color: '#c9b48a'})); const lienzo = caja(.9, .6, .02, -3.6, 2.2, z0 + .2, mat({color: variante === 'casa' ? '#7aa0b8' : '#efe9da'}));
    }
    if (variante === 'clinica') { for (let i = 0; i < 5; i++) { caja(.55, .08, .55, -3.6 + i * .7, .48, -2.4, mat({color: '#3f7f6f'})); caja(.55, .6, .08, -3.6 + i * .7, .8, -2.7, mat({color: '#3f7f6f'})); }
      caja(1.0, 1.0, .06, 3.4, 2.2, z0 + .16, blanco); caja(.22, .7, .03, 3.4, 2.2, z0 + .2, mat({color: '#3aa07a', emissive: '#3aa07a', emissiveIntensity: .5})); caja(.7, .22, .03, 3.4, 2.2, z0 + .2, mat({color: '#3aa07a', emissive: '#3aa07a', emissiveIntensity: .5})); planta(-4.6, -2.6, 1); lampara(0, 2.9, 0); }
    if (variante === 'local') { caja(3.6, 1.05, .9, 0, .52, -1.9, madera); caja(3.7, .06, 1.0, 0, 1.06, -1.9, mat({color: '#d9cdb5', roughness: .4}));
      for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { caja(1.6, .05, .5, s * 4.3, .5 + k * .6, -2.8, madera); const rr = rng(k * 5 + s * 3); for (let j = 0; j < 5; j++) caja(.22, .3 + rr() * .15, .3, s * 4.3 - .6 + j * .3, .7 + k * .6, -2.8, mat({color: ['#e05a3a', '#f0b429', '#3a86c8', '#4aa86a', '#e8e2d6'][Math.floor(rr() * 5)], roughness: .5})); }
      lampara(-1.3, 2.8, -.8); lampara(1.3, 2.8, -.8); }
    if (variante === 'taller') { const a = autoSimple(M.acc2 || '#2c5aa0'); a.position.set(X - .6, 0, -1.6); a.rotation.y = .35; g.add(a); for (const x of [-3, 0, 3]) { const sp = new THREE.SpotLight('#ffffff', 40, 12, .5, .6, 1.4); sp.position.set(X + x, 3.4, -.5); sp.target.position.set(X + x, 0, -1.5); g.add(sp); g.add(sp.target); } }
    S.add(g); return g; }

  // ----- set ESTUDIO (x = -300): producto con luz dramática -----
  function setEstudio() { const g = new THREE.Group(); const X = -300;
    const fondo = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 16, 48, 1, true, Math.PI * .65, Math.PI * .7), new THREE.MeshStandardMaterial({map: T.fondoEstudio(sh(M.fondo, -.2), sh(M.base, .12)), side: THREE.BackSide, roughness: 1}));
    fondo.position.set(X, 7, 4); fondo.rotation.y = Math.PI; g.add(fondo);
    const piso = new THREE.Mesh(new THREE.CircleGeometry(16, 48), mat({color: sh(M.base, -.15), roughness: .25, metalness: .1})); piso.rotation.x = -Math.PI / 2; piso.position.set(X, 0, 0); piso.receiveShadow = true; g.add(piso);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.7, .8, 48), mat({color: sh(M.base, .05), roughness: .35})); ped.position.set(X, .4, 0); ped.receiveShadow = ped.castShadow = true; g.add(ped);
    const rr = rng(5); const bok = []; for (let i = 0; i < 26; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({map: T.brillo(), color: i % 3 ? M.acc : M.acc2, transparent: true, opacity: .18 + rr() * .25, depthWrite: false, blending: THREE.AdditiveBlending, fog: false}));
      const sc = .6 + rr() * 1.8; s.scale.set(sc, sc, 1); s.position.set(X + (rr() - .5) * 18, 1 + rr() * 9, -6 - rr() * 5); g.add(s); bok.push([s, rr() * 6]); }
    mundo.animables.push(t => bok.forEach(([s, f]) => { s.position.y += Math.sin(t * .6 + f) * .002; }));
    const sp = new THREE.SpotLight('#fff4e4', 90, 30, .42, .7, 1.2); sp.position.set(X - 3, 9, 6); sp.target.position.set(X, .8, 0); sp.castShadow = true; sp.shadow.mapSize.set(1024, 1024); g.add(sp); g.add(sp.target);
    const sp2 = new THREE.SpotLight(M.acc, 70, 30, .5, .8, 1.2); sp2.position.set(X + 6, 5, -5); sp2.target.position.set(X, 1, 0); g.add(sp2); g.add(sp2.target);
    S.add(g); return g; }

  mundo.sets.calle = setCalle();
  mundo.sets.interior = setInterior(opt.interior);
  mundo.sets.estudio = setEstudio();
  mundo.actualizar = t => mundo.animables.forEach(f => f(t));
  // apuntar el sol y las luces de retrato a un sujeto
  mundo.iluminar = (p, haciaCam, estudio = false) => {
    const tgt = V(p.x, p.y + 1.6, p.z); sol.target.position.copy(tgt); sol.position.set(p.x + mo.solP[0], mo.solP[1], p.z + mo.solP[2]); sol.intensity = estudio ? .4 : mo.solI;
    const dx = haciaCam.x - p.x, dz = haciaCam.z - p.z; const L = Math.hypot(dx, dz) || 1; const ux = dx / L, uz = dz / L;
    key.position.set(p.x + ux * 6 - uz * 4, p.y + 5, p.z + uz * 6 + ux * 4); key.target.position.copy(tgt);
    rim.position.set(p.x - ux * 6 + uz * 3, p.y + 4, p.z - uz * 6 - ux * 3); rim.target.position.copy(tgt);
    fill.position.set(p.x + ux * 5 + uz * 5, p.y + 2, p.z + uz * 5 - ux * 5); fill.target.position.copy(tgt);
  };
  return mundo;
}
