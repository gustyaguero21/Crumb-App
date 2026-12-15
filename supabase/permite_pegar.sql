-- Crumb: el profe puede permitir copiar y pegar en una tarea (por defecto sigue bloqueado)
alter table public.crumb_tareas add column if not exists permite_pegar boolean not null default false;
grant insert (permite_pegar) on public.crumb_tareas to authenticated;
grant update (permite_pegar) on public.crumb_tareas to authenticated;
