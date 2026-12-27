import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// Texturas propias, reproducibles y aptas para renderizar sin DOM.
function texture(T, n, pixel, color = true) {
  const bytes = new Uint8Array(n * n * 4)
  for (let y = 0, i = 0; y < n; y++) {
    for (let x = 0; x < n; x++, i += 4) {
      const rgb = pixel((x + .5) / n, (y + .5) / n, x, y)
      bytes[i] = rgb >> 16
      bytes[i + 1] = rgb >> 8
      bytes[i + 2] = rgb
      bytes[i + 3] = 255
    }
  }
  const map = new T.DataTexture(bytes, n, n)
  if (color) map.colorSpace = T.SRGBColorSpace
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

function workshop(T) {
  const root = new T.Group()
  const geometries = new Map()
  const geometry = (key, build) => {
    if (!geometries.has(key)) geometries.set(key, build())
    return geometries.get(key)
  }
  const surface = (color, roughness, metalness = 0, options) =>
    new T.MeshStandardMaterial({color, roughness, metalness, ...options})
  let seed = 43
  const grain = texture(T, 128, () => {
    seed = (1664525 * seed + 1013904223) >>> 0
    return (seed >>> 24) * 0x010101
  }, false)
  grain.wrapS = grain.wrapT = T.RepeatWrapping
  grain.repeat.set(3, 2)
  const leather = color => surface(color, .55, .03, {bumpMap: grain, bumpScale: .008})
  const steel = surface(0xd1d8db, .22, .88)
  const graphite = surface(0x333338, .31, .72)
  const rubber = surface(0x17171a, .62)
  const ivory = surface(0xfaf7eb, .32)
  function put(parent, object, x, y, z) {
    object.position.set(x, y, z)
    parent.add(object)
    return object
  }
  const group = (parent, x, y, z) => put(parent, new T.Group(), x, y, z)
  function mesh(parent, geo, mat, x, y, z) {
    const o = new T.Mesh(geo, mat)
    o.castShadow = o.receiveShadow = true
    return put(parent, o, x, y, z)
  }
  function box(parent, mat, x, y, z, w, h, d, r = .02) {
    const geo = geometry(['b', w, h, d, r].join(), () => new RoundedBoxGeometry(w, h, d, r > .09 ? 3 : 1, r))
    return mesh(parent, geo, mat, x, y, z)
  }
  function disk(parent, mat, x, y, z, radius, height, upright = false) {
    const geo = geometry(['d', radius, height].join(),
      () => new T.CylinderGeometry(radius, radius, height, radius > .3 ? 64 : 32))
    const o = mesh(parent, geo, mat, x, y, z)
    if (!upright) o.rotation.x = Math.PI / 2
    return o
  }
  function rim(parent, mat, x, y, z, radius, thickness) {
    const geo = geometry(['r', radius, thickness].join(), () => new T.TorusGeometry(radius, thickness, 10, 64))
    return mesh(parent, geo, mat, x, y, z)
  }
  function tube(parent, mat, radius, points, segments = 32) {
    const path = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)))
    return mesh(parent, new T.TubeGeometry(path, segments, radius, 12), mat, 0, 0, 0)
  }
  // Cada franja de estrías se dibuja en una sola llamada.
  function knurl(parent, mat, x, y, z, radius, depth, count, upright = false) {
    const w = 3 * radius / count
    const geo = geometry(['k', w, depth].join(), () => new T.BoxGeometry(w, .018, depth))
    const ribs = new T.InstancedMesh(geo, mat, count)
    const m = new T.Matrix4()
    for (let i = 0; i < count; i++) {
      const a = i * 2 * Math.PI / count
      m.makeRotationZ(a).setPosition(-radius * Math.sin(a), radius * Math.cos(a), 0)
      ribs.setMatrixAt(i, m)
    }
    if (upright) ribs.rotation.x = -Math.PI / 2
    ribs.receiveShadow = true
    put(parent, ribs, x, y, z)
  }
  return {root, surface, leather, steel, graphite, rubber, ivory, group, mesh, box, disk, rim, tube, knurl}
}

// Ilustración editorial de una puesta de sol sobre dunas. Impresión sin tipografía.
function print(T, alternate) {
  return texture(T, 256, (u, v) => {
    const x = alternate ? 1 - u : u
    const y = v * 1.13
    if (y < .21 + .09 * Math.cos(5 * x + .4)) return 0x241f29
    if (y < .34 + .12 * Math.sin(4 * x - .3)) return alternate ? 0x974832 : 0xa23e20
    if (y < .54 + .13 * Math.cos(5 * x + 1.5)) return alternate ? 0xe18955 : 0xef7132
    if (Math.hypot(x - .55, y - .73) < .246) return 0xffdb93
    if (y < .77 && Math.abs((y * 34) % 1 - .5) < .065) return 0x884736
    return alternate ? 0x186362 : 0x48222a
  })
}

