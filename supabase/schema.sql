-- Veera's Chilli Chicken ordering database
-- Run this entire file in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.menu_items (
  id text primary key,
  name text not null,
  detail text not null default '',
  price integer not null check (price >= 0),
  category text not null default 'Chicken',
  available boolean not null default true
);

insert into public.menu_items (id,name,detail,price,category) values
('chilli-100','Chilli Chicken','100 g',60,'Chicken'),
('chilli-250','Chilli Chicken','250 g',150,'Chicken'),
('chilli-500','Chilli Chicken','500 g',300,'Chicken'),
('lolly-pop','Lolly Pop','2 pieces',50,'Chicken'),
('leg-piece','Leg Piece','1 piece',60,'Chicken'),
('quail','காடை','1 piece',80,'Special'),
('dragon','Dragon Chicken','100 g',70,'Chicken')
on conflict (id) do update set name=excluded.name, detail=excluded.detail, price=excluded.price, category=excluded.category;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  access_token uuid not null default gen_random_uuid(),
  customer_name text not null,
  phone text not null,
  payment_method text not null check (payment_method in ('cash','upi')),
  total_amount integer not null check (total_amount >= 0),
  status text not null default 'Received'
    check (status in ('Received','Preparing','Ready','Completed','Cancelled')),
  created_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id text not null references public.menu_items(id),
  product_name text not null,
  quantity integer not null check (quantity between 1 and 50),
  unit_price integer not null check (unit_price >= 0)
);

alter table public.menu_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

drop policy if exists "Public can view available menu" on public.menu_items;
create policy "Public can view available menu" on public.menu_items
for select to anon, authenticated using (available = true);

-- Only authenticated staff with app_metadata.role = 'admin' can read/update orders.
drop policy if exists "Admins can manage orders" on public.orders;
create policy "Admins can manage orders" on public.orders
for all to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admins can manage order items" on public.order_items;
create policy "Admins can manage order items" on public.order_items
for all to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

grant select on public.menu_items to anon, authenticated;
grant select, update on public.orders to authenticated;
grant select on public.order_items to authenticated;

-- Customer-facing order creation. Prices are always read from the database,
-- never trusted from the customer's browser.
create or replace function public.place_order(
  p_customer_name text,
  p_phone text,
  p_payment_method text,
  p_items jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order_id uuid;
  v_token uuid := gen_random_uuid();
  v_number text;
  v_total integer := 0;
  v_item jsonb;
  v_product public.menu_items%rowtype;
  v_qty integer;
begin
  if length(trim(coalesce(p_customer_name,''))) < 1 or length(p_customer_name) > 60 then
    raise exception 'Please enter a valid name';
  end if;
  if p_phone !~ '^[0-9]{10}$' then raise exception 'Please enter a valid 10-digit phone number'; end if;
  if p_payment_method not in ('cash','upi') then raise exception 'Invalid payment method'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1 then
    raise exception 'Your cart is empty';
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'quantity')::integer;
    if v_qty < 1 or v_qty > 50 then raise exception 'Invalid quantity'; end if;
    select * into v_product from public.menu_items
      where id = v_item->>'product_id' and available = true;
    if not found then raise exception 'A selected menu item is unavailable'; end if;
    v_total := v_total + v_product.price * v_qty;
  end loop;

  v_number := 'V' || lpad((floor(random()*9000)+1000)::text,4,'0');
  insert into public.orders(order_number,access_token,customer_name,phone,payment_method,total_amount)
  values(v_number,v_token,trim(p_customer_name),p_phone,p_payment_method,v_total)
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.menu_items where id = v_item->>'product_id' and available = true;
    insert into public.order_items(order_id,product_id,product_name,quantity,unit_price)
    values(v_order_id,v_product.id,v_product.name || ' ' || v_product.detail,v_qty,v_product.price);
  end loop;

  return jsonb_build_object(
    'id',v_order_id,'order_number',v_number,'access_token',v_token,
    'total_amount',v_total,'status','Received'
  );
end;
$$;

create or replace function public.get_order_status(p_order_id uuid, p_access_token uuid)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_build_object('status',status,'order_number',order_number)
  from public.orders where id=p_order_id and access_token=p_access_token;
$$;

revoke all on function public.place_order(text,text,text,jsonb) from public;
revoke all on function public.get_order_status(uuid,uuid) from public;
grant execute on function public.place_order(text,text,text,jsonb) to anon, authenticated;
grant execute on function public.get_order_status(uuid,uuid) to anon, authenticated;

-- Enable Realtime for live admin order refresh.
do $$ begin
  alter publication supabase_realtime add table public.orders;
exception when duplicate_object then null;
when undefined_object then null;
end $$;
