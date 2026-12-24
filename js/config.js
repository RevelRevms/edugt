/* Conexión con tu proyecto de Supabase.
   url:   Project Settings → Data API (Project URL).
   llave: Project Settings → API Keys → "Publishable key" (sb_publishable_…).
   Esa llave es pública por diseño: la seguridad la dan las reglas de la base.
   NUNCA pongas aquí la llave "secret" ni "service_role". */
window.CONFIG = {
  url: 'https://eryvwacqjjcohdkmjykf.supabase.co',
  llave: 'sb_publishable_tlcyLUbQNvuGUy07EPEs-w_eYmnldpo',
  funcion: 'gestor-usuarios', // cámbialo solo si la función quedó con otro nombre en su URL
};
