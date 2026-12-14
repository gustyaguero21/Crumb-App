-- =====================================================================
--  CRUMB · Plataforma educativa del Colegio San Nicolás
--  Se corre en el MISMO proyecto de Supabase que Planillas, DESPUÉS del
--  supabase.sql de Planillas: SQL Editor → New query → pegar todo → Run.
--  Se puede volver a correr: no borra datos.
--
--  · Los docentes son los de Planillas (tabla profesores): entran a Crumb
--    con el mismo email y contraseña. El superadmin de Planillas es el
--    superadmin de Crumb.
--  · Los alumnos crean su cuenta con el código de una clase de Crumb y
--    NO pueden ver nada de Planillas.
-- =====================================================================

create schema if not exists extensions;
create extension if not exists vector with schema extensions;
set search_path = public, extensions;

-- ---------------------------------------------------------------------
--  Configuración general (una sola fila)
-- ---------------------------------------------------------------------
create table if not exists public.crumb_config (
  id int primary key default 1 check (id = 1),
  registro_alumnos_abierto boolean not null default true,
  dominio_alumnos text,                       -- ej: 'colegiosannicolas.edu.ar' (vacío = cualquiera)
  limite_mensajes_dia int not null default 30 check (limite_mensajes_dia between 0 and 500),
  actualizado_at timestamptz not null default now()
);

-- Si antes se instaló la primera versión de Crumb (proyecto aparte), se actualiza:
alter table public.crumb_config drop column if exists superadmin_email;
drop function if exists public.crumb_crear_codigo_docente(text, int, int);
drop table if exists public.crumb_codigos_docente cascade;

insert into public.crumb_config (id) values (1) on conflict (id) do nothing;

-- ---------------------------------------------------------------------
--  Perfiles (uno por cuenta)
-- ---------------------------------------------------------------------
create table if not exists public.crumb_perfiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  nombre text not null check (char_length(nombre) between 1 and 80),
  apellido text not null default '' check (char_length(apellido) <= 80),
  rol text not null check (rol in ('superadmin', 'docente', 'alumno')),
  activo boolean not null default true,
  creado_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
--  Clases
-- ---------------------------------------------------------------------
create table if not exists public.crumb_clases (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(nombre) between 1 and 80),
  curso text not null default '' check (char_length(curso) <= 40),
  descripcion text not null default '' check (char_length(descripcion) <= 400),
  codigo text not null unique check (codigo ~ '^[A-Z0-9]{6}$'),
  docente_id uuid references public.crumb_perfiles (id) on delete set null,
  nivel_ayuda text not null default 'migajitas' check (nivel_ayuda in ('preguntas', 'migajitas', 'ejemplos')),
  max_migajitas int not null default 3 check (max_migajitas between 1 and 6),
  color text not null default '#003794' check (color ~ '^#[0-9a-fA-F]{6}$'),
  archivada boolean not null default false,
  creado_at timestamptz not null default now()
);

create table if not exists public.crumb_miembros (
  clase_id uuid not null references public.crumb_clases (id) on delete cascade,
  usuario_id uuid not null references public.crumb_perfiles (id) on delete cascade,
  rol text not null check (rol in ('docente', 'alumno')),
  unido_at timestamptz not null default now(),
  primary key (clase_id, usuario_id)
);
create index if not exists crumb_miembros_usuario on public.crumb_miembros (usuario_id);

-- Primera versión: docente obligatorio. Ahora, si se borra al docente, la clase queda sin docente.
alter table public.crumb_clases alter column docente_id drop not null;
alter table public.crumb_clases drop constraint if exists crumb_clases_docente_id_fkey;
alter table public.crumb_clases add constraint crumb_clases_docente_id_fkey
  foreign key (docente_id) references public.crumb_perfiles (id) on delete set null;

-- ---------------------------------------------------------------------
--  Material del docente y fragmentos para la IA
-- ---------------------------------------------------------------------
create table if not exists public.crumb_materiales (
  id uuid primary key default gen_random_uuid(),
  clase_id uuid not null references public.crumb_clases (id) on delete cascade,
  titulo text not null check (char_length(titulo) between 1 and 160),
  tipo text not null check (tipo in ('archivo', 'link')),
  storage_path text,
  url text check (url is null or url ~* '^https://'),
  mime text,
  tamano bigint,
  usar_en_ia boolean not null default true,
  estado_ia text not null default 'pendiente'
    check (estado_ia in ('pendiente', 'procesando', 'listo', 'error', 'no_aplica')),
  error_ia text,
  subido_por uuid references public.crumb_perfiles (id) on delete set null,
  creado_at timestamptz not null default now(),
  check ((tipo = 'archivo' and storage_path is not null) or (tipo = 'link' and url is not null))
);
create index if not exists crumb_materiales_clase on public.crumb_materiales (clase_id);

-- 768 dimensiones: gemini-embedding-001 con outputDimensionality=768
-- (si usás otro modelo de embeddings, tiene que devolver 768 números).
create table if not exists public.crumb_fragmentos (
  id bigserial primary key,
  material_id uuid not null references public.crumb_materiales (id) on delete cascade,
  clase_id uuid not null references public.crumb_clases (id) on delete cascade,
  orden int not null,
  contenido text not null,
  embedding vector(768)
);
create index if not exists crumb_fragmentos_clase on public.crumb_fragmentos (clase_id);
create index if not exists crumb_fragmentos_emb on public.crumb_fragmentos
  using hnsw (embedding vector_cosine_ops);

-- ---------------------------------------------------------------------
--  Tareas y trabajos (documentos / presentaciones de los alumnos)
-- ---------------------------------------------------------------------
create table if not exists public.crumb_tareas (
  id uuid primary key default gen_random_uuid(),
  clase_id uuid not null references public.crumb_clases (id) on delete cascade,
  titulo text not null check (char_length(titulo) between 1 and 160),
  consigna text not null default '' check (char_length(consigna) <= 4000),
  tipo text not null check (tipo in ('documento', 'presentacion')),
  modo text not null default 'individual' check (modo in ('individual', 'grupal')),
  max_integrantes int not null default 4 check (max_integrantes between 1 and 10),
  permite_canva boolean not null default true,
  vence_at timestamptz,
  creado_por uuid references public.crumb_perfiles (id) on delete set null,
  creado_at timestamptz not null default now()
);
create index if not exists crumb_tareas_clase on public.crumb_tareas (clase_id);

create table if not exists public.crumb_trabajos (
  id uuid primary key default gen_random_uuid(),
  tarea_id uuid not null references public.crumb_tareas (id) on delete cascade,
  clase_id uuid not null references public.crumb_clases (id) on delete cascade,
  titulo text not null check (char_length(titulo) between 1 and 160),
  estado text not null default 'borrador' check (estado in ('borrador', 'entregado', 'devuelto')),
  canva_url text check (canva_url is null or canva_url ~* '^https://([a-z0-9-]+\.)*canva\.(com|link)/'),
  entregado_at timestamptz,
  devolucion text check (char_length(devolucion) <= 4000),
  nota text check (char_length(nota) <= 20),
  creado_por uuid references public.crumb_perfiles (id) on delete set null,
  creado_at timestamptz not null default now(),
  actualizado_at timestamptz not null default now()
);
create index if not exists crumb_trabajos_tarea on public.crumb_trabajos (tarea_id);

create table if not exists public.crumb_trabajo_miembros (
  trabajo_id uuid not null references public.crumb_trabajos (id) on delete cascade,
  usuario_id uuid not null references public.crumb_perfiles (id) on delete cascade,
  tarea_id uuid not null references public.crumb_tareas (id) on delete cascade,
  primary key (trabajo_id, usuario_id),
  unique (tarea_id, usuario_id)              -- un alumno, un trabajo por tarea
);

-- Documentos libres (sin tarea) que se comparten: "editar" o "ver"
alter table public.crumb_trabajos alter column tarea_id drop not null;
alter table public.crumb_trabajos add column if not exists tipo text;
update public.crumb_trabajos tr set tipo = t.tipo from public.crumb_tareas t where t.id = tr.tarea_id and tr.tipo is null;
do $$ begin
  alter table public.crumb_trabajos add constraint crumb_trabajos_tipo check (tipo in ('documento', 'presentacion'));
exception when duplicate_object then null; end $$;
alter table public.crumb_trabajo_miembros alter column tarea_id drop not null;
alter table public.crumb_trabajo_miembros add column if not exists permiso text not null default 'editar';
do $$ begin
  alter table public.crumb_trabajo_miembros add constraint crumb_tm_permiso check (permiso in ('editar', 'ver'));
