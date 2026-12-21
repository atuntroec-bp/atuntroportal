-- ════════════════════════════════════════════════════════════════
-- Portal ATUNTRO · Supabase · Fase 1 (viajes + contable + conciliación)
-- Se corre una vez en el editor SQL. Se puede volver a correr: no borra datos.
-- El rol viene del token de Firebase (marca portal_rol puesta por la tarea
-- "Permisos Supabase"). Sin marca, la base no entrega nada.
-- ════════════════════════════════════════════════════════════════

-- ── Roles del portal ─────────────────────────────────────────────
create or replace function public.portal_rol() returns text
language sql stable as $$ select coalesce(auth.jwt() ->> 'portal_rol', '') $$;
create or replace function public.es_usuario() returns boolean
language sql stable as $$ select public.portal_rol() <> '' $$;
create or replace function public.es_admin() returns boolean
language sql stable as $$ select public.portal_rol() in ('admin','master') $$;
create or replace function public.es_master() returns boolean
language sql stable as $$ select public.portal_rol() = 'master' $$;

-- ── Viajes: el eje de todo. Barco + número, nunca el número solo ─
create table if not exists public.viajes (
  id              uuid primary key default gen_random_uuid(),
  barco           text not null check (barco in ('MF','MG')),   -- MF María Fátima · MG María de Gracia
  numero          integer not null check (numero > 0),
  arribo          date,
  descarga        date,
  zarpe_previsto  date,          -- la primera fecha de zarpe que se puso
  zarpe           date,          -- el zarpe real (si se demora, sigue siendo el mismo viaje)
  estado          text not null default 'preparacion' check (estado in ('preparacion','en_faena','cerrado')),
  prueba          boolean not null default false,               -- viaje 999 y similares: fuera de los análisis
  creado_en       timestamptz not null default now(),
  creado_por      text default (auth.jwt() ->> 'sub'),
  unique (barco, numero)
);
alter table public.viajes enable row level security;
drop policy if exists viajes_leer on public.viajes;
create policy viajes_leer on public.viajes for select to authenticated using (public.es_usuario());
drop policy if exists viajes_master on public.viajes;
create policy viajes_master on public.viajes for all to authenticated using (public.es_master()) with check (public.es_master());

-- ── Dashboard Contable: cada carga de Tucán queda como corte histórico ─
create table if not exists public.contable_cortes (
  id          bigint generated always as identity primary key,
  corte       date,
  datos       jsonb not null,
  cargado_en  timestamptz not null default now(),
  cargado_por text default (auth.jwt() ->> 'sub')
);
create index if not exists contable_cortes_reciente on public.contable_cortes (cargado_en desc);
alter table public.contable_cortes enable row level security;
drop policy if exists contable_leer on public.contable_cortes;
create policy contable_leer on public.contable_cortes for select to authenticated using (public.es_admin());
drop policy if exists contable_crear on public.contable_cortes;
create policy contable_crear on public.contable_cortes for insert to authenticated with check (public.es_admin());
drop policy if exists contable_editar on public.contable_cortes;
create policy contable_editar on public.contable_cortes for update to authenticated using (public.es_admin()) with check (public.es_admin());
drop policy if exists contable_borrar on public.contable_cortes;
create policy contable_borrar on public.contable_cortes for delete to authenticated using (public.es_master());

-- ── Conciliación: un documento vivo + cortes guardados ───────────
create table if not exists public.conc_doc (
  id              integer primary key default 1 check (id = 1),
  datos           jsonb not null default '{}'::jsonb,   -- {actual:{secs,upd}, prestamos, combustible}
  actualizado     timestamptz not null default now(),
  actualizado_por text default (auth.jwt() ->> 'sub')
);
alter table public.conc_doc enable row level security;
drop policy if exists conc_doc_leer on public.conc_doc;
create policy conc_doc_leer on public.conc_doc for select to authenticated using (public.es_admin());
drop policy if exists conc_doc_crear on public.conc_doc;
create policy conc_doc_crear on public.conc_doc for insert to authenticated with check (public.es_admin());
drop policy if exists conc_doc_editar on public.conc_doc;
create policy conc_doc_editar on public.conc_doc for update to authenticated using (public.es_admin()) with check (public.es_admin());

create table if not exists public.conc_cortes (
  id         text primary key default gen_random_uuid()::text,
  datos      jsonb not null,             -- {f,u,k,ts,nota,tot,data} igual que en Firebase
  creado_en  timestamptz not null default now(),
  creado_por text default (auth.jwt() ->> 'sub')
);
alter table public.conc_cortes enable row level security;
drop policy if exists conc_cortes_leer on public.conc_cortes;
create policy conc_cortes_leer on public.conc_cortes for select to authenticated using (public.es_admin());
drop policy if exists conc_cortes_crear on public.conc_cortes;
create policy conc_cortes_crear on public.conc_cortes for insert to authenticated with check (public.es_admin());
drop policy if exists conc_cortes_master on public.conc_cortes;
create policy conc_cortes_master on public.conc_cortes for update to authenticated using (public.es_master()) with check (public.es_master());
drop policy if exists conc_cortes_borrar on public.conc_cortes;
create policy conc_cortes_borrar on public.conc_cortes for delete to authenticated using (public.es_master());

-- Cambios por ruta, igual que Firebase update(): {'actual/secs/bancos/rows/abc': {...}, 'x/y': null}
-- Se aplica todo junto (o nada) y respeta los permisos de quien llama.
create or replace function public.jsonb_poner(doc jsonb, ruta text[], valor jsonb) returns jsonb
language plpgsql immutable as $$
declare k text; hijo jsonb;
begin
  if array_length(ruta,1) is null then return valor; end if;
  k := ruta[1];
  if doc is null or jsonb_typeof(doc) <> 'object' then doc := '{}'::jsonb; end if;
  hijo := public.jsonb_poner(doc -> k, ruta[2:], valor);
  if hijo is null or hijo = 'null'::jsonb then return doc - k; end if;
  return jsonb_set(doc, array[k], hijo, true);
end $$;

create or replace function public.conc_actualizar(cambios jsonb) returns void
language plpgsql security invoker as $$
declare r record; d jsonb;
begin
  if not public.es_admin() then raise exception 'sin permiso'; end if;
  insert into public.conc_doc (id) values (1) on conflict (id) do nothing;
  select datos into d from public.conc_doc where id = 1 for update;
  for r in select key, value from jsonb_each(cambios) loop
    d := public.jsonb_poner(d, string_to_array(trim(both '/' from r.key), '/'), r.value);
  end loop;
  update public.conc_doc set datos = d, actualizado = now(), actualizado_por = auth.jwt() ->> 'sub' where id = 1;
end $$;
revoke all on function public.conc_actualizar(jsonb) from public, anon;
grant execute on function public.conc_actualizar(jsonb) to authenticated;

-- ── En vivo (como Firebase): avisar cambios al portal ─────────────
do $$ begin
  begin alter publication supabase_realtime add table public.conc_doc; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.conc_cortes; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.contable_cortes; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.viajes; exception when duplicate_object then null; end;
end $$;
