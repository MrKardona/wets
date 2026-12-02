-- ════════════════════════════════════════════════════════════════════
-- Wets (tienda de suplementos): ajustes de publicaciones desde el panel.
--
-- Vive en el proyecto "la-wets-pedidos", pero en su propio esquema
-- privado "tienda", aparte de los pedidos de comida (esquema "lawets").
--
-- CÓMO INSTALARLO: en el proyecto de Supabase abre "SQL Editor", pega
-- TODO este archivo y dale "Run". Solo se corre una vez.
--
-- Qué guarda: solo los productos que se cambian desde el panel. Un producto
-- sin fila sale con el precio del catálogo (datos/productos.mjs, encargo.json).
--   precio  → precio de venta (COP)
--   antes   → precio tachado (null = sin precio tachado)
--   estado  → 'visible' | 'agotado' (se ve pero no se puede comprar) | 'oculto'
-- ════════════════════════════════════════════════════════════════════

create extension if not exists pgcrypto with schema extensions;

create schema if not exists tienda;
revoke all on schema tienda from public, anon, authenticated;

create table tienda.publicaciones (
  id           text primary key check (id ~ '^[a-z0-9][a-z0-9-]{1,119}$'),
  precio       integer not null check (precio between 1000 and 20000000),
  antes        integer check (antes is null or antes between 1000 and 20000000),
  estado       text not null default 'visible' check (estado in ('visible', 'agotado', 'oculto')),
  actualizado  timestamptz not null default now()
);
comment on table tienda.publicaciones is 'Cambios hechos en el panel de Wets. La tienda los lee con public.tienda_ajustes().';

create table tienda.acceso (
  id         boolean primary key default true check (id),
  clave_hash text not null,
  creado_en  timestamptz not null default now()
);
comment on table tienda.acceso is 'Clave del panel de la tienda Wets (una sola fila, bcrypt).';

create table tienda.intentos (
  ts timestamptz not null default now()
);
create index intentos_ts_idx on tienda.intentos (ts);

alter table tienda.publicaciones enable row level security;
alter table tienda.acceso        enable row level security;
alter table tienda.intentos      enable row level security;

-- ¿La clave es correcta? null si lo es; si no, el motivo (y registra el fallo).
create function tienda.clave_ok(p_clave text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_hash text;
begin
  if (select count(*) from tienda.intentos where ts > now() - interval '10 minutes') >= 15 then
    return 'Demasiados intentos. Espera 10 minutos.';
  end if;
  select clave_hash into v_hash from tienda.acceso;
  if v_hash is null then
    return 'El panel aún no tiene clave.';
  end if;
  if p_clave is null or length(p_clave) > 72 or extensions.crypt(p_clave, v_hash) <> v_hash then
    insert into tienda.intentos default values;
    delete from tienda.intentos where ts < now() - interval '1 day';
    return 'Clave incorrecta.';
  end if;
  return null;
end $$;
revoke all on function tienda.clave_ok(text) from public, anon, authenticated;

-- ── Tienda pública: { "id": { "pr": 79900, "a": 99900, "es": "agotado" }, ... } ──
create function public.tienda_ajustes() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(id, jsonb_strip_nulls(jsonb_build_object(
    'pr', precio,
    'a',  coalesce(antes, 0),
    'es', case when estado = 'visible' then null else estado end))), '{}'::jsonb)
  from tienda.publicaciones;
$$;

-- ── Panel privado ───────────────────────────────────────────────────
create function public.tienda_panel_estado() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('configurado', exists (select 1 from tienda.acceso));
$$;

-- Solo funciona mientras el panel no tenga clave (primera vez).
create function public.tienda_panel_crear_clave(p_clave text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from tienda.acceso) then
    return jsonb_build_object('ok', false, 'error', 'El panel ya tiene clave.');
  end if;
  if p_clave is null or length(p_clave) not between 8 and 72 then
    return jsonb_build_object('ok', false, 'error', 'La clave debe tener al menos 8 caracteres.');
  end if;
  insert into tienda.acceso (clave_hash) values (extensions.crypt(p_clave, extensions.gen_salt('bf', 9)))
  on conflict (id) do nothing;
  return jsonb_build_object('ok', true);
end $$;