exception when duplicate_object then null; end $$;

-- Cambios del editor colaborativo (Yjs). Se compactan solos.
create table if not exists public.crumb_doc_cambios (
  id bigserial primary key,
  trabajo_id uuid not null references public.crumb_trabajos (id) on delete cascade,
  cambio text not null check (char_length(cambio) <= 3000000),   -- base64
  autor uuid default auth.uid(),
  creado_at timestamptz not null default now()
);
create index if not exists crumb_doc_cambios_trabajo on public.crumb_doc_cambios (trabajo_id, id);

-- ---------------------------------------------------------------------
--  Chat con Crumb IA e integridad
-- ---------------------------------------------------------------------
create table if not exists public.crumb_chat (
  id bigserial primary key,
  clase_id uuid not null references public.crumb_clases (id) on delete cascade,
  usuario_id uuid not null references public.crumb_perfiles (id) on delete cascade,
  trabajo_id uuid references public.crumb_trabajos (id) on delete cascade,
  autor text not null check (autor in ('alumno', 'crumb')),
  contenido text not null check (char_length(contenido) <= 8000),
  fuentes jsonb,
  creado_at timestamptz not null default now()
);
create index if not exists crumb_chat_usuario on public.crumb_chat (usuario_id, creado_at);
create index if not exists crumb_chat_clase on public.crumb_chat (clase_id, creado_at);

create table if not exists public.crumb_eventos (
  id bigserial primary key,
  clase_id uuid not null references public.crumb_clases (id) on delete cascade,
  trabajo_id uuid references public.crumb_trabajos (id) on delete set null,
  usuario_id uuid not null default auth.uid() references public.crumb_perfiles (id) on delete cascade,
  tipo text not null check (tipo in ('pegar', 'copiar', 'cortar', 'soltar')),
  caracteres int check (caracteres >= 0),
  creado_at timestamptz not null default now()
);
create index if not exists crumb_eventos_clase on public.crumb_eventos (clase_id, creado_at);

-- ---------------------------------------------------------------------
--  Muro de la clase (publicaciones y respuestas)
-- ---------------------------------------------------------------------
alter table public.crumb_clases add column if not exists muro_modo text not null default 'todos';
do $$ begin
  alter table public.crumb_clases add constraint crumb_clases_muro_modo check (muro_modo in ('todos', 'comentar', 'docente'));
exception when duplicate_object then null; end $$;

create table if not exists public.crumb_muro (
  id uuid primary key default gen_random_uuid(),
  clase_id uuid not null references public.crumb_clases (id) on delete cascade,
  autor_id uuid not null default auth.uid() references public.crumb_perfiles (id) on delete cascade,
  texto text not null check (char_length(trim(texto)) between 1 and 4000),
  anuncio boolean not null default false,
  fijado boolean not null default false,
  creado_at timestamptz not null default now()
);
create index if not exists crumb_muro_clase on public.crumb_muro (clase_id, creado_at desc);

create table if not exists public.crumb_muro_respuestas (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.crumb_muro (id) on delete cascade,
  clase_id uuid not null references public.crumb_clases (id) on delete cascade,
  autor_id uuid not null default auth.uid() references public.crumb_perfiles (id) on delete cascade,
  texto text not null check (char_length(trim(texto)) between 1 and 2000),
  creado_at timestamptz not null default now()
);
create index if not exists crumb_muro_resp_post on public.crumb_muro_respuestas (post_id, creado_at);

-- ---------------------------------------------------------------------
--  Notificaciones (las crean solas las acciones de la clase)
-- ---------------------------------------------------------------------
create table if not exists public.crumb_notificaciones (
  id bigserial primary key,
  usuario_id uuid not null references public.crumb_perfiles (id) on delete cascade,
  clase_id uuid references public.crumb_clases (id) on delete cascade,
  tipo text not null,
  titulo text not null,
  texto text not null default '',
  enlace text not null default '#/',
  leida boolean not null default false,
  creado_at timestamptz not null default now()
);
create index if not exists crumb_notif_usuario on public.crumb_notificaciones (usuario_id, creado_at desc);

-- =====================================================================
--  Funciones auxiliares (security definer: leen sin pasar por RLS)
-- =====================================================================
create or replace function public.crumb_rol() returns text
language sql stable security definer set search_path = public as $$
  select rol from crumb_perfiles where id = auth.uid() and activo
$$;

create or replace function public.crumb_es_superadmin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(crumb_rol() = 'superadmin', false)
$$;

