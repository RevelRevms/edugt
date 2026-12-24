// ============================================================================
//  Función "gestor-avisos" (Supabase → Edge Functions)
//  Manda al teléfono los avisos de cambio de clase, aunque la página esté cerrada.
//
//  La base decide qué aviso toca y a quién; esta función solo lo cifra, lo firma y lo entrega.
//  Llamarla de más no hace daño: cada aviso se entrega una sola vez y no recibe datos de nadie.
//  No usa bibliotecas ni hay que darle llaves: la primera vez crea las suyas y las guarda en la base.
// ============================================================================
type Bytes = Uint8Array<ArrayBuffer>;
type Envio = { id: number; destino: string; llave: string; secreto: string; vida: number; datos: unknown };

const URL_SB = Deno.env.get("SUPABASE_URL")!;
// Usa las llaves nuevas (secret) y, si el proyecto aún no las tiene, la antigua.
function llaveServicio(): string {
  try {
    const d = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    const v = d.default ?? Object.values(d)[0];
    if (typeof v === "string" && v) return v;
  } catch { /* sigue con la antigua */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}
const LLAVE = llaveServicio();

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const responder = (datos: unknown, estado = 200) =>
  new Response(JSON.stringify(datos), { status: estado, headers: { ...cors, "Content-Type": "application/json" } });

async function base(funcion: string, p: unknown) {
  const r = await fetch(`${URL_SB}/rest/v1/rpc/${funcion}`, {
    method: "POST",
    headers: { apikey: LLAVE, Authorization: `Bearer ${LLAVE}`, "Content-Type": "application/json", "Content-Profile": "gestor", "Accept-Profile": "gestor" },
    body: JSON.stringify({ p }),
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`${funcion}: ${r.status} ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
}

// ---------- Cifrado de avisos web (RFC 8291) y firma de quien envía (RFC 8292) ----------
const texto = new TextEncoder();
const a64 = (b: Bytes) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const de64 = (s: string): Bytes => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
function unir(...p: Uint8Array[]): Bytes {
  const r = new Uint8Array(p.reduce((n, x) => n + x.length, 0));
  let i = 0;
  for (const x of p) { r.set(x, i); i += x.length; }
  return r;
}
async function derivar(sal: Bytes, material: Bytes, info: Bytes, largo: number): Promise<Bytes> {
  const k = await crypto.subtle.importKey("raw", material, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: sal, info }, k, largo * 8));
}
const CURVA = { name: "ECDH", namedCurve: "P-256" };

export async function cifrar(mensaje: string, llave: string, secreto: string, fijo?: { par: CryptoKeyPair; sal: Bytes }): Promise<Bytes> {
  const suya = de64(llave), par = fijo?.par ?? (await crypto.subtle.generateKey(CURVA, true, ["deriveBits"])) as CryptoKeyPair;
  const nuestra = new Uint8Array(await crypto.subtle.exportKey("raw", par.publicKey));
  const comun = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: await crypto.subtle.importKey("raw", suya, CURVA, false, []) }, par.privateKey, 256));
  const material = await derivar(de64(secreto), comun, unir(texto.encode("WebPush: info\0"), suya, nuestra), 32);
  const sal = fijo?.sal ?? crypto.getRandomValues(new Uint8Array(16));
  const clave = await crypto.subtle.importKey("raw", await derivar(sal, material, texto.encode("Content-Encoding: aes128gcm\0"), 16), "AES-GCM", false, ["encrypt"]);
  const iv = await derivar(sal, material, texto.encode("Content-Encoding: nonce\0"), 12);
  const cuerpo = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, clave, unir(texto.encode(mensaje), Uint8Array.of(2))));
  return unir(sal, Uint8Array.of(0, 0, 16, 0, nuestra.length), nuestra, cuerpo); // sal, tamaño de bloque 4096, llave y contenido
}

async function crearLlaves() {
  const par = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  return { publica: a64(new Uint8Array(await crypto.subtle.exportKey("raw", par.publicKey))), privada: (await crypto.subtle.exportKey("jwk", par.privateKey)).d! };
}
// Una firma por servicio (Google, Apple, Mozilla, Microsoft) sirve para todos los teléfonos de ese servicio.
function firmador(publica: string, privada: string) {
  const p = de64(publica), hechas = new Map<string, Promise<string>>();
  const llave = crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: a64(p.slice(1, 33)), y: a64(p.slice(33, 65)), d: privada }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  return (destino: string) => {
    const aud = new URL(destino).origin;
    if (!hechas.has(aud)) {
      hechas.set(aud, (async () => {
        const j = (o: unknown) => a64(texto.encode(JSON.stringify(o)));
        const t = `${j({ typ: "JWT", alg: "ES256" })}.${j({ aud, exp: Math.floor(Date.now() / 1000) + 6 * 3600, sub: URL_SB })}`;
        const f = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, await llave, texto.encode(t));
        return `vapid t=${t}.${a64(new Uint8Array(f))}, k=${publica}`;
      })());
    }
    return hechas.get(aud)!;
  };
}

async function enviar(e: Envio, firma: (d: string) => Promise<string>) {
  try {
    const cuerpo = await cifrar(JSON.stringify(e.datos), e.llave, e.secreto);
    for (let intento = 1;; intento++) {
      const r = await fetch(e.destino, {
        method: "POST",
        redirect: "manual",
        signal: AbortSignal.timeout(8000),
        // Topic: si el teléfono estaba apagado, al volver recibe solo el aviso más reciente. TTL: después de la clase ya no sirve
        headers: { Authorization: await firma(e.destino), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: String(e.vida), Urgency: "high", Topic: "clase" },
        body: cuerpo,
      });
      const error = r.ok ? null : (await r.text()).slice(0, 150);
      if (intento === 1 && (r.status === 429 || r.status >= 500)) { await new Promise((ok) => setTimeout(ok, 1500)); continue; }
      return { id: e.id, estado: r.status, error };
    }
  } catch (x) {
    return { id: e.id, estado: 0, error: String((x as Error).message).slice(0, 150) };
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return responder({ error: "Método no permitido." }, 405);
  try {
    const yo = { url: URL_SB, api: Deno.env.get("SUPABASE_ANON_KEY") ?? null };
    let r = await base("avisos_tomar", yo);
    if (r.falta) r = await base("avisos_tomar", { ...yo, ...(await crearLlaves()) });
    const lista: Envio[] = r.lista, firma = firmador(r.publica, r.privada);
    for (let i = 0; i < lista.length; i += 40) {
      await base("avisos_resultado", await Promise.all(lista.slice(i, i + 40).map((e) => enviar(e, firma))));
    }
    return responder({ clave: r.publica });
  } catch (e) {
    console.error(e); // el detalle queda en el registro de Supabase
    return responder({ error: "No se pudieron enviar los avisos. Intenta de nuevo." }, 500);
  }
});