create function public.tienda_panel_cambiar_clave(p_clave text, p_nueva text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_error text := tienda.clave_ok(p_clave);
begin
  if v_error is not null then return jsonb_build_object('ok', false, 'error', v_error); end if;
  if p_nueva is null or length(p_nueva) not between 8 and 72 then
    return jsonb_build_object('ok', false, 'error', 'La clave nueva debe tener al menos 8 caracteres.');
  end if;
  update tienda.acceso set clave_hash = extensions.crypt(p_nueva, extensions.gen_salt('bf', 9));
  return jsonb_build_object('ok', true);
end $$;

create function public.tienda_panel_ajustes(p_clave text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_error text := tienda.clave_ok(p_clave);
begin
  if v_error is not null then return jsonb_build_object('ok', false, 'error', v_error); end if;
  return jsonb_build_object('ok', true, 'ajustes', coalesce((
    select jsonb_object_agg(id, jsonb_build_object('precio', precio, 'antes', antes, 'estado', estado, 'actualizado', actualizado))
    from tienda.publicaciones), '{}'::jsonb));
end $$;

-- p_cambios: [{ "id": "...", "precio": 79900, "antes": null, "estado": "visible" }, ...]
-- Con "restablecer": true se borra la fila y el producto vuelve al precio del catálogo.
create function public.tienda_panel_guardar(p_clave text, p_cambios jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_error text := tienda.clave_ok(p_clave);
  c jsonb;
  v_n integer := 0;
begin
  if v_error is not null then return jsonb_build_object('ok', false, 'error', v_error); end if;
  if p_cambios is null or jsonb_typeof(p_cambios) <> 'array' or jsonb_array_length(p_cambios) not between 1 and 600 then
    return jsonb_build_object('ok', false, 'error', 'No hay cambios válidos.');
  end if;
  -- Primero se valida todo; si algo falla no se guarda nada.
  for c in select * from jsonb_array_elements(p_cambios) loop
    if jsonb_typeof(c) <> 'object' or coalesce(c->>'id', '') !~ '^[a-z0-9][a-z0-9-]{1,119}$' then
      return jsonb_build_object('ok', false, 'error', 'Producto inválido.');
    end if;
    continue when coalesce(c->>'restablecer', '') = 'true';
    if coalesce(c->>'precio', '') !~ '^[0-9]{4,8}$' or (c->>'precio')::integer not between 1000 and 20000000 then
      return jsonb_build_object('ok', false, 'error', 'Precio inválido en ' || (c->>'id') || '.');
    end if;
    if c->>'antes' is not null and (c->>'antes' !~ '^[0-9]{4,8}$' or (c->>'antes')::integer <= (c->>'precio')::integer) then
      return jsonb_build_object('ok', false, 'error', 'El precio tachado debe ser mayor que el precio en ' || (c->>'id') || '.');
    end if;
    if coalesce(c->>'estado', 'visible') not in ('visible', 'agotado', 'oculto') then
      return jsonb_build_object('ok', false, 'error', 'Estado inválido.');
    end if;
  end loop;
  for c in select * from jsonb_array_elements(p_cambios) loop
    if coalesce(c->>'restablecer', '') = 'true' then
      delete from tienda.publicaciones where id = c->>'id';
    else
      insert into tienda.publicaciones (id, precio, antes, estado, actualizado)
      values (c->>'id', (c->>'precio')::integer, (c->>'antes')::integer, coalesce(c->>'estado', 'visible'), now())
      on conflict (id) do update set precio = excluded.precio, antes = excluded.antes,
                                     estado = excluded.estado, actualizado = now();
    end if;
    v_n := v_n + 1;
  end loop;
  if (select count(*) from tienda.publicaciones) > 3000 then
    raise exception 'Demasiados productos guardados.';
  end if;
  return jsonb_build_object('ok', true, 'guardados', v_n);
end $$;

revoke all on function public.tienda_ajustes() from public;
revoke all on function public.tienda_panel_estado() from public;
revoke all on function public.tienda_panel_crear_clave(text) from public;
revoke all on function public.tienda_panel_cambiar_clave(text, text) from public;
revoke all on function public.tienda_panel_ajustes(text) from public;
revoke all on function public.tienda_panel_guardar(text, jsonb) from public;
grant execute on function public.tienda_ajustes() to anon, authenticated;
grant execute on function public.tienda_panel_estado() to anon, authenticated;
grant execute on function public.tienda_panel_crear_clave(text) to anon, authenticated;
grant execute on function public.tienda_panel_cambiar_clave(text, text) to anon, authenticated;
grant execute on function public.tienda_panel_ajustes(text) to anon, authenticated;
grant execute on function public.tienda_panel_guardar(text, jsonb) to anon, authenticated;
