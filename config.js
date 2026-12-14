// =====================================================================
//  CONFIGURACIÓN DE CRUMB
//  Si cambiás de proyecto de Supabase o de dirección, se cambia SOLO acá.
//  Estos datos son públicos por diseño (la seguridad la hacen las reglas
//  RLS de la base). NUNCA pongas acá la clave de Gemini ni la
//  "service_role" / "secret" de Supabase.
// =====================================================================
window.CRUMB_CONFIG = {
  // Es el MISMO proyecto de Supabase que usa Planillas (Project Settings → API Keys)
  SUPABASE_URL: "https://tawsjxtgbdraqdqucmtp.supabase.co",
  // La "anon public" (empieza con eyJ...) o la "publishable" (sb_publishable_...)
  SUPABASE_KEY: "sb_publishable_qgy5gu7FvWhJROm5UT_Qag_gT7c42aN",

  // Botón "Volver a Planillas" (dejalo vacío "" para ocultarlo)
  PLANILLAS_URL: "https://gustyaguero21.github.io/planillas-san-nicolas/",

  COLEGIO: "Colegio San Nicolás",

  // Cada cuántos segundos se actualiza sola la pantalla cuando nadie la está usando
  // (sin parpadeo). 0 = apagado. Ojo: cuanto más bajo, más consultas a Supabase.
  REFRESCO_SEGUNDOS: 5,
};
