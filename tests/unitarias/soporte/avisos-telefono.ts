/**
 * Soporte de pruebas (25/12): dispositivos de mentira que reciben los avisos web. Cada uno tiene sus claves, así la
 * prueba lee lo que de verdad le llegaría al teléfono (título, dirección y etiqueta). No sale nada a la red.
 */
import { createDecipheriv, createECDH, createHmac, generateKeyPairSync, randomBytes } from "node:crypto";
import type { TestContext } from "node:test";
import { b64urlDecode, b64urlEncode } from "@/lib/webpush";
import { fetchFalso, type PedidoFalso, type ReglaFetch } from "./base-falsa";

const hmac = (clave: Buffer, datos: Buffer) => createHmac("sha256", clave).update(datos).digest();

export interface AvisoRecibido {
  dispositivo: string;
  title: string;
  body?: string;
  url?: string;
  tag?: string;
}

export function telefonosFalsos(t: TestContext, dispositivos: { id: string; rubro_id?: string | null }[], reglas: ReglaFetch[] = [], externo?: (p: PedidoFalso) => Response) {
  const claves = new Map(
    dispositivos.map((d) => {
      const ecdh = createECDH("prime256v1");
      ecdh.generateKeys();
      return [d.id, { ecdh, auth: randomBytes(16) }] as const;
    })
  );
  const descifrar = (id: string, cuerpo: Buffer): AvisoRecibido => {
    const { ecdh, auth } = claves.get(id)!;
    const largo = cuerpo.readUInt8(20);
    const servidor = cuerpo.subarray(21, 21 + largo);
    const cifrado = cuerpo.subarray(21 + largo);
    const ikm = hmac(hmac(auth, ecdh.computeSecret(servidor)), Buffer.concat([Buffer.from("WebPush: info\0"), ecdh.getPublicKey(), servidor, Buffer.from([1])]));
    const prk = hmac(cuerpo.subarray(0, 16), ikm);
    const d = createDecipheriv("aes-128-gcm", hmac(prk, Buffer.from("Content-Encoding: aes128gcm\0\x01", "binary")).subarray(0, 16), hmac(prk, Buffer.from("Content-Encoding: nonce\0\x01", "binary")).subarray(0, 12));
    d.setAuthTag(cifrado.subarray(-16));
    const claro = Buffer.concat([d.update(cifrado.subarray(0, -16)), d.final()]);
    return { dispositivo: id, ...JSON.parse(claro.subarray(0, -1).toString()) };
  };

  const jwk = generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ format: "jwk" }) as { x: string; y: string; d: string };
  const avisos: AvisoRecibido[] = [];
  const { pedidos } = fetchFalso(
    t,
    [
      ...reglas,
      {
        tabla: "push_subscriptions",
        metodo: "GET",
        filas: dispositivos.map((d) => ({
          id: d.id,
          label: d.id,
          rubro_id: d.rubro_id ?? null,
          endpoint: `https://avisos.invalid/${d.id}`,
          p256dh: b64urlEncode(claves.get(d.id)!.ecdh.getPublicKey()),
          auth: b64urlEncode(claves.get(d.id)!.auth),
        })),
      },
      { tabla: "push_deliveries", metodo: "POST", filas: { id: "entrega-1" } },
    ],
    {
      entorno: {
        VAPID_PUBLIC_KEY: b64urlEncode(Buffer.concat([Buffer.from([4]), b64urlDecode(jwk.x), b64urlDecode(jwk.y)])),
        VAPID_PRIVATE_KEY: jwk.d,
        VAPID_SUBJECT: "mailto:prueba@example.com",
      },
      externo: (p: PedidoFalso) => {
        if (p.url.host !== "avisos.invalid") {
          if (externo) return externo(p);
          throw new Error(`Pedido inesperado: ${p.url.host}`);
        }
        avisos.push(descifrar(p.url.pathname.slice(1), Buffer.from(p.cuerpo as Uint8Array)));
        return new Response(null, { status: 201 });
      },
    }
  );
  return { avisos, pedidos };
}
