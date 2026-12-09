// =====================================================================
//  CONFIGURACIÓN DE CRUMB
//  Si cambiás de proyecto de Supabase o de dirección, se cambia SOLO acá.
//  Estos datos son públicos por diseño (la seguridad la hacen las reglas
//  RLS de la base). NUNCA pongas acá la clave de Gemini ni la
//  "service_role" / "secret" de Supabase.
// =====================================================================
window.CRUMB_CONFIG = {
  // Supabase → Project Settings → API (o "Connect")
  SUPABASE_URL: "https://prbcaccrdjfebzsqdofy.supabase.co",
  // La "anon public" (empieza con eyJ...) o la "publishable" (sb_publishable_...)
  SUPABASE_KEY: "sb_publishable_-p1ycMUcg7n5kgU-oybNGQ_jRDvmnav",

  // Botón "Volver a Planillas" (dejalo vacío "" para ocultarlo)
  PLANILLAS_URL: "https://gustyaguero21.github.io/planillas-san-nicolas/",

  COLEGIO: "Colegio San Nicolás",
};