// Película antirreflejo, iris y reflejos de las dos cajas de luz en la óptica.
function optics(T) {
  return texture(T, 256, (u, v) => {
    const x = 2 * u - 1, y = 2 * v - 1
    const a = Math.atan2(y, x), r = Math.hypot(x, y)
    const iris = Math.cos((a + 1.7 * r) * 9)
    const edge = Math.exp(-Math.pow((r - .86) * 12, 2))
    const bloom = Math.exp(-20 * ((x + .31) ** 2 + (y - .42) ** 2))
    if ((x + .35) ** 2 + (y - .41) ** 2 < .004) return 0xe8ffff
    if (((x - .39) / .23) ** 2 + ((y + .4 - x * .37) / .045) ** 2 < 1) return 0x9577ac
    if (r < .32) return 0x060914
    const base = 10 + 6 * iris + 40 * edge
    return (Math.floor(base + bloom * 57) << 16) |
      (Math.floor(base + 10 + bloom * 145) << 8) | Math.floor(base + 22 + bloom * 164)
  })
}

export function estudio(T) {
  const {root, surface, leather, steel, graphite, rubber, ivory, group, mesh, box, disk, rim, knurl} = workshop(T)
  const orange = leather(0xee6419)
  const ink = leather(0x252326)
  const copper = surface(0xf58439, .23, .61)
  const glass = surface(0x214355, .1, .57)
  const camera = group(root, -.795, -.395, -.21)
  camera.rotation.y = .19
  box(camera, graphite, 0, 0, 0, 3.08, 1.89, .91, .16)
  box(camera, orange, 0, -.02, 0, 3.09, 1.48, .93, .12)
  box(camera, ink, -1.19, -.065, .26, .68, 1.61, .7, .18)
  box(camera, graphite, -1.21, .762, .21, .66, .28, .67, .1)
  box(camera, steel, 0, .696, -.012, 3.03, .026, .927, .012)
  box(camera, rubber, 0, .897, -.02, 1.09, .65, .78, .07)
  box(camera, graphite, 0, 1.225, -.02, 1.06, .1, .72, .03)
  box(camera, steel, 0, 1.302, 0, .44, .071, .43)
  box(camera, rubber, 0, 1.326, .01, .29, .05, .45)
  box(camera, steel, 0, 1.045, .375, .64, .23, .043, .02)
  box(camera, glass, 0, 1.045, .402, .57, .17, .02, .01)
  for (const [x, r] of [[-1.067, .285], [.986, .307]]) {
    disk(camera, steel, x, .987, -.035, r + .012, .082, true)
    disk(camera, graphite, x, 1.089, -.035, r, .132, true)
    knurl(camera, steel, x, 1.086, -.035, r, .113, 42, true)
    disk(camera, rubber, x, 1.156, -.035, r - .039, .01, true)
    box(camera, ivory, x, 1.164, .129, .023, .009, .107, .003)
  }
  disk(camera, copper, -1.24, .927, .418, .137, .08, true)
  disk(camera, steel, -1.24, .976, .418, .097, .039, true)
  box(camera, rubber, 1.064, .578, .467, .506, .34, .079, .039)
  box(camera, glass, 1.064, .578, .508, .416, .252, .024, .012)
  disk(camera, steel, 1.191, -.46, .51, .126, .084)
  disk(camera, rubber, 1.191, -.46, .557, .093, .018)
  for (const x of [-1.553, 1.553]) {
    rim(camera, steel, x, .51, -.056, .099, .026)
  }
  const lens = group(camera, .085, -.027, 0)
  for (const [mat, z, r, depth] of [
    [rubber, .48, .824, .09], [steel, .548, .798, .06],
    [graphite, .637, .751, .124], [copper, .71, .753, .024],
    [rubber, .847, .741, .25], [graphite, 1.013, .729, .09],
    [rubber, 1.066, .679, .042], [graphite, 1.092, .55, .024]
  ]) disk(lens, mat, 0, 0, z, r, depth)
  knurl(lens, graphite, 0, 0, .847, .74, .219, 106)
  rim(lens, steel, 0, 0, 1.057, .704, .012)
  rim(lens, copper, 0, 0, 1.086, .585, .01)
  rim(lens, rubber, 0, 0, 1.113, .504, .026)
  const coating = optics(T)
  const convex = new T.SphereGeometry(.479, 56, 16, 0, Math.PI * 2, 0, Math.PI / 2)
  convex.rotateX(Math.PI / 2)
  const pos = convex.getAttribute('position'), uv = convex.getAttribute('uv')
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / .958 + .5, pos.getY(i) / .958 + .5)
  convex.scale(1, 1, .105)
  convex.computeVertexNormals()
  mesh(lens, convex, surface(0xffffff, .16, .16, {
    map: coating, emissiveMap: coating, emissive: 0xffffff, emissiveIntensity: .23
  }), 0, 0, 1.106)
  for (const back of [true, false]) {
    const photo = group(root, back ? 1.551 : 1.611, back ? -.2179 : -.258, back ? -.53 : -.16)
    photo.rotation.set(-.15, -.13, back ? .186 : -.126)
    if (back) photo.scale.x = .91
    box(photo, ivory, 0, 0, 0, 1.446, 2.049, .032, .015)
    mesh(photo, new T.PlaneGeometry(1.275, 1.638),
      surface(0xffffff, .41, .03, {map: print(T, back)}), 0, .112, .017)
  }
  return root
}