create or replace function public.crumb_es_miembro(p_clase uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select crumb_es_superadmin() or exists (
    select 1 from crumb_miembros m join crumb_perfiles p on p.id = m.usuario_id
    where m.clase_id = p_clase and m.usuario_id = auth.uid() and p.activo)
$$;

create or replace function public.crumb_es_docente_de(p_clase uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select crumb_es_superadmin() or exists (
    select 1 from crumb_miembros m join crumb_perfiles p on p.id = m.usuario_id
    where m.clase_id = p_clase and m.usuario_id = auth.uid() and m.rol = 'docente' and p.activo)
$$;

-- ¿Puede EDITAR el trabajo o documento?
create or replace function public.crumb_es_del_trabajo(p_trabajo uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from crumb_trabajo_miembros tm join crumb_perfiles p on p.id = tm.usuario_id
    where tm.trabajo_id = p_trabajo and tm.usuario_id = auth.uid() and tm.permiso = 'editar' and p.activo)
$$;

-- ¿Lo tiene compartido (editar o ver)?
create or replace function public.crumb_tiene_acceso(p_trabajo uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from crumb_trabajo_miembros tm join crumb_perfiles p on p.id = tm.usuario_id
    where tm.trabajo_id = p_trabajo and tm.usuario_id = auth.uid() and p.activo)
$$;

create or replace function public.crumb_puede_ver_trabajo(p_trabajo uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select crumb_tiene_acceso(p_trabajo) or exists (
    select 1 from crumb_trabajos t where t.id = p_trabajo and crumb_es_docente_de(t.clase_id))
$$;

create or replace function public.crumb_comparte_clase(p_usuario uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from crumb_miembros a join crumb_miembros b on a.clase_id = b.clase_id
    where a.usuario_id = auth.uid() and b.usuario_id = p_usuario)
$$;

-- Para las reglas de Storage: la carpeta es el id de la clase (texto)
create or replace function public.crumb_clase_de_ruta(p_nombre text) returns uuid
language plpgsql immutable as $$
begin
  return split_part(p_nombre, '/', 1)::uuid;
exception when others then
  return null;
end $$;

create or replace function public.crumb_norm_codigo(p text) returns text
language sql immutable as $$
  select upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g'))
$$;

create or replace function public.crumb_nuevo_codigo(p_largo int) returns text
language plpgsql volatile as $$
declare
  abc constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  r text := '';
begin
  for i in 1..p_largo loop
    r := r || substr(abc, 1 + floor(random() * length(abc))::int, 1);
  end loop;
  return r;
end $$;

-- =====================================================================
--  Docentes: se copian solos desde la tabla profesores de Planillas
-- =====================================================================
create or replace function public.crumb_desde_profesor() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into crumb_perfiles (id, email, nombre, apellido, rol, activo)
  values (new.id, lower(coalesce(new.email, '')),
          left(coalesce(nullif(trim(new.nombre), ''), nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'Docente'), 80),
          left(coalesce(trim(new.apellido), ''), 80),
          case when new.rol = 'superadmin' then 'superadmin' else 'docente' end,
          coalesce(new.activo, true) and new.rol is distinct from 'preceptor')   -- los preceptores no entran a Crumb
  on conflict (id) do update set
    email = excluded.email, nombre = excluded.nombre, apellido = excluded.apellido,
    rol = excluded.rol, activo = excluded.activo;
  return new;
end $$;
drop trigger if exists crumb_desde_profesor on public.profesores;
create trigger crumb_desde_profesor after insert or update on public.profesores
  for each row execute function public.crumb_desde_profesor();

-- Copiar ahora los docentes que ya existen
insert into public.crumb_perfiles (id, email, nombre, apellido, rol, activo)
select p.id, lower(coalesce(p.email, '')),
       left(coalesce(nullif(trim(p.nombre), ''), nullif(split_part(coalesce(p.email, ''), '@', 1), ''), 'Docente'), 80),
       left(coalesce(trim(p.apellido), ''), 80),
       case when p.rol = 'superadmin' then 'superadmin' else 'docente' end,
       coalesce(p.activo, true) and p.rol is distinct from 'preceptor'
from public.profesores p
on conflict (id) do update set email = excluded.email, nombre = excluded.nombre, apellido = excluded.apellido,
  rol = excluded.rol, activo = excluded.activo;

-- =====================================================================
--  Alumnos: se registran con el código de una clase de Crumb
-- =====================================================================
create or replace function public.crumb_es_codigo_clase(p_codigo text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from crumb_clases where codigo = crumb_norm_codigo(p_codigo) and not archivada)
$$;

-- Lo usa la pantalla de registro para avisar antes de crear la cuenta
create or replace function public.crumb_validar_codigo(p_codigo text, p_email text default null)
returns json language plpgsql stable security definer set search_path = public as $$
declare
  cfg crumb_config;
  cl crumb_clases;
begin
  select * into cfg from crumb_config where id = 1;
  select * into cl from crumb_clases where codigo = crumb_norm_codigo(p_codigo) and not archivada;
  if found then
    if not cfg.registro_alumnos_abierto then
      return json_build_object('tipo', null, 'error', 'El registro de alumnos está cerrado.');
    end if;
    if coalesce(cfg.dominio_alumnos, '') <> '' and p_email is not null
       and lower(split_part(p_email, '@', 2)) <> lower(cfg.dominio_alumnos) then
      return json_build_object('tipo', null, 'error', 'Usá tu email del colegio (@' || cfg.dominio_alumnos || ').');
    end if;
    return json_build_object('tipo', 'alumno', 'clase', cl.nombre, 'curso', cl.curso);
  end if;
  if public.codigo_vigente(p_codigo) is not null then
    return json_build_object('tipo', 'docente');
  end if;
  return json_build_object('tipo', null, 'error', 'El código no existe o ya no está vigente.');
end $$;

create or replace function public.crumb_al_registrarse() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  c text := crumb_norm_codigo(meta ->> 'codigo');
  v_nombre text := left(trim(coalesce(meta ->> 'nombre', '')), 80);
  v_apellido text := left(trim(coalesce(meta ->> 'apellido', '')), 80);
  cfg crumb_config;
  v_clase uuid;
begin
  -- Código de Planillas (docente): ya lo atendió el trigger de Planillas
  if exists (select 1 from profesores where id = new.id) then return new; end if;
  select id into v_clase from crumb_clases where codigo = c and not archivada;
  if v_clase is null then return new; end if;
  select * into cfg from crumb_config where id = 1;
  if not cfg.registro_alumnos_abierto then
    raise exception 'El registro de alumnos está cerrado';
  end if;
  if coalesce(cfg.dominio_alumnos, '') <> '' and lower(split_part(new.email, '@', 2)) <> lower(cfg.dominio_alumnos) then
    raise exception 'Email fuera del dominio del colegio';
  end if;
  if v_nombre = '' then v_nombre := split_part(new.email, '@', 1); end if;
  insert into crumb_perfiles (id, email, nombre, apellido, rol)
  values (new.id, lower(new.email), v_nombre, v_apellido, 'alumno');
  insert into crumb_miembros (clase_id, usuario_id, rol) values (v_clase, new.id, 'alumno');
  return new;
end $$;

drop trigger if exists crumb_al_registrarse on auth.users;
create trigger crumb_al_registrarse after insert on auth.users
  for each row execute function public.crumb_al_registrarse();

-- =====================================================================
--  Cambios en Planillas para convivir con alumnos
--  (los mismos cambios están en el supabase.sql de Planillas actualizado)
-- =====================================================================
-- ¿Es personal del colegio? (tiene fila activa en profesores)
create or replace function public.es_personal()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profesores where id = auth.uid() and activo);
$$;
grant execute on function public.es_personal() to authenticated;

-- Alta al registrarse: el código de invitación de Planillas sigue siendo obligatorio,
-- salvo que sea el código de una clase de Crumb (entonces es un alumno).
create or replace function public.crear_profesor()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  cod text := upper(trim(coalesce(new.raw_user_meta_data ->> 'codigo', '')));
  r   text := public.codigo_vigente(cod);
  es_clase boolean := false;
begin
  if r is null then
    if to_regprocedure('public.crumb_es_codigo_clase(text)') is not null then
      execute 'select public.crumb_es_codigo_clase($1)' into es_clase using cod;
    end if;
    if es_clase then return new; end if;   -- alumno de Crumb: no es profesor
    raise exception 'Código de invitación inválido o vencido';
  end if;
  update public.codigos set usos = usos + 1 where codigo = cod;
  insert into public.profesores (id, nombre, apellido, dni, telefono, email, rol)
  values (new.id, new.raw_user_meta_data ->> 'nombre', new.raw_user_meta_data ->> 'apellido',
          new.raw_user_meta_data ->> 'dni', new.raw_user_meta_data ->> 'telefono', new.email, r)
  on conflict (id) do nothing;
  return new;
end; $$;

-- Los alumnos no ven la lista de profesores ni las mesas, y nadie se crea un perfil a mano
drop policy if exists "prof_leer" on public.profesores;
create policy "prof_leer" on public.profesores for select to authenticated
  using (id = auth.uid() or public.es_personal());
drop policy if exists "prof_alta" on public.profesores;
drop policy if exists "mesas_leer" on public.mesas;
create policy "mesas_leer" on public.mesas for select to authenticated using (public.es_personal());

-- =====================================================================
--  Acciones (RPC) que usa la app
-- =====================================================================

-- Alumno ya registrado se suma a otra clase
create or replace function public.crumb_unirse(p_codigo text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_clase uuid;
begin
  if crumb_rol() is distinct from 'alumno' then raise exception 'Solo los alumnos se unen con código'; end if;
  select id into v_clase from crumb_clases where codigo = crumb_norm_codigo(p_codigo) and not archivada;
  if v_clase is null then raise exception 'El código no existe'; end if;
  insert into crumb_miembros (clase_id, usuario_id, rol) values (v_clase, auth.uid(), 'alumno')
  on conflict do nothing;
  return v_clase;
end $$;

-- Código automático al crear una clase + el docente queda como miembro
create or replace function public.crumb_clase_antes() returns trigger
language plpgsql as $$
begin
  if new.codigo is null or new.codigo = '' then
    loop
      new.codigo := crumb_nuevo_codigo(6);
      exit when not exists (select 1 from crumb_clases where codigo = new.codigo);
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists crumb_clase_antes on public.crumb_clases;
create trigger crumb_clase_antes before insert on public.crumb_clases
  for each row execute function public.crumb_clase_antes();

create or replace function public.crumb_clase_despues() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into crumb_miembros (clase_id, usuario_id, rol) values (new.id, new.docente_id, 'docente')
  on conflict do nothing;
  return new;
end $$;
drop trigger if exists crumb_clase_despues on public.crumb_clases;
create trigger crumb_clase_despues after insert on public.crumb_clases
  for each row execute function public.crumb_clase_despues();

create or replace function public.crumb_regenerar_codigo(p_clase uuid) returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not crumb_es_docente_de(p_clase) then raise exception 'Sin permiso'; end if;
  loop
    c := crumb_nuevo_codigo(6);
    exit when not exists (select 1 from crumb_clases where codigo = c);
  end loop;
  update crumb_clases set codigo = c where id = p_clase;
  return c;
end $$;

-- Pausar o reactivar a un alumno (superadmin o administración de Planillas)
-- Eliminar un alumno para siempre (cuenta, membresías, chats y trabajos que eran solo suyos)
create or replace function public.crumb_borrar_alumno(p_usuario uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_trabajos uuid[];
begin
  if not (crumb_es_superadmin() or public.es_admin()) then raise exception 'Sin permiso'; end if;
  if not exists (select 1 from crumb_perfiles where id = p_usuario and rol = 'alumno') then
    raise exception 'Desde Crumb solo se eliminan alumnos. El personal se gestiona en Planillas.';
  end if;
  -- trabajos donde es el único integrante
  select coalesce(array_agg(tm.trabajo_id), '{}') into v_trabajos
  from crumb_trabajo_miembros tm
  where tm.usuario_id = p_usuario
    and not exists (select 1 from crumb_trabajo_miembros o where o.trabajo_id = tm.trabajo_id and o.usuario_id <> p_usuario);
  delete from crumb_trabajos where id = any(v_trabajos);
  delete from auth.users where id = p_usuario;   -- borra en cascada su perfil, membresías, chats y mensajes
end $$;
revoke all on function public.crumb_borrar_alumno(uuid) from public, anon;
grant execute on function public.crumb_borrar_alumno(uuid) to authenticated;

create or replace function public.crumb_pausar_alumno(p_usuario uuid, p_pausar boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (crumb_es_superadmin() or public.es_admin()) then raise exception 'Sin permiso'; end if;
  if not exists (select 1 from crumb_perfiles where id = p_usuario and rol = 'alumno') then
    raise exception 'Desde Crumb solo se pausan alumnos. El personal se gestiona en Planillas.';
  end if;
  update crumb_perfiles set activo = not p_pausar where id = p_usuario;
  update auth.users set banned_until = case when p_pausar then now() + interval '100 years' else null end where id = p_usuario;
  if p_pausar then
    begin
      delete from auth.sessions where user_id = p_usuario;
    exception when undefined_table then null;
    end;
  end if;
end $$;

-- El alumno abre una tarea: devuelve su trabajo (lo crea si no existe)
create or replace function public.crumb_iniciar_trabajo(p_tarea uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  t crumb_tareas;
  v_trabajo uuid;
  v_nombre text;
begin
  select * into t from crumb_tareas where id = p_tarea;
  if not found then raise exception 'La tarea no existe'; end if;
  if crumb_rol() is distinct from 'alumno' or not crumb_es_miembro(t.clase_id) then
    raise exception 'Solo los alumnos de la clase pueden hacer la tarea';
  end if;
  select trabajo_id into v_trabajo from crumb_trabajo_miembros
  where tarea_id = p_tarea and usuario_id = auth.uid();
  if v_trabajo is not null then return v_trabajo; end if;
  select trim(nombre || ' ' || apellido) into v_nombre from crumb_perfiles where id = auth.uid();
  insert into crumb_trabajos (tarea_id, clase_id, titulo, tipo, creado_por)
  values (p_tarea, t.clase_id, left(t.titulo || ' — ' || v_nombre, 160), t.tipo, auth.uid())
  returning id into v_trabajo;
  insert into crumb_trabajo_miembros (trabajo_id, usuario_id, tarea_id) values (v_trabajo, auth.uid(), p_tarea);
  return v_trabajo;
end $$;

-- Sumar o quitar compañeros de un trabajo grupal
create or replace function public.crumb_agregar_companero(p_trabajo uuid, p_usuario uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  tr crumb_trabajos;
  t crumb_tareas;
  n int;
begin
  select * into tr from crumb_trabajos where id = p_trabajo;
  if not found or not crumb_es_del_trabajo(p_trabajo) then raise exception 'Sin permiso'; end if;
  select * into t from crumb_tareas where id = tr.tarea_id;
  if t.modo <> 'grupal' then raise exception 'Esta tarea es individual'; end if;
  if tr.estado = 'entregado' then raise exception 'El trabajo ya fue entregado'; end if;
  if not exists (select 1 from crumb_miembros where clase_id = tr.clase_id and usuario_id = p_usuario and rol = 'alumno') then
    raise exception 'Esa persona no es alumno de la clase';
  end if;
  if exists (select 1 from crumb_trabajo_miembros where tarea_id = tr.tarea_id and usuario_id = p_usuario) then
    raise exception 'Ya está en otro grupo de esta tarea';
  end if;
  select count(*) into n from crumb_trabajo_miembros where trabajo_id = p_trabajo;
  if n >= t.max_integrantes then raise exception 'El grupo ya está completo'; end if;
  insert into crumb_trabajo_miembros (trabajo_id, usuario_id, tarea_id) values (p_trabajo, p_usuario, tr.tarea_id);
end $$;

create or replace function public.crumb_quitar_companero(p_trabajo uuid, p_usuario uuid) returns void
language plpgsql security definer set search_path = public as $$
declare tr crumb_trabajos;
begin
  select * into tr from crumb_trabajos where id = p_trabajo;
  if not found or not crumb_es_del_trabajo(p_trabajo) then raise exception 'Sin permiso'; end if;
  if tr.estado = 'entregado' then raise exception 'El trabajo ya fue entregado'; end if;
  if (select count(*) from crumb_trabajo_miembros where trabajo_id = p_trabajo) <= 1 then
    raise exception 'El grupo no puede quedar vacío';
  end if;
  delete from crumb_trabajo_miembros where trabajo_id = p_trabajo and usuario_id = p_usuario;
end $$;

create or replace function public.crumb_entregar(p_trabajo uuid, p_canva text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not crumb_es_del_trabajo(p_trabajo) then raise exception 'Sin permiso'; end if;
  update crumb_trabajos
  set estado = 'entregado', entregado_at = now(), actualizado_at = now(),
      canva_url = coalesce(nullif(trim(p_canva), ''), canva_url)
  where id = p_trabajo and tarea_id is not null;
end $$;

create or replace function public.crumb_guardar_canva(p_trabajo uuid, p_canva text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not crumb_es_del_trabajo(p_trabajo) then raise exception 'Sin permiso'; end if;
  update crumb_trabajos set canva_url = nullif(trim(p_canva), ''), actualizado_at = now()
  where id = p_trabajo and estado <> 'entregado';
end $$;

create or replace function public.crumb_devolver(p_trabajo uuid, p_devolucion text, p_nota text) returns void
language plpgsql security definer set search_path = public as $$
declare v_clase uuid;
begin
  select clase_id into v_clase from crumb_trabajos where id = p_trabajo;
  if v_clase is null or not crumb_es_docente_de(v_clase) then raise exception 'Sin permiso'; end if;
  update crumb_trabajos set estado = 'devuelto', devolucion = p_devolucion, nota = p_nota, actualizado_at = now()
  where id = p_trabajo;
end $$;

-- Documentos libres: crear, compartir, quitar acceso, borrar
create or replace function public.crumb_crear_documento(p_clase uuid, p_titulo text, p_tipo text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if not crumb_es_miembro(p_clase) or crumb_rol() is null then raise exception 'No sos parte de esta clase'; end if;
  if p_tipo not in ('documento', 'presentacion') then raise exception 'Tipo inválido'; end if;
  insert into crumb_trabajos (clase_id, titulo, tipo, creado_por)
  values (p_clase, left(coalesce(nullif(trim(p_titulo), ''), case when p_tipo = 'documento' then 'Documento sin título' else 'Presentación sin título' end), 160), p_tipo, auth.uid())
  returning id into v;
  insert into crumb_trabajo_miembros (trabajo_id, usuario_id, permiso) values (v, auth.uid(), 'editar');
  return v;
end $$;

create or replace function public.crumb_compartir(p_trabajo uuid, p_usuario uuid, p_permiso text) returns void
language plpgsql security definer set search_path = public as $$
declare tr crumb_trabajos;
begin
  select * into tr from crumb_trabajos where id = p_trabajo;
  if not found or tr.tarea_id is not null then raise exception 'Solo se comparten documentos libres. En las tareas en grupo usá "Sumar al grupo".'; end if;
  if not (crumb_es_del_trabajo(p_trabajo) or crumb_es_docente_de(tr.clase_id)) then raise exception 'Necesitás poder editar el documento para compartirlo'; end if;
  if p_permiso not in ('editar', 'ver') then raise exception 'Permiso inválido'; end if;
  if not exists (select 1 from crumb_miembros where clase_id = tr.clase_id and usuario_id = p_usuario) then
    raise exception 'Esa persona no es de la clase';
  end if;
  if p_usuario = tr.creado_por then raise exception 'Es quien creó el documento'; end if;
  insert into crumb_trabajo_miembros (trabajo_id, usuario_id, permiso) values (p_trabajo, p_usuario, p_permiso)
  on conflict (trabajo_id, usuario_id) do update set permiso = excluded.permiso;
end $$;

create or replace function public.crumb_quitar_acceso(p_trabajo uuid, p_usuario uuid) returns void
language plpgsql security definer set search_path = public as $$
declare tr crumb_trabajos;
begin
  select * into tr from crumb_trabajos where id = p_trabajo;
  if not found or tr.tarea_id is not null then raise exception 'Solo en documentos libres'; end if;
  if p_usuario = tr.creado_por then raise exception 'No se le puede quitar el acceso a quien lo creó'; end if;
  if not (crumb_es_del_trabajo(p_trabajo) or crumb_es_docente_de(tr.clase_id) or p_usuario = auth.uid()) then
    raise exception 'Sin permiso';
  end if;
  delete from crumb_trabajo_miembros where trabajo_id = p_trabajo and usuario_id = p_usuario;
end $$;

create or replace function public.crumb_borrar_documento(p_trabajo uuid) returns void
language plpgsql security definer set search_path = public as $$
declare tr crumb_trabajos;
begin
  select * into tr from crumb_trabajos where id = p_trabajo;
  if not found or tr.tarea_id is not null then raise exception 'Solo se borran documentos libres'; end if;
  if not (tr.creado_por = auth.uid() or crumb_es_docente_de(tr.clase_id)) then raise exception 'Solo quien lo creó o el docente lo borra'; end if;
  delete from crumb_trabajos where id = p_trabajo;
end $$;

-- Compactar el historial del editor (lo llama la app sola)
create or replace function public.crumb_compactar(p_trabajo uuid, p_estado text, p_hasta bigint) returns void
language plpgsql security definer set search_path = public as $$
declare v_nuevo bigint;
begin
  if not crumb_es_del_trabajo(p_trabajo) then raise exception 'Sin permiso'; end if;
  insert into crumb_doc_cambios (trabajo_id, cambio) values (p_trabajo, p_estado) returning id into v_nuevo;
  delete from crumb_doc_cambios where trabajo_id = p_trabajo and id <= p_hasta and id <> v_nuevo;
end $$;

-- Marca la hora del último cambio del trabajo (como mucho una vez por minuto)
create or replace function public.crumb_doc_tocado() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update crumb_trabajos set actualizado_at = now()
  where id = new.trabajo_id and actualizado_at < now() - interval '1 minute';
  return new;
end $$;
drop trigger if exists crumb_doc_tocado on public.crumb_doc_cambios;
create trigger crumb_doc_tocado after insert on public.crumb_doc_cambios
  for each row execute function public.crumb_doc_tocado();

-- Usado por la Edge Function de Crumb IA (con service role)
-- (la búsqueda en el material está al final, junto con el material de cada tarea)

-- ¿Puede publicar (o responder) en el muro de la clase?
create or replace function public.crumb_muro_puede(p_clase uuid, p_responder boolean) returns boolean
language sql stable security definer set search_path = public as $$
  select crumb_es_docente_de(p_clase) or exists (
    select 1 from crumb_clases c
    where c.id = p_clase and not c.archivada and crumb_es_miembro(p_clase)
      and (c.muro_modo = 'todos' or (p_responder and c.muro_modo = 'comentar')))
$$;

-- La respuesta queda en la misma clase que la publicación
create or replace function public.crumb_muro_resp_antes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select clase_id into new.clase_id from crumb_muro where id = new.post_id;
  return new;
end $$;
drop trigger if exists crumb_muro_resp_antes on public.crumb_muro_respuestas;
create trigger crumb_muro_resp_antes before insert on public.crumb_muro_respuestas
  for each row execute function public.crumb_muro_resp_antes();

-- Solo el docente marca anuncios
create or replace function public.crumb_muro_antes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not crumb_es_docente_de(new.clase_id) then new.anuncio := false; new.fijado := false; end if;
  return new;
end $$;
drop trigger if exists crumb_muro_antes on public.crumb_muro;
create trigger crumb_muro_antes before insert on public.crumb_muro
  for each row execute function public.crumb_muro_antes();

-- ---------------------------------------------------------------------
--  Avisos automáticos
-- ---------------------------------------------------------------------
-- Manda un aviso a los integrantes de una clase con cierto rol (menos a quien lo generó)
create or replace function public.crumb_avisar_clase(p_clase uuid, p_rol text, p_excepto uuid,
  p_tipo text, p_titulo text, p_texto text, p_enlace text) returns void
language sql security definer set search_path = public as $$
  insert into crumb_notificaciones (usuario_id, clase_id, tipo, titulo, texto, enlace)
  select m.usuario_id, p_clase, p_tipo, left(p_titulo, 200), left(coalesce(p_texto, ''), 300), p_enlace
  from crumb_miembros m join crumb_perfiles pf on pf.id = m.usuario_id
  where m.clase_id = p_clase and m.rol = p_rol and pf.activo and m.usuario_id is distinct from p_excepto
$$;

create or replace function public.crumb_nombre(p_usuario uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(trim(nombre || ' ' || apellido), 'Alguien') from crumb_perfiles where id = p_usuario
$$;

-- 1) Tarea nueva → alumnos
create or replace function public.crumb_aviso_tarea() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_clase text;
begin
  select nombre into v_clase from crumb_clases where id = new.clase_id;
  perform crumb_avisar_clase(new.clase_id, 'alumno', new.creado_por, 'tarea',
    'Nueva tarea en ' || v_clase, new.titulo ||
      case when new.vence_at is not null then ' · entrega ' || to_char(new.vence_at at time zone 'America/Argentina/Buenos_Aires', 'DD/MM HH24:MI') else '' end,
    '#/tarea/' || new.id);
  return new;
end $$;
drop trigger if exists crumb_aviso_tarea on public.crumb_tareas;
create trigger crumb_aviso_tarea after insert on public.crumb_tareas
  for each row execute function public.crumb_aviso_tarea();

-- 2) Publicación en el muro → si la escribe un alumno, al docente; si la escribe el docente, a los alumnos
create or replace function public.crumb_aviso_muro() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_clase text;
  v_docente boolean;
begin
  select nombre into v_clase from crumb_clases where id = new.clase_id;
  select exists (select 1 from crumb_miembros where clase_id = new.clase_id and usuario_id = new.autor_id and rol = 'docente')
    into v_docente;
  if v_docente then
    perform crumb_avisar_clase(new.clase_id, 'alumno', new.autor_id, 'muro',
      (case when new.anuncio then 'Anuncio' else 'Nueva publicación' end) || ' en ' || v_clase,
      crumb_nombre(new.autor_id) || ': ' || new.texto, '#/clase/' || new.clase_id || '/muro');
  else
    perform crumb_avisar_clase(new.clase_id, 'docente', new.autor_id, 'muro',
      crumb_nombre(new.autor_id) || ' publicó en ' || v_clase, new.texto, '#/clase/' || new.clase_id || '/muro');
  end if;
  return new;
end $$;
drop trigger if exists crumb_aviso_muro on public.crumb_muro;
create trigger crumb_aviso_muro after insert on public.crumb_muro
  for each row execute function public.crumb_aviso_muro();

-- 3) Respuesta en el muro → al autor de la publicación
create or replace function public.crumb_aviso_respuesta() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_autor uuid;
begin
  select autor_id into v_autor from crumb_muro where id = new.post_id;
  if v_autor is not null and v_autor <> new.autor_id then
    insert into crumb_notificaciones (usuario_id, clase_id, tipo, titulo, texto, enlace)
    values (v_autor, new.clase_id, 'respuesta', crumb_nombre(new.autor_id) || ' respondió tu publicación',
            left(new.texto, 300), '#/clase/' || new.clase_id || '/muro');
  end if;
  return new;
end $$;
drop trigger if exists crumb_aviso_respuesta on public.crumb_muro_respuestas;
create trigger crumb_aviso_respuesta after insert on public.crumb_muro_respuestas
  for each row execute function public.crumb_aviso_respuesta();

-- 4) Entrega → docentes   5) Devolución → integrantes del trabajo
create or replace function public.crumb_aviso_trabajo() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_tarea text;
  v_quienes text;
begin
  if new.estado is not distinct from old.estado then return new; end if;
  select titulo into v_tarea from crumb_tareas where id = new.tarea_id;
  if new.estado = 'entregado' then
    select string_agg(crumb_nombre(usuario_id), ', ') || case when count(*) > 1 then ' entregaron' else ' entregó' end
      into v_quienes from crumb_trabajo_miembros where trabajo_id = new.id;
    perform crumb_avisar_clase(new.clase_id, 'docente', null, 'entrega',
      coalesce(v_quienes, 'Un alumno entregó'), v_tarea, '#/trabajo/' || new.id);
  elsif new.estado = 'devuelto' then
    insert into crumb_notificaciones (usuario_id, clase_id, tipo, titulo, texto, enlace)
    select tm.usuario_id, new.clase_id, 'devolucion', 'Tu profe devolvió tu trabajo',
           v_tarea || case when coalesce(new.nota, '') <> '' then ' · Nota: ' || new.nota else '' end, '#/trabajo/' || new.id
    from crumb_trabajo_miembros tm where tm.trabajo_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists crumb_aviso_trabajo on public.crumb_trabajos;
create trigger crumb_aviso_trabajo after update of estado on public.crumb_trabajos
  for each row execute function public.crumb_aviso_trabajo();

-- 6) Te compartieron un documento o te sumaron a un grupo
create or replace function public.crumb_aviso_compartido() returns trigger
language plpgsql security definer set search_path = public as $$
declare tr crumb_trabajos; v_tarea text;
begin
  select * into tr from crumb_trabajos where id = new.trabajo_id;
  if tr.creado_por is null or new.usuario_id = tr.creado_por or new.usuario_id = auth.uid() then return new; end if;
  if tr.tarea_id is null then
    insert into crumb_notificaciones (usuario_id, clase_id, tipo, titulo, texto, enlace)
    values (new.usuario_id, tr.clase_id, 'compartido',
            crumb_nombre(coalesce(auth.uid(), tr.creado_por)) || ' compartió un ' || case when tr.tipo = 'presentacion' then 'presentación' else 'documento' end || ' con vos',
            tr.titulo || case when new.permiso = 'ver' then ' (solo lectura)' else '' end, '#/trabajo/' || tr.id);
  else
    select titulo into v_tarea from crumb_tareas where id = tr.tarea_id;
    insert into crumb_notificaciones (usuario_id, clase_id, tipo, titulo, texto, enlace)
    values (new.usuario_id, tr.clase_id, 'compartido', crumb_nombre(coalesce(auth.uid(), tr.creado_por)) || ' te sumó a su grupo', v_tarea, '#/trabajo/' || tr.id);
  end if;
  return new;
end $$;
drop trigger if exists crumb_aviso_compartido on public.crumb_trabajo_miembros;
create trigger crumb_aviso_compartido after insert on public.crumb_trabajo_miembros
  for each row execute function public.crumb_aviso_compartido();

-- Lista de la clase con nombres (para docentes y para armar grupos)
create or replace function public.crumb_integrantes(p_clase uuid)
returns table (usuario_id uuid, nombre text, apellido text, email text, rol text, unido_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.nombre, p.apellido,
         case when crumb_es_docente_de(p_clase) then p.email else null end,
         m.rol, m.unido_at
  from crumb_miembros m join crumb_perfiles p on p.id = m.usuario_id
  where m.clase_id = p_clase and crumb_es_miembro(p_clase) and p.activo
  order by m.rol, p.apellido, p.nombre
$$;

-- =====================================================================
--  Seguridad por filas (RLS)
-- =====================================================================
alter table public.crumb_config enable row level security;
alter table public.crumb_perfiles enable row level security;
alter table public.crumb_clases enable row level security;
alter table public.crumb_miembros enable row level security;
alter table public.crumb_materiales enable row level security;
alter table public.crumb_fragmentos enable row level security;
alter table public.crumb_tareas enable row level security;
alter table public.crumb_trabajos enable row level security;
alter table public.crumb_trabajo_miembros enable row level security;
alter table public.crumb_doc_cambios enable row level security;
alter table public.crumb_chat enable row level security;
alter table public.crumb_eventos enable row level security;
alter table public.crumb_muro enable row level security;
alter table public.crumb_muro_respuestas enable row level security;
alter table public.crumb_notificaciones enable row level security;

do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies
           where schemaname = 'public' and tablename like 'crumb\_%' loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- Configuración
create policy leer on public.crumb_config for select to authenticated using (true);
create policy editar on public.crumb_config for update to authenticated
  using (crumb_es_superadmin()) with check (crumb_es_superadmin());

-- Perfiles: el propio, compañeros de clase, y el superadmin todos
create policy leer on public.crumb_perfiles for select to authenticated
  using (id = auth.uid() or crumb_es_superadmin() or crumb_comparte_clase(id));


-- Clases
create policy leer on public.crumb_clases for select to authenticated
  using (crumb_es_miembro(id) or (docente_id = auth.uid() and crumb_rol() is not null));
create policy crear on public.crumb_clases for insert to authenticated
  with check (docente_id = auth.uid() and crumb_rol() in ('docente', 'superadmin'));
create policy editar on public.crumb_clases for update to authenticated
  using (crumb_es_docente_de(id)) with check (crumb_es_docente_de(id));
create policy borrar on public.crumb_clases for delete to authenticated
  using (crumb_es_superadmin() or docente_id = auth.uid());

-- Miembros
create policy leer on public.crumb_miembros for select to authenticated
  using (usuario_id = auth.uid() or crumb_es_miembro(clase_id));
create policy sacar on public.crumb_miembros for delete to authenticated
  using (crumb_es_docente_de(clase_id) and rol = 'alumno');

-- Material
create policy leer on public.crumb_materiales for select to authenticated
  using (crumb_es_miembro(clase_id));
create policy crear on public.crumb_materiales for insert to authenticated
  with check (crumb_es_docente_de(clase_id));
create policy editar on public.crumb_materiales for update to authenticated
  using (crumb_es_docente_de(clase_id)) with check (crumb_es_docente_de(clase_id));
create policy borrar on public.crumb_materiales for delete to authenticated
  using (crumb_es_docente_de(clase_id));

-- Fragmentos: los lee solo la Edge Function (service role). El docente ve cuántos hay.
create policy leer_docente on public.crumb_fragmentos for select to authenticated
  using (crumb_es_docente_de(clase_id));

-- Tareas
create policy leer on public.crumb_tareas for select to authenticated
  using (crumb_es_miembro(clase_id));
create policy crear on public.crumb_tareas for insert to authenticated
  with check (crumb_es_docente_de(clase_id));
create policy editar on public.crumb_tareas for update to authenticated
  using (crumb_es_docente_de(clase_id)) with check (crumb_es_docente_de(clase_id));
create policy borrar on public.crumb_tareas for delete to authenticated
  using (crumb_es_docente_de(clase_id));

-- Trabajos (se crean y cambian por las funciones de arriba)
create policy leer on public.crumb_trabajos for select to authenticated
  using (crumb_puede_ver_trabajo(id));
create policy renombrar on public.crumb_trabajos for update to authenticated
  using (crumb_es_del_trabajo(id) and estado <> 'entregado')
  with check (crumb_es_del_trabajo(id) and estado <> 'entregado');

create policy leer on public.crumb_trabajo_miembros for select to authenticated
  using (crumb_puede_ver_trabajo(trabajo_id));

-- Cambios del editor: leen los del trabajo y el docente; escriben solo los del trabajo
create policy leer on public.crumb_doc_cambios for select to authenticated
  using (crumb_puede_ver_trabajo(trabajo_id));
create policy escribir on public.crumb_doc_cambios for insert to authenticated
  with check (
    crumb_es_del_trabajo(trabajo_id)
    and autor = auth.uid()
    and exists (select 1 from crumb_trabajos t where t.id = trabajo_id and t.estado <> 'entregado'));

-- Chat: lo escribe la Edge Function. Lo lee el alumno y el docente de la clase.
create policy leer on public.crumb_chat for select to authenticated
  using (usuario_id = auth.uid() or crumb_es_docente_de(clase_id));

-- Integridad
create policy registrar on public.crumb_eventos for insert to authenticated
  with check (usuario_id = auth.uid() and crumb_es_miembro(clase_id));
create policy leer on public.crumb_eventos for select to authenticated
  using (usuario_id = auth.uid() or crumb_es_docente_de(clase_id));

-- Muro: lo ve toda la clase; publica según el modo que elige el docente
create policy leer on public.crumb_muro for select to authenticated
  using (crumb_es_miembro(clase_id));
create policy publicar on public.crumb_muro for insert to authenticated
  with check (autor_id = auth.uid() and crumb_muro_puede(clase_id, false));
create policy fijar on public.crumb_muro for update to authenticated
  using (crumb_es_docente_de(clase_id)) with check (crumb_es_docente_de(clase_id));
create policy borrar on public.crumb_muro for delete to authenticated
  using (autor_id = auth.uid() or crumb_es_docente_de(clase_id));

create policy leer on public.crumb_muro_respuestas for select to authenticated
  using (crumb_es_miembro(clase_id));
create policy responder on public.crumb_muro_respuestas for insert to authenticated
  with check (autor_id = auth.uid() and exists (select 1 from crumb_muro m where m.id = post_id and crumb_muro_puede(m.clase_id, true)));
create policy borrar on public.crumb_muro_respuestas for delete to authenticated
  using (autor_id = auth.uid() or crumb_es_docente_de(clase_id));

-- Notificaciones: cada uno ve, marca y borra las suyas
create policy leer on public.crumb_notificaciones for select to authenticated using (usuario_id = auth.uid());
create policy marcar on public.crumb_notificaciones for update to authenticated
  using (usuario_id = auth.uid()) with check (usuario_id = auth.uid());
create policy borrar on public.crumb_notificaciones for delete to authenticated using (usuario_id = auth.uid());

-- =====================================================================
--  Permisos de la API (columna por columna donde importa)
-- =====================================================================
revoke all on
  public.crumb_config, public.crumb_perfiles, public.crumb_clases,
  public.crumb_miembros, public.crumb_materiales, public.crumb_fragmentos, public.crumb_tareas,
  public.crumb_trabajos, public.crumb_trabajo_miembros, public.crumb_doc_cambios,
  public.crumb_chat, public.crumb_eventos, public.crumb_muro, public.crumb_muro_respuestas,
  public.crumb_notificaciones
  from anon, authenticated;

grant select on
  public.crumb_config, public.crumb_perfiles, public.crumb_clases, public.crumb_miembros,
  public.crumb_materiales, public.crumb_fragmentos, public.crumb_tareas, public.crumb_trabajos,
  public.crumb_trabajo_miembros, public.crumb_doc_cambios, public.crumb_chat, public.crumb_eventos,
  public.crumb_muro, public.crumb_muro_respuestas, public.crumb_notificaciones
  to authenticated;

grant update (registro_alumnos_abierto, dominio_alumnos, limite_mensajes_dia, actualizado_at)
  on public.crumb_config to authenticated;
grant insert (nombre, curso, descripcion, docente_id, nivel_ayuda, max_migajitas, color)
  on public.crumb_clases to authenticated;
grant update (nombre, curso, descripcion, nivel_ayuda, max_migajitas, color, archivada, muro_modo)
  on public.crumb_clases to authenticated;
grant insert (clase_id, texto, anuncio) on public.crumb_muro to authenticated;
grant update (fijado) on public.crumb_muro to authenticated;
grant delete on public.crumb_muro to authenticated;
grant insert (post_id, texto) on public.crumb_muro_respuestas to authenticated;
grant delete on public.crumb_muro_respuestas to authenticated;
grant update (leida) on public.crumb_notificaciones to authenticated;
grant delete on public.crumb_notificaciones to authenticated;
grant delete on public.crumb_clases to authenticated;
grant delete on public.crumb_miembros to authenticated;
grant insert (clase_id, titulo, tipo, storage_path, url, mime, tamano, usar_en_ia, estado_ia, subido_por)
  on public.crumb_materiales to authenticated;
grant update (titulo, usar_en_ia) on public.crumb_materiales to authenticated;
grant delete on public.crumb_materiales to authenticated;
grant insert (clase_id, titulo, consigna, tipo, modo, max_integrantes, permite_canva, vence_at, creado_por)
  on public.crumb_tareas to authenticated;
grant update (titulo, consigna, modo, max_integrantes, permite_canva, vence_at)
  on public.crumb_tareas to authenticated;
grant delete on public.crumb_tareas to authenticated;
grant update (titulo) on public.crumb_trabajos to authenticated;
grant insert (trabajo_id, cambio) on public.crumb_doc_cambios to authenticated;
grant insert (clase_id, trabajo_id, tipo, caracteres) on public.crumb_eventos to authenticated;
grant usage, select on all sequences in schema public to authenticated;

grant all on
  public.crumb_config, public.crumb_perfiles, public.crumb_clases,
  public.crumb_miembros, public.crumb_materiales, public.crumb_fragmentos, public.crumb_tareas,
  public.crumb_trabajos, public.crumb_trabajo_miembros, public.crumb_doc_cambios,
  public.crumb_chat, public.crumb_eventos, public.crumb_muro, public.crumb_muro_respuestas,
  public.crumb_notificaciones
  to service_role;
grant usage, select on all sequences in schema public to service_role;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as firma from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'crumb\_%' loop
    execute format('revoke execute on function %s from public, anon', f.firma);
    execute format('grant execute on function %s to authenticated, service_role', f.firma);
  end loop;
end $$;
grant execute on function public.crumb_validar_codigo(text, text) to anon;

-- =====================================================================
--  Tiempo real (editor colaborativo)
-- =====================================================================
do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and tablename = 'crumb_doc_cambios') then
    alter publication supabase_realtime add table public.crumb_doc_cambios;
  end if;
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and tablename = 'crumb_muro') then
    alter publication supabase_realtime add table public.crumb_muro;
  end if;
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and tablename = 'crumb_muro_respuestas') then
    alter publication supabase_realtime add table public.crumb_muro_respuestas;
  end if;
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and tablename = 'crumb_notificaciones') then
    alter publication supabase_realtime add table public.crumb_notificaciones;
  end if;
end $$;

-- =====================================================================
--  Archivos (Storage): bucket privado, carpeta = id de la clase
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit)
values ('crumb-material', 'crumb-material', false, 26214400)     -- 25 MB por archivo
on conflict (id) do nothing;

drop policy if exists crumb_material_leer on storage.objects;
drop policy if exists crumb_material_subir on storage.objects;
drop policy if exists crumb_material_borrar on storage.objects;

create policy crumb_material_leer on storage.objects for select to authenticated
  using (bucket_id = 'crumb-material' and public.crumb_es_miembro(public.crumb_clase_de_ruta(name)));
create policy crumb_material_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'crumb-material' and public.crumb_es_docente_de(public.crumb_clase_de_ruta(name)));
create policy crumb_material_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'crumb-material' and public.crumb_es_docente_de(public.crumb_clase_de_ruta(name)));

