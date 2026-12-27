// Las piezas repetidas se dibujan por lote. Cada figura conserva sus propios recursos.
const PI = Math.PI
const TAU = 2 * PI

function taller(T) {
  const grupo = new T.Group()
  const lotes = new Map()
  const geometrias = new Map()
  const material = (color, metalness, roughness) =>
    new T.MeshStandardMaterial({ color, metalness, roughness, envMapIntensity: 1.15 })

  function forma(clave, crear) {
    if (!geometrias.has(clave)) geometrias.set(clave, crear())
    return geometrias.get(clave)
  }

  function eje(x, y, z, rx = 0, ry = 0, rz = 0, padre) {
    const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz))
    m.setPosition(x, y, z)
    return padre ? m.premultiply(padre) : m
  }

  function pieza(geo, mat, centro, x = 1, y = 1, z = 1) {
    const clave = geo.uuid + mat.uuid
    if (!lotes.has(clave)) lotes.set(clave, { geo, mat, matrices: [] })
    lotes.get(clave).matrices.push(centro.clone().scale(new T.Vector3(x, y, z)))
  }

  function caja(mat, centro, x, y, z) {
    pieza(forma('caja', () => new T.BoxGeometry()), mat, centro, x, y, z)
  }

  function cilindro(mat, centro, radio, alto, n = 32) {
    pieza(forma('cil' + n, () => new T.CylinderGeometry(1, 1, 1, n)), mat, centro, radio, alto, radio)
  }

  function bola(mat, centro, r, h = r, p = r) {
    pieza(forma('bola', () => new T.SphereGeometry(1, 18, 12)), mat, centro, r, h, p)
  }

  function aro(mat, centro, r, tubo, lados = 64, arco = TAU) {
    const id = ['aro', r, tubo, lados, arco].join('/')
    pieza(forma(id, () => new T.TorusGeometry(r, tubo, 7, lados, arco)), mat, centro)
  }

  function torneado(mat, centro, perfil, n = 64) {
    pieza(new T.LatheGeometry(perfil.map(([r, y]) => new T.Vector2(r, y)), n), mat, centro)
  }

  function relieve(trazo, fondo, bisel) {
    return new T.ExtrudeGeometry(trazo, {
      depth: fondo, bevelSegments: 3, bevelThickness: bisel,
      bevelSize: bisel, steps: 1, curveSegments: 12,
    })
  }

  function listo() {
    for (const { geo, mat, matrices } of lotes.values()) {
      const m = matrices.length === 1 ? new T.Mesh(geo, mat) : new T.InstancedMesh(geo, mat, matrices.length)
      if (matrices.length === 1) matrices[0].decompose(m.position, m.quaternion, m.scale)
      else matrices.forEach((v, i) => m.setMatrixAt(i, v))
      m.castShadow = m.receiveShadow = true
      grupo.add(m)
    }
    return grupo
  }
  return { material, eje, pieza, caja, cilindro, bola, aro, torneado, relieve, listo }
}

// Grano determinista generado una sola vez por acabado, sin imágenes externas.
function grano(T, acabado, fuerza) {
  const datos = new Uint8Array(128 * 128)
  let estado = 38
  for (let i = 0; i < datos.length; i++) {
    estado = (Math.imul(1664525, estado) + 1013904223) >>> 0
    datos[i] = estado >>> 24
  }
  const mapa = new T.DataTexture(datos, 128, 128, T.RedFormat)
  mapa.wrapS = mapa.wrapT = T.RepeatWrapping
  mapa.minFilter = T.LinearMipmapLinearFilter
  mapa.magFilter = T.LinearFilter
  mapa.generateMipmaps = true
  mapa.repeat.set(2, 1)
  mapa.needsUpdate = true
  acabado.bumpMap = mapa
  acabado.bumpScale = fuerza
  return acabado
}

