import * as THREE from "three";
import { OFICINA_EXT, PALETA_CIUDAD as C, PUENTE, ORILLA_NORTE, TORRE_EXT, type Sede } from "@/lib/oficina/ciudad";
import { PALETA } from "@/lib/oficina/torre";
import type { EstiloPiso } from "@/lib/oficina/torre-vida";

/** Mapas locales y deterministas. Una muestra por piso, nunca por escritorio ni por cuadro. */
function azar(semilla: number) {
  let s = semilla >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function lienzo(w: number, h: number, dibujar: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  dibujar(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Ruido periódico para que el veteado no tenga costura entre baldosas. */
function grano(r: () => number) {
  const valores = Float32Array.from({ length: 256 * 256 }, r);
  const leer = (x: number, y: number) => valores[(x & 255) + ((y & 255) << 8)];
  const suave = (x: number) => x * x * (3 - 2 * x);
  const mezclar = THREE.MathUtils.lerp;
  return (x: number, y: number) => {
    const a = Math.floor(x), b = Math.floor(y);
    const u = suave(x - a), v = suave(y - b);
    return mezclar(mezclar(leer(a, b), leer(a + 1, b), u), mezclar(leer(a, b + 1), leer(a + 1, b + 1), u), v);
  };
}

export function texturaPiso(e: EstiloPiso, simple = false) {
  const r = azar(11);
  const ruido = grano(r);
  const madera = e.dibujo === "tablas";
  const piedra = e.dibujo === "losas";
  const paso = madera ? 32 : piedra ? 128 : 256;
  const tam = simple ? 256 : 512;
  const t = lienzo(tam, tam, (ctx) => {
    ctx.scale(tam / 512, tam / 512);
    ctx.fillStyle = e.piso;
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += paso) {
      const ancho = madera ? 256 : paso;
      const inicio = madera ? -Math.floor(r() * ancho) : 0;
      for (let x = inicio; x < 512; x += ancho) {
        ctx.fillStyle = e.veta;
        ctx.globalAlpha = 0.12 + r() * (piedra ? 0.36 : 0.68);
        ctx.fillRect(x, y, ancho, paso);
        ctx.fillStyle = PALETA.zocalo;
        ctx.globalAlpha = 0.85;
        ctx.fillRect(x, y, ancho, 1);
        ctx.fillRect(x, y, 1, paso);
      }
    }
    const img = ctx.getImageData(0, 0, tam, tam);
    for (let j = 0; j < tam; j++) {
      for (let i = 0; i < tam; i++) {
        const k = 4 * (i + j * tam);
        const x = i * 512 / tam, y = j * 512 / tam;
        const n = ruido(x / 64, y / 64) + ruido(x / 16, y / 16) * 0.3 + ruido(x / 4, y / 4) * 0.09;
        let valor: number;
        if (madera) {
          const v = y + 8 * n;
          valor = 10 * ruido(x / 64, v / 2) + 3 * Math.sin(v * 2 + n) + r() * 3;
        } else if (piedra) {
          const veta = Math.abs(Math.sin(n * 4 + (x + y) * Math.PI / 128));
          valor = 21 * Math.exp(-veta * 22) + n * 9 + r() * 3;
        } else {
          valor = 10 * n + r() * 10 - (r() < 0.02 ? 14 : 4);
        }
        for (let i = 0; i < 3; i++) img.data[k + i] += valor;
      }
    }
    ctx.putImageData(img, 0, 0);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(9, 5);
  return t;
}

/** Paños de lana en espiga. Cada repetición ocupa el ancho del pasillo y
 * mantiene los dos vivos de metal paralelos al recorrido. */
export function tejido(e: EstiloPiso) {
  const r = azar(84);
  const t = lienzo(256, 256, ctx => {
    ctx.fillStyle = e.alfombra;
    ctx.fillRect(0, 0, 256, 256);
    const pixels = ctx.getImageData(0, 0, 256, 256);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
      const par = (y >> 4) % 2 === 0;
      const trama = ((x + (par ? y : -y)) & 7) / 7;
      const borde = Math.min(y, 255 - y);
      const fibra = r() * 11 + trama * 5 + (par ? 1 : -1) - (borde < 16 ? 11 : 3);
      const k = (y * 256 + x) * 4;
      for (let i = 0; i < 3; i++) pixels.data[k + i] += fibra;
    }
    ctx.putImageData(pixels, 0, 0);
    ctx.fillStyle = e.metal;
    ctx.globalAlpha = 0.58;
    for (const y of [5, 14, 241, 250]) ctx.fillRect(0, y, 256, 1);
  });
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.x = 12;
  return t;
}

/** Chapa de nogal aceitada, con poros y variaciones de corte. La misma muestra
 * se usa en los frentes, los paneles y los listones de la cubierta. */
export function nogal() {
  const r = azar(424);
  const t = lienzo(512, 256, ctx => {
    const imagen = ctx.createImageData(512, 256);
    const datos = imagen.data;
    for (let y = 0; y < 256; y++) {
      const veta = 0.86 + 0.09 * Math.sin(y * 0.19) + 0.045 * Math.sin(y * 0.9);
      for (let x = 0; x < 512; x++) {
        const u = y + 2 * Math.sin(x * 0.022 + y * 0.051) + Math.sin(0.05 * x);
        const tono = 255 * veta + 11 * Math.sin(u * 2.2) + 9 * Math.sin(u * 0.68) - 13 * r();
        const k = (y * 512 + x) * 4;
        datos[k] = tono + 8;
        datos[k + 1] = tono;
        datos[k + 2] = tono - 5;
        datos[k + 3] = 255;
      }
    }
    ctx.putImageData(imagen, 0, 0);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Frente de recepción. Filete doble y roseta radial grabados en la chapa. */
export function placaRecepcion(familia: string) {
  return lienzo(1536, 224, ctx => {
    const chapa = ctx.createLinearGradient(0, 0, 910, 490);
    chapa.addColorStop(0, PALETA.ciudad);
    chapa.addColorStop(0.56, PALETA.vidrio);
    chapa.addColorStop(1, PALETA.grafito);
    ctx.fillStyle = chapa;
    ctx.fillRect(0, 0, 1536, 224);
    const metal = ctx.createLinearGradient(0, 0, 0, 224);
    metal.addColorStop(0, PALETA.oroProfundo);
    metal.addColorStop(0.35, PALETA.papel);
    metal.addColorStop(0.72, PALETA.oro);
    metal.addColorStop(1, PALETA.bronce);
    ctx.strokeStyle = metal;
    ctx.fillStyle = metal;
    ctx.lineWidth = 5;
    ctx.strokeRect(3, 3, 1530, 218);
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 14, 1508, 196);
    ctx.save();
    ctx.translate(157, 112);
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 12);
      ctx.strokeRect(-49, -49, 98, 98);
    }
    ctx.restore();
    ctx.fillRect(285, 51, 3, 122);
    ctx.font = "500 108px " + familia;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    Array.from("RECEPCIÓN").forEach((letra, i) => ctx.fillText(letra, 402 + i * 125, 118));
  });
}

/** Fondo del monitor modulado por el color de estado que recibe cada instancia. */
export function cristalPantalla() {
  return lienzo(192, 112, ctx => {
    const luz = ctx.createLinearGradient(0, 0, 70, 112);
    luz.addColorStop(0, "#e4edf4");
    luz.addColorStop(0.58, "#75808e");
    luz.addColorStop(1, "#3c5061");
    ctx.fillStyle = luz;
    ctx.fillRect(0, 0, 192, 112);
    ctx.fillStyle = "rgba(255,255,255,0.26)";
    ctx.fillRect(0, 0, 192, 6);
    ctx.fillRect(0, 6, 16, 106);
    ctx.fillRect(20, 10, 104, 96);
    ctx.fillRect(128, 10, 60, 96);
    // Sin contenido ni métricas ficticias. Sólo la silueta de un editor abierto.
    ctx.fillStyle = PALETA.grafito;
    ctx.globalAlpha = 0.64;
    for (let i = 0; i < 10; i++) {
      ctx.fillRect(27 + (i % 5 === 0 ? 0 : 6), 22 + i * 7, 29 + (i * 17) % 48, 2);
    }
    ctx.globalAlpha = 0.82;
    ctx.fillRect(134, 17, 46, 34);
    ctx.fillStyle = PALETA.textoCartel;
    for (let i = 0; i < 4; i++) ctx.fillRect(134, 62 + i * 9, 38 - 5 * (i % 2), 3);
    ctx.fillRect(26, 95, 2, 6);
  });
}

/** Panorámica detrás de los tres ventanales. Las diferentes profundidades de los muelles
 * comparten el horizonte, incluso al girar la cámara en las esquinas. */
export function panorama(nivel: number, simple: boolean, sede: Sede) {
  const r = azar(23);
  const origen = sede === "oficina" ? OFICINA_EXT : TORRE_EXT;
  const altura = nivel === 0 ? 0 : sede === "oficina" ? OFICINA_EXT.cochera : TORRE_EXT.podio + (nivel - 1) * TORRE_EXT.alturaPiso;
  const vertical = 512 * 2.8 / Math.PI;
  const horizonte = 257 + Math.atan2(altura, 104) * vertical;
  const t = lienzo(simple ? 2048 : 4096, simple ? 256 : 512, (ctx) => {
    if (simple) ctx.scale(0.5, 0.5);
    const cielo = ctx.createLinearGradient(0, 0, 0, 512);
    cielo.addColorStop(0, C.cielo);
    cielo.addColorStop(0.34, "#102745");
    cielo.addColorStop(horizonte / 512, "#496682");
    cielo.addColorStop((horizonte + 2) / 512, "#162942");
    cielo.addColorStop(1, "#060e20");
    ctx.fillStyle = cielo;
    ctx.fillRect(0, 0, 4096, 512);
    // Misma dirección que el disco lunar de la costanera. La esfera cierra también
    // la vista hacia arriba y hacia abajo al acercarse al vidrio.
    const lunaX = 2048 + Math.atan(0.055) * 4096 / (2 * Math.PI);
    const lunaY = 256 - Math.atan(0.19) * vertical;
    const halo = ctx.createRadialGradient(lunaX, lunaY, 6, lunaX, lunaY, 112);
    halo.addColorStop(0, C.luna);
    halo.addColorStop(0.2, "rgba(159,178,217,0.32)");
    halo.addColorStop(1, "rgba(159,178,217,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(lunaX - 112, lunaY - 112, 224, 224);
    ctx.fillStyle = C.luzOficina;
    ctx.beginPath();
    ctx.ellipse(lunaX, lunaY, 11, 7.6, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let capa = 0; capa < 3; capa++) {
      const paso = [3, 4, 6][capa];
      for (let x = 0; x < 4096;) {
        const ancho = (4 + Math.floor(r() * 12)) * paso;
        const alto = (3 + Math.floor(r() ** 2 * (capa === 1 ? 33 : 14))) * paso;
        const y = horizonte - alto;
        ctx.fillStyle = ["#304968", "#152a46", "#091526"][capa];
        ctx.fillRect(x, y, ancho, alto);
        const esquina = x + ancho * (0.58 + r() * 0.28);
        ctx.fillStyle = "#061226";
        ctx.globalAlpha = 0.46;
        ctx.fillRect(esquina, y, x + ancho - esquina, alto);
        ctx.globalAlpha = 1;
        if (alto > 45) {
          ctx.fillRect(x + ancho * 0.28, y - 4, ancho * 0.4, 4);
          ctx.fillStyle = PALETA.pantallaRevisa;
          ctx.globalAlpha = 0.45;
          ctx.fillRect(x, y + 1, esquina - x, 1);
          ctx.globalAlpha = 1;
        }
        if (alto > 95) {
          ctx.fillRect(x + ancho / 2, y - 10, 1, 10);
          ctx.fillStyle = "#fa572c";
          ctx.fillRect(x + ancho / 2, y - 11, 1.5, 1.5);
        }
        for (let j = y + 3; j < horizonte - paso; j += paso) {
          const luz = r() > 0.44 ? PALETA.luzCalida : PALETA.pantallaRevisa;
          const ocupacion = 0.1 + 0.58 * r();
          for (let i = x + 2; i < x + ancho - paso; i += paso) {
            const encendida = r() < ocupacion;
            ctx.fillStyle = encendida ? luz : "#5f83b1";
            ctx.globalAlpha = encendida ? (0.2 + r() * (0.29 + capa * 0.2)) * (i > esquina ? 0.64 : 1) : 0.12;
            ctx.fillRect(i, j, paso * 0.66, paso * 0.44);
          }
        }
        ctx.globalAlpha = 1;
        x += ancho + r() * (6 + capa * 28);
      }
    }
    // Bruma a ras de los diques. El nivel del agua queda debajo de las ventanas.
    const bruma = ctx.createLinearGradient(0, horizonte - 34, 0, horizonte + 38);
    bruma.addColorStop(0, "rgba(64,104,148,0)");
    bruma.addColorStop(0.47, "rgba(64,104,148,0.44)");
    bruma.addColorStop(1, "rgba(64,104,148,0)");
    ctx.fillStyle = bruma;
    ctx.fillRect(0, horizonte - 34, 4096, 72);
    // El dique está al norte. Hacia el acceso se ve la calle.
    ctx.fillStyle = C.costanera;
    ctx.fillRect(0, horizonte, 1024, 512);
    ctx.fillRect(3072, horizonte, 1024, 512);
    for (let x = 1024; x < 3072; x += 21 + r() * 26) {
      const largo = 15 + r() * 110;
      ctx.fillStyle = r() < 0.75 ? PALETA.luzCalida : PALETA.pantallaRevisa;
      ctx.shadowBlur = 7;
      ctx.shadowColor = ctx.fillStyle;
      ctx.fillRect(x, horizonte - 2, 3, 2);
      ctx.shadowBlur = 0;
      for (let i = 0; i < largo; i += 1 + r() * 2) {
        ctx.globalAlpha = (1 - i / largo) * r() * 0.62;
        ctx.fillRect(x + (r() - 0.5) * (8 + i / 4), horizonte + i, 2 + r() * 7, 1);
      }
      ctx.globalAlpha = 1;
    }
    // Proyección del mástil y los tensores del puente de Puerto Madero en el
    // mismo mapa del horizonte. No requiere dibujar el puerto en cada cuadro.
    const proyectar = (x: number, y: number, z: number): [number, number] => {
      const dx = origen.x - x, dz = origen.z - z;
      return [2048 + Math.atan2(dx, dz) * 4096 / (2 * Math.PI),
        256 - vertical * Math.atan2(y - altura - 1.65, Math.hypot(dx, dz))];
    };
    const linea = (a: [number, number], b: [number, number], ancho: number) => {
      ctx.beginPath();
      ctx.moveTo(...a);
      ctx.lineTo(...b);
      ctx.lineWidth = ancho;
      ctx.stroke();
    };
    const pie = proyectar(PUENTE.x - 4.5, 1, ORILLA_NORTE + 15.5);
    const punta = proyectar(PUENTE.x - 21, 29, ORILLA_NORTE - 5);
    ctx.strokeStyle = C.luna;
    linea(pie, punta, 4);
    for (let i = 0; i < 9; i++) {
      const k = 0.04 + i * 0.061;
      linea([punta[0] + (pie[0] - punta[0]) * k, punta[1] + (pie[1] - punta[1]) * k],
        proyectar(PUENTE.x + 13.5 - 1.7 * i, 1.45, ORILLA_NORTE + 43.5 - 2.65 * i), 0.9);
    }
    ctx.strokeStyle = C.farol;
    linea(proyectar(PUENTE.x - 14.4, 1.4, ORILLA_NORTE), proyectar(PUENTE.x + 14.4, 1.4, ORILLA_NORTE + 45), 2);
  });
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.y = 2.8;
  t.offset.set(-0.25, (1 - t.repeat.y) / 2);
  return t;
}

/** Entorno especular pequeño. Refleja tiras del cielorraso, vidrio azul y luz de latón.
 * Three lo filtra según la rugosidad de cada superficie al cargarlo. */
export function entornoInterior() {
  const t = lienzo(512, 256, (ctx) => {
    const ambiente = ctx.createLinearGradient(0, 0, 0, 256);
    ambiente.addColorStop(0, PALETA.techo);
    ambiente.addColorStop(0.37, PALETA.ciudad);
    ambiente.addColorStop(0.51, PALETA.pantallaRevisa);
    ambiente.addColorStop(0.72, PALETA.vidrio);
    ambiente.addColorStop(1, PALETA.grafito);
    ctx.fillStyle = ambiente;
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = PALETA.pisoVeta;
    ctx.fillRect(0, 150, 512, 106);
    for (let x = 0; x < 512; x += 32) {
      ctx.fillStyle = x % 96 === 0 ? "#7c96bb" : "#426489";
      ctx.fillRect(x, 103, 30, 43);
      ctx.fillStyle = PALETA.luzCalida;
      ctx.fillRect(x + 2, 65, 26, 5);
      ctx.fillRect(x + 1, 104, 2, 40);
      ctx.fillStyle = PALETA.textoCartel;
      ctx.fillRect(x, 89, 32, 2);
    }
  });
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}

export function difusor() {
  return lienzo(128, 128, (ctx) => {
    const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.36, "rgba(255,255,255,0.69)");
    grad.addColorStop(0.68, "rgba(255,255,255,0.18)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  });
}