-- Imágenes de documentos y presentaciones: carpeta = id del trabajo
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('crumb-trabajos', 'crumb-trabajos', false, 8388608, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;
drop policy if exists crumb_trabajos_leer on storage.objects;
drop policy if exists crumb_trabajos_subir on storage.objects;
create policy crumb_trabajos_leer on storage.objects for select to authenticated
  using (bucket_id = 'crumb-trabajos' and public.crumb_puede_ver_trabajo(public.crumb_clase_de_ruta(name)));
create policy crumb_trabajos_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'crumb-trabajos' and public.crumb_es_del_trabajo(public.crumb_clase_de_ruta(name)));


-- (del SQL anterior; acá queda por si no lo corriste)
alter table public.crumb_materiales add column if not exists tarea_id uuid references public.crumb_tareas (id) on delete set null;

-- Qué material de la clase usa cada tarea
create table if not exists public.crumb_tarea_materiales (
  tarea_id uuid not null references public.crumb_tareas (id) on delete cascade,
  material_id uuid not null references public.crumb_materiales (id) on delete cascade,
  primary key (tarea_id, material_id)
);
create index if not exists crumb_tarea_materiales_material on public.crumb_tarea_materiales (material_id);

-- La tarea y el material tienen que ser de la misma clase
create or replace function public.crumb_tarea_material_ok() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from crumb_tareas t join crumb_materiales m on m.clase_id = t.clase_id
                 where t.id = new.tarea_id and m.id = new.material_id) then
    raise exception 'El material no es de la clase de esta tarea';
  end if;
  return new;
