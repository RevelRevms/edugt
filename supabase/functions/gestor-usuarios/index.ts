// ============================================================================
//  Función "gestor-usuarios" (Supabase → Edge Functions)
//  Crea cuentas y cambia claves. Es la única parte que usa la llave de servicio,
//  y esa llave nunca sale de Supabase.
//
//  Primero pregunta a la base, con la sesión de quien llama, si puede hacerlo.
//  Solo después usa la llave de servicio.
//
//  Al crearla en el panel: nombre exacto "gestor-usuarios" y desactiva la
//  verificación de JWT (la sesión se verifica aquí adentro).
// ============================================================================
import { createClient } from "npm:@supabase/supabase-js@2";

const URL_SB = Deno.env.get("SUPABASE_URL")!;
// Supabase entrega las llaves a la función; no hay que copiar ninguna aquí.
// Usa las nuevas (secret / publishable) y, si el proyecto aún no las tiene, las antiguas.
function llave(nuevas: string, antigua: string): string {
  try {
    const d = JSON.parse(Deno.env.get(nuevas) ?? "{}");
    const v = d.default ?? Object.values(d)[0];
    if (typeof v === "string" && v) return v;
  } catch { /* sigue con la antigua */ }
  return Deno.env.get(antigua) ?? "";
}
const LLAVE = llave("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
const ANON = llave("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");
const DOMINIO = "gestor.local"; // correos internos: usuario@codigo.gestor.local (nunca se envía nada)

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const responder = (datos: unknown, estado = 200) =>
  new Response(JSON.stringify(datos), { status: estado, headers: { ...cors, "Content-Type": "application/json" } });

// Clave temporal legible: sin letras que se confundan (0/O, 1/l/i).
function claveTemporal(): string {
  const abc = "abcdefghjkmnpqrstuvwxyz", num = "23456789";
  const azar = (s: string) => s[crypto.getRandomValues(new Uint32Array(1))[0] % s.length];
  const bloque = (s: string, n: number) => Array.from({ length: n }, () => azar(s)).join("");
  return `${bloque(abc, 4)}-${bloque(num, 4)}`;
}
function claveValida(c: unknown): string | null {
  if (typeof c !== "string" || c.length < 8) return "La clave debe tener al menos 8 caracteres.";
  if (c.length > 72) return "La clave es demasiado larga.";
  if (!/[a-zA-ZñÑáéíóúÁÉÍÓÚ]/.test(c) || !/[0-9]/.test(c)) return "La clave debe llevar letras y números.";
  if (/^(.)\1+$/.test(c) || /(12345|password|contrase|qwerty)/i.test(c)) return "Esa clave es muy fácil de adivinar.";
  return null;
}
// La seguridad de una clave temporal depende de no repetirla: 23^4 × 8^4 combinaciones y vence al primer uso.

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return responder({ error: "Método no permitido." }, 405);
  try {
    const sesion = req.headers.get("Authorization") ?? "";
    const opciones = { auth: { persistSession: false, autoRefreshToken: false }, db: { schema: "gestor" as const } };
    const suyo = createClient(URL_SB, ANON, { ...opciones, global: { headers: { Authorization: sesion } } });
    const servicio = createClient(URL_SB, LLAVE, opciones);

    const { data: quien } = await suyo.auth.getUser(sesion.replace(/^Bearer\s+/i, ""));
    const yo = quien?.user?.id;
    if (!yo) return responder({ error: "Tu sesión venció. Entra de nuevo." }, 401);

    const p = await req.json().catch(() => ({}));

    // Crea la cuenta en Supabase Auth y la enlaza. Si el usuario ya existe, prueba usuario2, usuario3…
    const crear = async (inst: number, codigo: string, tipo: string, ficha: number, usuario: string, nombre: string, roles: number[], cifrada?: string | null) => {
      const clave = claveTemporal();
      for (let intento = 1; intento <= 6; intento++) {
        const u = intento === 1 ? usuario : `${usuario}${intento}`;
        // En el registro de nuevo ingreso el estudiante ya eligió su clave: llega cifrada (bcrypt) y así se guarda.
        const correo = `${u}@${codigo}.${DOMINIO}`; let propia = Boolean(cifrada);
        let { data, error } = await servicio.auth.admin.createUser(propia ? { email: correo, password_hash: cifrada!, email_confirm: true } : { email: correo, password: clave, email_confirm: true });
        if (error && propia && !/already|registered|exists/i.test(error.message)) { propia = false; ({ data, error } = await servicio.auth.admin.createUser({ email: correo, password: clave, email_confirm: true })); }
        if (error) {
          if (/already|registered|exists/i.test(error.message) && tipo === "personal") continue;
          return { id: ficha, nombre, error: error.message };
        }
        const { error: e2 } = await servicio.rpc("registrar_acceso", {
          p_id: data.user!.id, p_institucion: inst, p_tipo: tipo, p_ficha: ficha, p_usuario: u, p_nombre: nombre, p_roles: roles,
        });
        if (e2) { await servicio.auth.admin.deleteUser(data.user!.id); return { id: ficha, nombre, error: e2.message }; }
        if (propia) { await servicio.rpc("aplicar_cuenta", { p_perfil: data.user!.id, p_accion: "clave_propia", p_actor: yo }); return { id: ficha, nombre, usuario: u, propia: true }; }
        return { id: ficha, nombre, usuario: u, clave };
      }
      return { id: ficha, nombre, error: "Ese usuario ya está ocupado. Cambia el usuario sugerido en su ficha." };
    };

    if (p.accion === "crear") {
      const { data, error } = await suyo.rpc("preparar_accesos", { p_tipo: p.tipo, p_ids: p.ids, p_roles: p.roles ?? [] });
      if (error) return responder({ error: error.message }, 403);
      const cuentas = [];
      for (const c of data.cuentas ?? []) {
        cuentas.push(await crear(data.institucion_id, data.codigo, p.tipo, c.id, c.usuario, c.nombre, p.tipo === "personal" ? p.roles : []));
      }
      return responder({ cuentas });
    }

    // Nuevo ingreso: la base revisa el permiso, crea la ficha y la inscripción; recién entonces nace la cuenta.
    if (p.accion === "aprobar") {
      const { data, error } = await suyo.rpc("aprobar_solicitud", { p_id: p.id, p_seccion: p.seccion_id, p_clave: p.clave ?? null });
      if (error) return responder({ error: error.message }, 403);
      if (!data.acceso) return responder({ cuentas: [] });
      const { data: cifrada } = await servicio.rpc("tomar_clave_solicitud", { p_id: p.id });
      return responder({ cuentas: [await crear(data.institucion_id, data.codigo, "estudiante", data.id, data.usuario, data.nombre, [], cifrada)] });
    }

    if (p.accion === "crear_admin") { // solo superadministrador
      const { data, error } = await suyo.rpc("sa_preparar_admin", { p_institucion: p.institucion_id, p_nombre: p.nombre, p_usuario: p.usuario });
      if (error) return responder({ error: error.message }, 403);
      return responder({ cuentas: [await crear(data.institucion_id, data.codigo, "personal", data.id, data.usuario, data.nombre, [data.rol])] });
    }

    if (p.accion === "mi_clave") {
      const mal = claveValida(p.clave);
      if (mal) return responder({ error: mal }, 400);
      const { error } = await servicio.auth.admin.updateUserById(yo, { password: p.clave });
      if (error) return responder({ error: /different|same/i.test(error.message) ? "Usa una clave distinta a la actual." : error.message }, 400);
      await servicio.rpc("aplicar_cuenta", { p_perfil: yo, p_accion: "clave_propia", p_actor: yo });
      return responder({ ok: true });
    }

    if (["clave", "activar", "desactivar", "eliminar"].includes(p.accion)) {
      const { data: cuenta, error } = await suyo.rpc("autorizar_cuenta", { p_perfil: p.perfil_id });
      if (error) return responder({ error: error.message }, 403);
      const anotar = () => servicio.rpc("aplicar_cuenta", { p_perfil: p.perfil_id, p_accion: p.accion, p_actor: yo });
      if (p.accion === "clave") {
        const clave = claveTemporal();
        const { error: e } = await servicio.auth.admin.updateUserById(p.perfil_id, { password: clave });
        if (e) return responder({ error: e.message }, 400);
        const { error: e2 } = await anotar();
        if (e2) return responder({ error: e2.message }, 400);
        return responder({ cuentas: [{ nombre: cuenta.nombre, usuario: cuenta.usuario, clave }] });
      }
      // La base primero: si es el último administrador, aquí se detiene.
      const { error: e2 } = await anotar();
      if (e2) return responder({ error: e2.message }, 400);
      const { error: e } = p.accion === "eliminar"
        ? await servicio.auth.admin.deleteUser(p.perfil_id)
        : await servicio.auth.admin.updateUserById(p.perfil_id, { ban_duration: p.accion === "desactivar" ? "876000h" : "none" });
      if (e) return responder({ error: /administrador/.test(e.message) ? e.message : "No se pudo completar: " + e.message }, 400);
      return responder({ ok: true });
    }
    return responder({ error: "Acción no reconocida." }, 400);
  } catch (e) {
    console.error(e);
    return responder({ error: "Ocurrió un error inesperado." }, 500);
  }
});
