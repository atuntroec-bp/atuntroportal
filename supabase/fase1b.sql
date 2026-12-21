-- Portal ATUNTRO · Supabase · Fase 1b: permisos de acceso + movimientos contables por viaje
-- Va después de fase1.sql. Se puede volver a correr. No borra datos cargados a mano:
-- contable_viaje se arma sola a partir de contable_cortes.

-- 1) Permisos de tabla. Las políticas (RLS) deciden qué filas; esto abre la puerta a quien tiene sesión.
grant usage on schema public to authenticated, service_role;
revoke all on public.viajes, public.contable_cortes, public.conc_doc, public.conc_cortes from anon, authenticated;
grant select, insert, update, delete on public.viajes, public.contable_cortes, public.conc_cortes to authenticated;
grant select, insert, update on public.conc_doc to authenticated;
grant all on public.viajes, public.contable_cortes, public.conc_doc, public.conc_cortes to service_role;
grant execute on function public.portal_rol(), public.es_usuario(), public.es_admin(), public.es_master(),
  public.jsonb_poner(jsonb, text[], jsonb) to authenticated, service_role;

-- 2) Una fila por costo, factura o rol de cada viaje, para comparar viajes y usar Power BI.
--    Si el viaje aún no existe en viajes, la fila queda con viaje_id vacío y se enlaza sola al crearlo.
create table if not exists public.contable_viaje (
  id        bigint generated always as identity primary key,
  corte_id  bigint not null references public.contable_cortes(id) on delete cascade,
  viaje_id  uuid references public.viajes(id) on delete set null,
  barco     text not null check (barco in ('MF','MG')),
  numero    integer not null,
  tipo      text not null check (tipo in ('costo','facturacion','rol')),
  categoria text,
  periodo   text,
  valor     numeric not null
);
create index if not exists contable_viaje_corte on public.contable_viaje (corte_id);
create index if not exists contable_viaje_viaje on public.contable_viaje (viaje_id);
alter table public.contable_viaje enable row level security;
drop policy if exists contable_viaje_leer on public.contable_viaje;
create policy contable_viaje_leer on public.contable_viaje for select to authenticated using (public.es_admin());
revoke all on public.contable_viaje from anon, authenticated;
grant select on public.contable_viaje to authenticated;
grant all on public.contable_viaje to service_role;

-- Lista de Firebase: puede llegar como arreglo o como objeto {clave: fila}
create or replace function public.jsonb_filas(v jsonb) returns setof jsonb
language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(v) = 'array' then return query select e from jsonb_array_elements(v) e where jsonb_typeof(e) = 'object';
  elsif jsonb_typeof(v) = 'object' then return query select e.value from jsonb_each(v) e where jsonb_typeof(e.value) = 'object';
  end if;
end $$;

create or replace function public.contable_desglosar() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.contable_viaje where corte_id = new.id;
  insert into public.contable_viaje (corte_id, viaje_id, barco, numero, tipo, categoria, periodo, valor)
  select new.id, vj.id, m.f->>'barco', (m.f->>'viaje')::integer, m.tipo,
         case when m.tipo = 'costo' then coalesce(m.f->>'categoria','Otros') else m.f->>'tipo' end,
         coalesce(m.f->>'fecha', m.f->>'periodo'), (m.f->>'valor')::numeric
  from (
    select 'costo' as tipo, f from public.jsonb_filas(new.datos->'costos_viaje') f
    union all select 'facturacion', f from public.jsonb_filas(new.datos->'facturacion') f
    union all select 'rol', f from public.jsonb_filas(new.datos->'roles') f where f->>'tipo' = 'tripulacion'
  ) m
  left join public.viajes vj on vj.barco = m.f->>'barco' and vj.numero::text = m.f->>'viaje'
  where m.f->>'barco' in ('MF','MG') and m.f->>'viaje' ~ '^[0-9]{1,6}$'
    and m.f->>'valor' ~ '^-?[0-9]+(\.[0-9]+)?([eE][-+]?[0-9]+)?$';
  return null;
end $$;
drop trigger if exists contable_desglosar on public.contable_cortes;
create trigger contable_desglosar after insert or update of datos on public.contable_cortes
  for each row execute function public.contable_desglosar();

create or replace function public.viaje_enlazar() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.contable_viaje set viaje_id = new.id
   where viaje_id is null and barco = new.barco and numero = new.numero;
  return null;
end $$;
drop trigger if exists viaje_enlazar on public.viajes;
create trigger viaje_enlazar after insert on public.viajes
  for each row execute function public.viaje_enlazar();

revoke all on function public.contable_desglosar(), public.viaje_enlazar(), public.jsonb_filas(jsonb) from public, anon, authenticated;