export function salud(T) {
  const {root, surface, leather, steel, graphite, rubber, ivory, group, mesh, box, disk, rim, tube} = workshop(T)
  const shell = leather(0x047959)
  const trim = surface(0x053e35, .43)
  const teal = surface(0x18a482, .28, .46)
  const hose = surface(0x17292b, .38)
  const kit = group(root, -.601, -.323, -.171)
  kit.rotation.y = .176
  // Dos valvas rígidas, junta oscura y cantoneras.
  box(kit, trim, 0, 0, 0, 3.05, 1.936, .863, .186)
  for (const sign of [-1, 1]) {
    box(kit, shell, 0, 0, sign * .209, 3.119, 1.964, .389, .176)
    box(kit, trim, sign * 1.04, -.968, 0, .415, .098, .647, .045)
    box(kit, graphite, sign * 1.025, .969, .125, .386, .107, .525, .038)
    box(kit, steel, sign * 1.025, .964, .186, .32, .155, .481, .047)
    box(kit, steel, sign * 1.025, .807, .408, .32, .346, .084, .039)
    box(kit, trim, sign * 1.025, .782, .458, .231, .134, .045, .02)
    box(kit, steel, sign * 1.025, .782, .485, .21, .07, .021, .01)
    box(kit, trim, sign * .525, .993, 0, .336, .166, .32, .06)
    disk(kit, steel, sign * .525, 1.019, .162, .052, .038)
  }
  const handle = [[-.526, 1.02, 0], [-.526, 1.236, 0], [-.432, 1.344, 0],
    [0, 1.353, 0], [.432, 1.344, 0], [.526, 1.236, 0], [.526, 1.02, 0]]
  tube(kit, trim, .098, handle)
  box(kit, hose, 0, 1.354, 0, .836, .219, .241, .096)
  // Cruz maciza biselada sin solapar las caras del frente.
  const emblem = new T.Shape()
  const outline = [[-.165, .556], [.165, .556], [.165, .165], [.556, .165],
    [.556, -.165], [.165, -.165], [.165, -.556], [-.165, -.556],
    [-.165, -.165], [-.556, -.165], [-.556, .165], [-.165, .165]]
  emblem.moveTo(...outline[0])
  for (const point of outline.slice(1)) emblem.lineTo(...point)
  emblem.closePath()
  const cross = new T.ExtrudeGeometry(emblem, {
    depth: .067, bevelThickness: .022, bevelSize: .025, bevelSegments: 4
  })
  mesh(kit, cross, ivory, 0, -.03, .422)
  for (const side of [-1, 1]) {
    for (const y of [-.425, -.338, -.251]) {
      box(kit, trim, side * 1.074, y, .405, .374, .032, .029, .014)
    }
  }
  // Cada oliva tiene su eje a juego con el último tramo del arco metálico.
  const fork = group(root, 1.491, .005, .198)
  fork.rotation.z = -.134
  for (const s of [-1, 1]) {
    tube(fork, steel, .044, [[s * .392, .986, 0], [s * .574, 1.062, 0],
      [s * .671, 1.007, 0], [s * .698, .878, 0], [s * .628, .364, 0], [s * .53, .07, 0]])
    const tip = group(fork, s * .384, .982, 0)
    tip.rotation.z = -s * 1.164
    disk(tip, graphite, 0, -.016, 0, .068, .139, true)
    box(tip, hose, 0, -.091, 0, .176, .215, .176, .087)
    tube(fork, hose, .073, [[s * .557, .141, 0], [s * .48, -.044, .004],
      [s * .343, -.228, .022], [s * .057, -.41, .032]], 22)
    const coupler = group(fork, s * .555, .143, 0)
    coupler.rotation.z = -s * .36
    disk(coupler, teal, 0, 0, 0, .075, .061, true)
  }
  tube(fork, steel, .021, [[-.404, -.123, 0], [0, -.243, .006], [.404, -.123, 0]], 20)
  box(fork, hose, 0, -.445, .032, .273, .219, .168, .082)
  tube(fork, hose, .087, [[0, -.466, .033], [0, -.768, .082],
    [-.152, -.961, .174], [-.487, -1.066, .306], [-.947, -1.146, .412],
    [-1.25, -1.184, .468], [-1.663, -1.202, .492]], 44)
  const head = group(root, -.663, -.9439, .706)
  head.rotation.set(-.46, -.19, .045)
  disk(head, graphite, 0, 0, -.067, .302, .152)
  disk(head, steel, 0, 0, 0, .413, .113)
  rim(head, hose, 0, 0, .049, .39, .038)
  disk(head, steel, 0, 0, .076, .347, .039)
  disk(head, ivory, 0, 0, .099, .307, .015)
  rim(head, teal, 0, 0, .111, .268, .008)
  const stem = group(root, -.329, -.99, .691)
  stem.rotation.z = Math.PI / 2 - .067
  disk(stem, steel, 0, -.094, 0, .096, .239, true)
  disk(stem, teal, 0, -.19, 0, .104, .064, true)
  return root
}