end $$;
drop trigger if exists crumb_tarea_material_ok on public.crumb_tarea_materiales;
create trigger crumb_tarea_material_ok before insert or update on public.crumb_tarea_materiales
  for each row execute function public.crumb_tarea_material_ok();

alter table public.crumb_tarea_materiales enable row level security;
drop policy if exists leer on public.crumb_tarea_materiales;
drop policy if exists crear on public.crumb_tarea_materiales;
drop policy if exists borrar on public.crumb_tarea_materiales;
create policy leer on public.crumb_tarea_materiales for select to authenticated
  using (exists (select 1 from public.crumb_tareas t where t.id = tarea_id and public.crumb_es_miembro(t.clase_id)));
create policy crear on public.crumb_tarea_materiales for insert to authenticated
  with check (exists (select 1 from public.crumb_tareas t where t.id = tarea_id and public.crumb_es_docente_de(t.clase_id)));
create policy borrar on public.crumb_tarea_materiales for delete to authenticated
  using (exists (select 1 from public.crumb_tareas t where t.id = tarea_id and public.crumb_es_docente_de(t.clase_id)));
revoke all on public.crumb_tarea_materiales from anon, authenticated;
grant select, insert, delete on public.crumb_tarea_materiales to authenticated;
grant all on public.crumb_tarea_materiales to service_role;