export function justicia(T) {
  const { material, eje, pieza, caja, cilindro, bola, aro, torneado, relieve, listo } = taller(T)
  const oro = material(0xf2bd69, .88, .22)
  const bronce = material(0xb27538, .83, .33)
  const patina = material(0x58311e, .75, .47)
  const marfil = material(0xe6c89e, .12, .64)
  const lomo = grano(T, material(0x102947, .12, .46), .035)
  const tinta = grano(T, material(0x091830, .1, .5), .035)
  const base = material(0x15212f, .43, .21)
  const esmalte = material(0x0c4267, .55, .15)
  const horizontal = PI / 2

  // Tomos cosidos con nervios, decoración en pan de oro y corte de hojas estratificado.
  function tomo(y, ancho, alto, fondo, giro, cuero, x) {
    const centro = eje(x, y, 0, 0, giro)
    const al = (x, y, z, rz = 0) => eje(x, y, z, 0, 0, rz, centro)
    const frente = fondo / 2 - .045
    const r = alto * .466
    caja(marfil, centro, ancho - .092, alto - .062, fondo - .09)
    for (let i = -3; i <= 3; i++) {
      caja(i % 3 ? marfil : bronce, al(0, (alto - .064) * i / 8, 0), ancho - .088, .004, fondo - .086)
    }
    for (const s of [-1, 1]) {
      caja(cuero, al(0, s * (alto / 2 - .017), 0), ancho, .034, fondo)
      caja(oro, al(0, s * (alto / 2 - .015), 0), ancho + .003, .005, fondo + .004)
      for (const d of [-1, 1]) {
        caja(oro, al(s * (ancho / 2 - .064), alto / 2, d * (fondo / 2 - .035)), .13, .005, .07)
      }
      caja(oro, al(s * (ancho / 2 - .11), alto / 2, 0), .009, .003, fondo - .2)
      caja(oro, al(0, alto / 2, s * (fondo / 2 - .1)), ancho - .22, .003, .009)
    }
    cilindro(cuero, al(0, 0, frente, horizontal), r, ancho)
    for (const s of [-1, 1]) {
      for (const f of [.48, .405, .242, .127]) {
        const dx = s * ancho * f
        cilindro(cuero, al(dx, 0, frente, horizontal), r + .008, .054)
        for (const lado of [-1, 1]) {
          cilindro(oro, al(dx + lado * .018, 0, frente, horizontal), r + .01, .009)
        }
      }
      caja(oro, al(0, s * .045, frente + r - .006), ancho * .215, .007, .008)
      caja(oro, al(s * ancho * .32, 0, frente + r), .05, .05, .005, PI / 4)
    }
    caja(oro, al(0, 0, frente + r), .055, .055, .006, PI / 4)
  }
  tomo(-1.195, 2.64, .29, 1.24, .21, tinta, -.04)
  tomo(-.926, 2.3, .248, 1.14, -.15, lomo, .11)

  // Peana de piedra, molduras concéntricas y fuste acanalado.
  const origen = eje(0, 0, 0)
  torneado(base, origen, [[0,-.802],[.55,-.802],[.58,-.78],[.58,-.712],[.535,-.678],[0,-.678]])
  for (const [y, r] of [[-.776,.577],[-.691,.552],[-.66,.45],[-.54,.296],[-.315,.153],[.666,.153]]) {
    aro(oro, eje(0, y, 0, horizontal), r, .012)
  }
  torneado(bronce, origen, [
    [0,-.678],[.46,-.678],[.45,-.64],[.415,-.611],[.31,-.59],[.309,-.55],
    [.285,-.527],[.209,-.487],[.152,-.418],[.142,-.33],[.121,-.298],
    [.093,.55],[.106,.604],[.148,.631],[.149,.68],[.109,.71],[.085,.77],[.085,1.037],[0,1.037],
  ])
  for (let i = 0; i < 18; i++) {
    const a = TAU * i / 18
    const normal = eje(0, 0, 0, 0, a)
    cilindro(oro, eje(0, .12, .106, -.033, 0, 0, normal), .011, .814, 8)
  }
  for (const y of [-.329, -.281, .54, .586, .718]) {
    cilindro(y === .54 ? patina : oro, eje(0, y, 0), y < 0 ? .139 : .117, .025)
  }
  torneado(oro, origen, [[0,1],[.092,1],[.115,1.04],[.09,1.09],[.05,1.13],[.043,1.19],[0,1.21]])
  bola(bronce, eje(0, 1.205, 0), .082, .089, .082)
  bola(oro, eje(0, 1.29, 0), .03)

  // Dos brazos fundidos del mismo molde. El eje solo inclina el fiel, los platos se mantienen horizontales.
  const brazo = new T.Shape()
  brazo.moveTo(0, .086)
  brazo.bezierCurveTo(.39, .032, .63, -.091, 1.07, -.044)
  brazo.bezierCurveTo(1.24, -.03, 1.38, .013, 1.46, .037)
  brazo.lineTo(1.47, -.029)
  brazo.bezierCurveTo(.87, -.211, .57, -.045, 0, -.087)
  brazo.closePath()
  const fundicion = relieve(brazo, .061, .012)
  const angulo = -.029
  const fiel = eje(0, .922, 0, 0, 0, angulo)
  const eslabon = new T.TorusGeometry(.019, .0066, 5, 10)
  for (const s of [-1, 1]) {
    pieza(fundicion, bronce, eje(0, 0, -s * .0305, 0, s === 1 ? 0 : PI, 0, fiel))
    const x = s * 1.477 * Math.cos(angulo)
    const y = .922 + s * 1.477 * Math.sin(angulo)
    bola(oro, eje(x, y, 0), .073, .063, .072)
    aro(bronce, eje(x, y - .077, 0), .069, .014, 26)
    const plato = eje(x, y - 1.247, 0)
    torneado(bronce, plato, [
      [0,-.148],[.12,-.14],[.26,-.11],[.407,-.059],[.52,-.003],
      [.522,.015],[.502,.015],[.395,-.038],[.25,-.084],[.12,-.115],[0,-.12],
    ])
    aro(oro, eje(0, .01, 0, horizontal, 0, 0, plato), .518, .018)
    aro(oro, eje(0, -.093, 0, horizontal, 0, 0, plato), .302, .009)
    bola(oro, eje(0, -.159, 0, 0, 0, 0, plato), .061, .026, .061)

    for (let j = 0; j < 3; j++) {
      const a = TAU * j / 3 - PI / 2
      const inicio = new T.Vector3(x, y - .131, 0)
      const fin = new T.Vector3(x + .508 * Math.cos(a), y - 1.221, .508 * Math.sin(a))
      const dir = fin.clone().sub(inicio).normalize()
      const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir)
      bola(oro, eje(fin.x, fin.y, fin.z), .032)
      for (let i = 0; i < 25; i++) {
        const p = inicio.clone().lerp(fin, (i + .5) / 25)
        const orientacion = new T.Matrix4().makeRotationFromQuaternion(q).setPosition(p)
        pieza(eslabon, oro, eje(0, 0, 0, 0, (i % 2) * PI / 2 + .36, 0, orientacion), .79, 1.56, 1)
      }
    }
  }
  cilindro(patina, eje(0, .922, .091, horizontal), .139, .117)
  aro(oro, eje(0, .922, .15), .118, .018)
  bola(esmalte, eje(0, .922, .151), .1, .1, .042)
  bola(oro, eje(0, .922, .192), .029, .029, .01)
  return listo()
}

