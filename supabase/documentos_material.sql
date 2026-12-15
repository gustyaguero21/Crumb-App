-- Crumb: los documentos que crea el profe se pueden usar como material de la clase y de las tareas.
-- Correr una vez en el SQL Editor del proyecto (el mismo de Planillas).

alter table public.crumb_materiales add column if not exists documento_id uuid
  references public.crumb_trabajos (id) on delete cascade;

-- Nuevo tipo de material: 'documento' (un documento de Crumb)
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.crumb_materiales'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) ilike '%tipo%' loop
    execute format('alter table public.crumb_materiales drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.crumb_materiales add constraint crumb_materiales_tipo_check
  check (tipo in ('archivo', 'link', 'documento'));
alter table public.crumb_materiales add constraint crumb_materiales_datos_check
  check ((tipo = 'archivo' and storage_path is not null)
      or (tipo = 'link' and url is not null)
      or (tipo = 'documento' and documento_id is not null));

-- Cada documento se agrega una sola vez como material
create unique index if not exists crumb_materiales_documento
  on public.crumb_materiales (documento_id) where documento_id is not null;

-- Solo documentos (no tareas de alumnos) de la misma clase, creados por un docente de esa clase
create or replace function public.crumb_material_documento_ok() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.documento_id is null then return new; end if;
  if not exists (
    select 1 from crumb_trabajos t
    join crumb_miembros mi on mi.clase_id = t.clase_id and mi.usuario_id = t.creado_por and mi.rol = 'docente'
    where t.id = new.documento_id and t.clase_id = new.clase_id and t.tarea_id is null and t.tipo = 'documento'
  ) then
    raise exception 'Solo se pueden usar como material los documentos del docente de esta clase';
  end if;
  return new;
end $$;
drop trigger if exists crumb_material_documento_ok on public.crumb_materiales;
create trigger crumb_material_documento_ok before insert or update on public.crumb_materiales
  for each row execute function public.crumb_material_documento_ok();

grant insert (documento_id) on public.crumb_materiales to authenticated;

-- Los alumnos de la clase pueden LEER (no editar) un documento que es material
create or replace function public.crumb_puede_ver_trabajo(p_trabajo uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select crumb_tiene_acceso(p_trabajo)
    or exists (select 1 from crumb_trabajos t where t.id = p_trabajo and (crumb_es_docente_de(t.clase_id) or crumb_es_directivo()))
    or exists (select 1 from crumb_materiales m where m.documento_id = p_trabajo and crumb_puede_ver_clase(m.clase_id))
$$;