-- Si con la versión anterior se subió material "dentro" de una tarea, pasa a la pestaña Material y queda elegido en la tarea
insert into public.crumb_tarea_materiales (tarea_id, material_id)
  select tarea_id, id from public.crumb_materiales where tarea_id is not null
  on conflict do nothing;
update public.crumb_materiales set tarea_id = null where tarea_id is not null;
drop trigger if exists crumb_material_tarea_ok on public.crumb_materiales;

-- Indicaciones del profe para Crumb IA y si Crumb usa el material en esta tarea (los alumnos NO lo leen)
create table if not exists public.crumb_tareas_ia (
  tarea_id uuid primary key references public.crumb_tareas (id) on delete cascade,
  instrucciones text not null default '' check (char_length(instrucciones) <= 6000),
  actualizado_at timestamptz not null default now()
);
alter table public.crumb_tareas_ia add column if not exists usar_ia boolean not null default true;
alter table public.crumb_tareas_ia enable row level security;
drop policy if exists docente on public.crumb_tareas_ia;
create policy docente on public.crumb_tareas_ia for all to authenticated
  using (exists (select 1 from public.crumb_tareas t where t.id = tarea_id and public.crumb_es_docente_de(t.clase_id)))
  with check (exists (select 1 from public.crumb_tareas t where t.id = tarea_id and public.crumb_es_docente_de(t.clase_id)));