export function motor(T) {
  const { material, eje, pieza, caja, cilindro, bola, aro, torneado, relieve, listo } = taller(T)
  const goma = grano(T, material(0x191c21, .04, .58), .047)
  const banda = material(0x23262b, .02, .57)
  const surco = material(0x0d0f14, .03, .76)
  const grafito = material(0x414852, .84, .28)
  const plata = material(0xd1d8df, .89, .22)
  const forja = material(0x818f9e, .81, .3)
  const disco = grano(T, material(0x66717a, .78, .41), .01)
  const pinza = material(0x0758ed, .39, .21)
  const esmalte = material(0x3b99ff, .35, .17)
  const centro = eje(0, 0, 0)
  const plano = eje(0, 0, 0, PI / 2)
  const axial = (x, y, z, padre) => eje(x, y, z, PI / 2, 0, 0, padre)
  const radial = (a) => eje(0, 0, 0, 0, 0, a)

  // Corte del neumático, con los talones encajados en la garganta de la llanta.
  torneado(goma, plano, [
    [.992,-.335],[1.031,-.376],[1.064,-.388],[1.125,-.393],[1.19,-.38],
    [1.24,-.35],[1.269,-.319],[1.279,-.273],[1.282,.273],[1.269,.319],
    [1.24,.35],[1.19,.38],[1.125,.393],[1.064,.388],[1.031,.376],[.992,.335],
  ], 96)
  for (const z of [-.39,.39]) {
    aro(banda, eje(0, 0, z), 1.105, .008, 96)
    aro(banda, eje(0, 0, z), 1.083, .006, 96)
  }
  aro(goma, eje(0, 0, .373), 1.21, .009, 96)
  aro(banda, eje(0, 0, .353), 1.239, .007, 96)
  for (let i = 0; i < 84; i++) {
    const f = radial(i * TAU / 84)
    caja(banda, eje(1.215, 0, .369, 0, .38, -.4, f), .052, .011, .009)
    if (i % 21 < 9) {
      caja(banda, eje(1.151, 0, .39, 0, .08, -.46, f), .078, .03, .013)
    }
  }
  for (let i = 0; i < 4; i++) {
    aro(banda, eje(0, 0, .391, 0, 0, PI * i / 2 + .74), 1.147, .014, 17, .56)
  }

  // Bloques direccionales. Los hombros curvan hacia el costado y los cuatro canales
  // longitudinales quedan hundidos respecto de la superficie de rodadura.
  const canal = new T.Shape()
  canal.moveTo(-.041, -.056)
  canal.lineTo(.054, -.056)
  canal.lineTo(.029, .056)
  canal.lineTo(-.065, .056)
  canal.closePath()
  const taco = relieve(canal, .023, .004)
  for (let i = 0; i < 63; i++) {
    const f = radial(TAU * i / 63)
    pieza(taco, banda, eje(1.276, 0, 0, 0, PI / 2, PI / 2, f))
    for (const s of [-1, 1]) {
      pieza(taco, goma, eje(1.275, .029, s * .134, 0, PI / 2, PI / 2 * s, f))
      pieza(taco, banda, eje(1.264, .005, s * .267, 0, PI / 2 - s * .213, PI / 2 * s, f), 1.08, 1.28, 1)
    }
  }

  // Barril, labios de aluminio y filete azul a ras de la cara torneada.
  torneado(grafito, plano, [
    [.985,-.357],[1.017,-.356],[1.03,-.316],[1.023,.324],[1.042,.36],[1.034,.4],
    [1.015,.413],[.959,.413],[.924,.372],[.929,.323],[.947,-.318],[.96,-.354],[.985,-.357],
  ], 96)
  aro(plata, eje(0, 0, .409), 1.018, .012, 96)
  aro(forja, eje(0, 0, .403), .959, .013, 96)
  aro(pinza, eje(0, 0, .413), .984, .006, 96)
  aro(grafito, eje(0, 0, .334), .914, .016, 96)

  // Pista de frenado ventilada, perforaciones alternadas y núcleo remachado.
  cilindro(grafito, axial(0, 0, .046), .764, .084, 80)
  cilindro(disco, axial(0, 0, .109), .783, .046, 80)
  cilindro(disco, axial(0, 0, -.01), .783, .04, 80)
  for (const r of [.467,.524,.589,.722,.757]) aro(forja, eje(0, 0, .132), r, .0025, 72)
  for (let i = 0; i < 26; i++) {
    for (let j = 0; j < 4; j++) {
      const f = radial(TAU * (i + j * .129) / 26)
      cilindro(surco, axial(.736 - .069 * j, 0, .132, f), .017, .0035, 10)
    }
  }
  cilindro(grafito, axial(0, 0, .151), .442, .073, 64)
  aro(forja, eje(0, 0, .182), .421, .013)
  for (let i = 0; i < 15; i++) {
    const f = radial(i * TAU / 15)
    cilindro(plata, axial(.393, 0, .186, f), .022, .016, 8)
    cilindro(surco, axial(.393, 0, .195, f), .012, .003, 6)
  }

  // Cuerpo curvo de la pinza, nervaduras y tornillos de unión.
  const perfil = new T.Shape()
  perfil.moveTo(.59, -.352)
  perfil.lineTo(.708, -.368)
  perfil.bezierCurveTo(.867, -.292, .867, .292, .708, .368)
  perfil.lineTo(.59, .352)
  perfil.lineTo(.532, .23)
  perfil.quadraticCurveTo(.597, 0, .532, -.23)
  perfil.closePath()
  const soporte = radial(-.31)
  pieza(relieve(perfil, .167, .028), pinza, eje(0, 0, .054, 0, 0, 0, soporte))
  for (const s of [-1, 1]) {
    cilindro(grafito, axial(.658, s * .284, .247, soporte), .035, .018, 10)
    cilindro(plata, axial(.658, s * .284, .261, soporte), .021, .013, 6)
    caja(esmalte, eje(.687, s * .134, .25, 0, 0, s * .066, soporte), .185, .024, .012)
  }
  caja(esmalte, eje(.68, 0, .251, 0, 0, .24, soporte), .028, .159, .009)

  // Diez radios bífidos. El filo claro sigue el bisel del metal oscuro.
  function radio(s, filo) {
    const p = new T.Shape()
    p.moveTo(.185, s * .012)
    p.bezierCurveTo(.46, s * .018, .744, s * .131, .956, s * .163)
    p.lineTo(.948, s * (filo ? .188 : .213))
    p.bezierCurveTo(.676, s * (filo ? .154 : .191), .373, s * .071, .207, s * (filo ? .051 : .074))
    p.closePath()
    return relieve(p, filo ? .006 : .058, filo ? .003 : .013)
  }
  for (const s of [-1, 1]) {
    const cuerpo = radio(s, false)
    const filo = radio(s, true)
    for (let i = 0; i < 10; i++) {
      const f = radial(TAU * (i + .074) / 10)
      pieza(cuerpo, grafito, eje(0, 0, .238, 0, -.091, 0, f))
      pieza(filo, plata, eje(0, 0, .307, 0, -.091, 0, f))
    }
  }
  torneado(grafito, plano, [[0,.172],[.211,.17],[.246,.213],[.253,.289],[.219,.331],[0,.345]])
  aro(forja, eje(0, 0, .329), .213, .009)
  for (let i = 0; i < 5; i++) {
    const f = radial(TAU * (i + .28) / 5)
    cilindro(surco, axial(.164, 0, .338, f), .043, .027, 20)
    cilindro(forja, axial(.164, 0, .358, f), .029, .037, 6)
    cilindro(grafito, axial(.164, 0, .377, f), .016, .005, 6)
  }
  cilindro(surco, axial(0, 0, .35), .109, .035)
  aro(plata, eje(0, 0, .365), .101, .006, 34)
  bola(pinza, eje(0, 0, .373), .081, .081, .013)
  const rueda = listo()
  rueda.rotation.y = -.415
  rueda.position.y = -.036
  return rueda
}