revoke all on public.crumb_tareas_ia from anon, authenticated;
grant select, delete on public.crumb_tareas_ia to authenticated;
grant insert (tarea_id, instrucciones, usar_ia, actualizado_at), update (tarea_id, instrucciones, usar_ia, actualizado_at) on public.crumb_tareas_ia to authenticated;
grant all on public.crumb_tareas_ia to service_role;

-- Búsqueda en el material: de toda la clase, o solo el elegido para una tarea
drop function if exists public.crumb_buscar_fragmentos(uuid, vector, int);
create or replace function public.crumb_buscar_fragmentos(p_clase uuid, p_embedding vector(768), p_cantidad int default 6, p_tarea uuid default null)
returns table (id bigint, material_id uuid, titulo text, contenido text, similitud float)
language sql stable set search_path = public, extensions as $$
  select f.id, f.material_id, m.titulo, f.contenido, 1 - (f.embedding <=> p_embedding) as similitud
  from crumb_fragmentos f join crumb_materiales m on m.id = f.material_id
  where f.clase_id = p_clase and f.embedding is not null
    and (case when p_tarea is null then m.usar_en_ia
              else exists (select 1 from crumb_tarea_materiales tm where tm.tarea_id = p_tarea and tm.material_id = m.id) end)
  order by f.embedding <=> p_embedding
  limit least(p_cantidad, 12)
$$;
revoke all on function public.crumb_buscar_fragmentos(uuid, vector, int, uuid) from public, anon;
grant execute on function public.crumb_buscar_fragmentos(uuid, vector, int, uuid) to authenticated, service_role;

-- =====================================================================
--  Directivos (ven todas las clases) y preceptores sin acceso
-- =====================================================================

-- ---------- Preceptores: no entran a Crumb (por si no se corrió preceptores.sql)
create or replace function public.crumb_desde_profesor() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into crumb_perfiles (id, email, nombre, apellido, rol, activo)
  values (new.id, lower(coalesce(new.email, '')),
          left(coalesce(nullif(trim(new.nombre), ''), nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'Docente'), 80),
          left(coalesce(trim(new.apellido), ''), 80),
          case when new.rol = 'superadmin' then 'superadmin' else 'docente' end,
          coalesce(new.activo, true) and new.rol is distinct from 'preceptor')   -- los preceptores no entran a Crumb
  on conflict (id) do update set
    email = excluded.email, nombre = excluded.nombre, apellido = excluded.apellido,
    rol = excluded.rol, activo = excluded.activo;
  return new;
end $$;
update public.crumb_perfiles cp set activo = false
  from public.profesores p where p.id = cp.id and p.rol = 'preceptor' and cp.activo;

-- ---------- Directivos
alter table public.crumb_perfiles add column if not exists directivo boolean not null default false;

create or replace function public.crumb_es_directivo() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select directivo from crumb_perfiles where id = auth.uid() and activo and rol in ('docente', 'superadmin')), false)
$$;

-- Puede VER la clase: miembros, superadmin y directivos
create or replace function public.crumb_puede_ver_clase(p_clase uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select crumb_es_miembro(p_clase) or crumb_es_directivo()
$$;

create or replace function public.crumb_puede_ver_trabajo(p_trabajo uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select crumb_tiene_acceso(p_trabajo) or exists (
    select 1 from crumb_trabajos t where t.id = p_trabajo and (crumb_es_docente_de(t.clase_id) or crumb_es_directivo()))
$$;

-- El superadmin marca o desmarca directivos (solo personal del colegio, no alumnos)
create or replace function public.crumb_fijar_directivo(p_usuario uuid, p_valor boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not crumb_es_superadmin() then raise exception 'Sin permiso'; end if;
  if not exists (select 1 from crumb_perfiles where id = p_usuario and rol in ('docente', 'superadmin') and activo) then
    raise exception 'Solo se puede elegir como directivo a personal activo del colegio';
  end if;
  update crumb_perfiles set directivo = coalesce(p_valor, false) where id = p_usuario;
end $$;

-- Lectura: los directivos ven todas las clases (solo leer; para escribir siguen valiendo las reglas de siempre)
drop policy if exists leer on public.crumb_clases;
create policy leer on public.crumb_clases for select to authenticated
  using (crumb_puede_ver_clase(id) or (docente_id = auth.uid() and crumb_rol() is not null));
drop policy if exists leer on public.crumb_miembros;
create policy leer on public.crumb_miembros for select to authenticated
  using (usuario_id = auth.uid() or crumb_puede_ver_clase(clase_id));
drop policy if exists leer on public.crumb_materiales;
create policy leer on public.crumb_materiales for select to authenticated using (crumb_puede_ver_clase(clase_id));
drop policy if exists leer on public.crumb_tareas;
create policy leer on public.crumb_tareas for select to authenticated using (crumb_puede_ver_clase(clase_id));
drop policy if exists leer on public.crumb_muro;
create policy leer on public.crumb_muro for select to authenticated using (crumb_puede_ver_clase(clase_id));
drop policy if exists leer on public.crumb_muro_respuestas;
create policy leer on public.crumb_muro_respuestas for select to authenticated using (crumb_puede_ver_clase(clase_id));
drop policy if exists leer on public.crumb_tarea_materiales;
create policy leer on public.crumb_tarea_materiales for select to authenticated
  using (exists (select 1 from public.crumb_tareas t where t.id = tarea_id and public.crumb_puede_ver_clase(t.clase_id)));
-- Perfiles: el directivo ve los nombres de alumnos y docentes
drop policy if exists leer on public.crumb_perfiles;
create policy leer on public.crumb_perfiles for select to authenticated
  using (id = auth.uid() or crumb_es_superadmin() or crumb_es_directivo() or crumb_comparte_clase(id));
-- Archivos del material
drop policy if exists crumb_material_leer on storage.objects;
create policy crumb_material_leer on storage.objects for select to authenticated
  using (bucket_id = 'crumb-material' and public.crumb_puede_ver_clase(public.crumb_clase_de_ruta(name)));

grant execute on function public.crumb_es_directivo(), public.crumb_puede_ver_clase(uuid), public.crumb_fijar_directivo(uuid, boolean) to authenticated;
revoke execute on function public.crumb_fijar_directivo(uuid, boolean) from anon, public;

-- Lista de integrantes de una clase: también para directivos (sin emails)
create or replace function public.crumb_integrantes(p_clase uuid)
returns table (usuario_id uuid, nombre text, apellido text, email text, rol text, unido_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.nombre, p.apellido,
         case when crumb_es_docente_de(p_clase) then p.email else null end,
         m.rol, m.unido_at
  from crumb_miembros m join crumb_perfiles p on p.id = m.usuario_id
  where m.clase_id = p_clase and crumb_puede_ver_clase(p_clase) and p.activo
  order by m.rol, p.apellido, p.nombre
$$;

-- Los chats de Crumb IA de un trabajo se borran con el trabajo (y con la tarea)
alter table public.crumb_chat drop constraint if exists crumb_chat_trabajo_id_fkey;
alter table public.crumb_chat add constraint crumb_chat_trabajo_id_fkey
  foreign key (trabajo_id) references public.crumb_trabajos (id) on delete cascade;
