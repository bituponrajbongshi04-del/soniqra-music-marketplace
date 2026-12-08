-- SONIQRA manual UPI checkout and proof verification. Applied to project uunsupwhrkrwkihotuba on 2026-12-08.
create schema if not exists app_private;
create table if not exists app_private.manual_payment_settings (
 singleton boolean primary key default true check(singleton), enabled boolean not null default false,
 upi_id text, payee_name text, qr_image_url text,
 instructions text not null default 'Scan the QR, pay the exact amount, and submit your UPI reference number and payment screenshot.',
 updated_at timestamptz not null default now(), updated_by uuid references auth.users(id)
);
insert into app_private.manual_payment_settings(singleton) values(true) on conflict(singleton) do nothing;
revoke all on app_private.manual_payment_settings from public,anon,authenticated;

create table if not exists public.manual_payment_proofs (
 id uuid primary key default gen_random_uuid(),
 purchase_id uuid not null unique references public.purchases(id) on delete restrict,
 buyer_id uuid not null references public.profiles(id) on delete restrict,
 utr_reference text not null, screenshot_path text not null,
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 review_note text, reviewed_by uuid references public.profiles(id), reviewed_at timestamptz,
 created_at timestamptz not null default now(),
 constraint manual_payment_utr_format check(utr_reference ~ '^[A-Za-z0-9-]{6,40}$'),
 constraint manual_payment_screenshot_owner check(split_part(screenshot_path,'/',1)=buyer_id::text)
);
create unique index if not exists manual_payment_utr_unique_ci on public.manual_payment_proofs(upper(utr_reference));
create index if not exists manual_payment_proofs_status_created_idx on public.manual_payment_proofs(status,created_at desc);
alter table public.manual_payment_proofs enable row level security;
revoke all on public.manual_payment_proofs from anon,authenticated;
grant select on public.manual_payment_proofs to authenticated;
drop policy if exists "Buyers and admins read manual payment proofs" on public.manual_payment_proofs;
create policy "Buyers and admins read manual payment proofs" on public.manual_payment_proofs for select to authenticated
using (buyer_id=(select auth.uid()) or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'::public.account_role));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('payment-proofs','payment-proofs',false,5242880,array['image/jpeg','image/png','image/webp','application/pdf']),
 ('payment-qr','payment-qr',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "Buyers upload their own payment proofs" on storage.objects;
create policy "Buyers upload their own payment proofs" on storage.objects for insert to authenticated
with check(bucket_id='payment-proofs' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Buyers and admins read payment proofs" on storage.objects;
create policy "Buyers and admins read payment proofs" on storage.objects for select to authenticated
using(bucket_id='payment-proofs' and ((storage.foldername(name))[1]=(select auth.uid())::text or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'::public.account_role)));
drop policy if exists "Admins upload payment QR" on storage.objects;
create policy "Admins upload payment QR" on storage.objects for insert to authenticated
with check(bucket_id='payment-qr' and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'::public.account_role));
drop policy if exists "Admins update payment QR" on storage.objects;
create policy "Admins update payment QR" on storage.objects for update to authenticated
using(bucket_id='payment-qr' and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'::public.account_role))
with check(bucket_id='payment-qr' and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'::public.account_role));
drop policy if exists "Admins delete payment QR" on storage.objects;
create policy "Admins delete payment QR" on storage.objects for delete to authenticated
using(bucket_id='payment-qr' and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'::public.account_role));
drop policy if exists "Public can read payment QR" on storage.objects;
create policy "Public can read payment QR" on storage.objects for select to public using(bucket_id='payment-qr');

create or replace function app_private.read_manual_payment_settings() returns jsonb language sql stable security definer set search_path=''
as $$ select jsonb_build_object('enabled',s.enabled,'upi_id',s.upi_id,'payee_name',s.payee_name,'qr_image_url',s.qr_image_url,'instructions',s.instructions) from app_private.manual_payment_settings s where s.singleton=true; $$;
revoke all on function app_private.read_manual_payment_settings() from public,anon,authenticated;
create or replace function public.get_manual_payment_settings() returns jsonb language sql stable security invoker set search_path=''
as $$ select app_private.read_manual_payment_settings(); $$;
revoke all on function public.get_manual_payment_settings() from public;
grant execute on function public.get_manual_payment_settings() to anon,authenticated;

create or replace function app_private.admin_set_manual_payment_settings(p_enabled boolean,p_upi_id text,p_payee_name text,p_qr_image_url text,p_instructions text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=auth.uid(); v_result jsonb;
begin
 if v_actor is null or not exists(select 1 from public.profiles p where p.id=v_actor and p.role='admin'::public.account_role) then raise exception 'Only an administrator can change manual payment settings' using errcode='42501'; end if;
 if p_enabled and (nullif(trim(p_upi_id),'') is null or nullif(trim(p_payee_name),'') is null or nullif(trim(p_qr_image_url),'') is null) then raise exception 'Add the UPI ID, payee name and QR image before enabling manual payments'; end if;
 if p_upi_id is not null and length(trim(p_upi_id))>120 then raise exception 'UPI ID is too long'; end if;
 if p_payee_name is not null and length(trim(p_payee_name))>100 then raise exception 'Payee name is too long'; end if;
 if p_qr_image_url is not null and length(trim(p_qr_image_url))>1000 then raise exception 'QR image URL is too long'; end if;
 update app_private.manual_payment_settings set enabled=p_enabled,upi_id=nullif(trim(p_upi_id),''),payee_name=nullif(trim(p_payee_name),''),qr_image_url=nullif(trim(p_qr_image_url),''),
 instructions=coalesce(nullif(trim(p_instructions),''),'Scan the QR, pay the exact amount, and submit your UPI reference number and payment screenshot.'),updated_at=now(),updated_by=v_actor where singleton=true;
 select app_private.read_manual_payment_settings() into v_result;
 insert into public.platform_audit_events(actor_id,event_type,entity_type,summary,details) values(v_actor,'manual_payment_settings.updated','payment_settings','Manual UPI payment settings updated',v_result);
 return v_result;
end; $$;
revoke all on function app_private.admin_set_manual_payment_settings(boolean,text,text,text,text) from public,anon,authenticated;
create or replace function public.admin_set_manual_payment_settings(p_enabled boolean,p_upi_id text,p_payee_name text,p_qr_image_url text,p_instructions text)
returns jsonb language sql security invoker set search_path=''
as $$ select app_private.admin_set_manual_payment_settings(p_enabled,p_upi_id,p_payee_name,p_qr_image_url,p_instructions); $$;
revoke all on function public.admin_set_manual_payment_settings(boolean,text,text,text,text) from public,anon;
grant execute on function public.admin_set_manual_payment_settings(boolean,text,text,text,text) to authenticated;

create or replace function app_private.create_manual_purchase(p_license_id uuid) returns uuid language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=auth.uid(); v_license public.track_licenses%rowtype; v_track public.tracks%rowtype; v_id uuid;
begin
 if v_actor is null then raise exception 'Sign in before checkout' using errcode='42501'; end if;
 if not coalesce((app_private.read_manual_payment_settings()->>'enabled')::boolean,false) then raise exception 'Manual UPI checkout is not enabled yet'; end if;
 select * into v_license from public.track_licenses where id=p_license_id and is_available=true;
 if not found then raise exception 'This license is no longer available'; end if;
 select * into v_track from public.tracks where id=v_license.track_id and status='published';
 if not found then raise exception 'This sound is no longer available'; end if;
 if v_license.price_cents<=0 or coalesce(v_license.is_free_nonprofit,false) then raise exception 'Free licenses do not require payment'; end if;
 insert into public.purchases(buyer_id,creator_id,license_id,amount_cents,currency,payment_status) values(v_actor,v_track.creator_id,v_license.id,v_license.price_cents,'INR','pending') returning id into v_id;
 return v_id;
end; $$;
revoke all on function app_private.create_manual_purchase(uuid) from public,anon,authenticated;
create or replace function public.create_manual_purchase(p_license_id uuid) returns uuid language sql security invoker set search_path=''
as $$ select app_private.create_manual_purchase(p_license_id); $$;
revoke all on function public.create_manual_purchase(uuid) from public,anon;
grant execute on function public.create_manual_purchase(uuid) to authenticated;

create or replace function app_private.submit_manual_payment_proof(p_purchase_id uuid,p_utr_reference text,p_screenshot_path text)
returns uuid language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=auth.uid(); v_proof uuid;
begin
 if v_actor is null then raise exception 'Sign in is required'; end if;
 if length(trim(coalesce(p_utr_reference,'')))<6 or length(trim(p_utr_reference))>40 or trim(p_utr_reference)!~'^[A-Za-z0-9-]+$' then raise exception 'Enter a valid UPI transaction reference (6–40 letters or numbers)'; end if;
 if p_screenshot_path is null or split_part(p_screenshot_path,'/',1)<>v_actor::text then raise exception 'Payment screenshot must belong to your account'; end if;
 if not exists(select 1 from storage.objects o where o.bucket_id='payment-proofs' and o.name=p_screenshot_path) then raise exception 'Upload the payment screenshot before submitting'; end if;
 if not exists(select 1 from public.purchases p where p.id=p_purchase_id and p.buyer_id=v_actor and p.payment_status='pending') then raise exception 'Pending purchase not found for your account'; end if;
 insert into public.manual_payment_proofs(purchase_id,buyer_id,utr_reference,screenshot_path) values(p_purchase_id,v_actor,upper(trim(p_utr_reference)),p_screenshot_path) returning id into v_proof;
 return v_proof;
end; $$;
revoke all on function app_private.submit_manual_payment_proof(uuid,text,text) from public,anon,authenticated;
create or replace function public.submit_manual_payment_proof(p_purchase_id uuid,p_utr_reference text,p_screenshot_path text)
returns uuid language sql security invoker set search_path=''
as $$ select app_private.submit_manual_payment_proof(p_purchase_id,p_utr_reference,p_screenshot_path); $$;
revoke all on function public.submit_manual_payment_proof(uuid,text,text) from public,anon;
grant execute on function public.submit_manual_payment_proof(uuid,text,text) to authenticated;

create or replace function app_private.admin_review_manual_payment(p_proof_id uuid,p_approve boolean,p_review_note text default null)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=auth.uid(); v_proof public.manual_payment_proofs%rowtype; v_purchase public.purchases%rowtype;
begin
 if v_actor is null or not exists(select 1 from public.profiles p where p.id=v_actor and p.role='admin'::public.account_role) then raise exception 'Only an administrator can review payment proofs' using errcode='42501'; end if;
 select * into v_proof from public.manual_payment_proofs where id=p_proof_id for update;
 if not found or v_proof.status<>'pending' then raise exception 'This payment proof is no longer pending'; end if;
 select * into v_purchase from public.purchases where id=v_proof.purchase_id for update;
 if not found or v_purchase.payment_status<>'pending' then raise exception 'The linked purchase is not pending'; end if;
 if p_approve then
  update public.purchases set payment_status='paid',provider_reference='UPI:'||v_proof.utr_reference where id=v_purchase.id;
  update public.manual_payment_proofs set status='approved',review_note=nullif(trim(p_review_note),''),reviewed_by=v_actor,reviewed_at=now() where id=p_proof_id;
 else
  update public.purchases set payment_status='failed' where id=v_purchase.id;
  update public.manual_payment_proofs set status='rejected',review_note=nullif(trim(p_review_note),''),reviewed_by=v_actor,reviewed_at=now() where id=p_proof_id;
 end if;
 insert into public.platform_audit_events(actor_id,event_type,entity_type,entity_id,summary,details) values(v_actor,case when p_approve then 'manual_payment.approved' else 'manual_payment.rejected' end,'purchase',v_purchase.id,case when p_approve then 'Manual UPI payment verified' else 'Manual UPI payment rejected' end,jsonb_build_object('proof_id',p_proof_id,'buyer_id',v_proof.buyer_id,'utr_reference',v_proof.utr_reference,'amount_cents',v_purchase.amount_cents,'note',p_review_note));
 return jsonb_build_object('proof_id',p_proof_id,'purchase_id',v_purchase.id,'status',case when p_approve then 'approved' else 'rejected' end);
end; $$;
revoke all on function app_private.admin_review_manual_payment(uuid,boolean,text) from public,anon,authenticated;
create or replace function public.admin_review_manual_payment(p_proof_id uuid,p_approve boolean,p_review_note text default null)
returns jsonb language sql security invoker set search_path=''
as $$ select app_private.admin_review_manual_payment(p_proof_id,p_approve,p_review_note); $$;
revoke all on function public.admin_review_manual_payment(uuid,boolean,text) from public,anon;
grant execute on function public.admin_review_manual_payment(uuid,boolean,text) to authenticated;

create or replace function app_private.get_paid_purchase_download(p_purchase_id uuid) returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=auth.uid(); v_path text; v_title text;
begin
 select t.original_path,t.title into v_path,v_title from public.purchases p join public.track_licenses l on l.id=p.license_id join public.tracks t on t.id=l.track_id
 where p.id=p_purchase_id and p.buyer_id=v_actor and p.payment_status='paid';
 if not found then raise exception 'A verified paid purchase is required to download this license' using errcode='42501'; end if;
 if nullif(v_path,'') is null then raise exception 'The creator has not uploaded a downloadable master for this license'; end if;
 return jsonb_build_object('bucket','track-originals','path',v_path,'title',v_title);
end; $$;
revoke all on function app_private.get_paid_purchase_download(uuid) from public,anon,authenticated;
create or replace function public.get_paid_purchase_download(p_purchase_id uuid) returns jsonb language sql security invoker set search_path=''
as $$ select app_private.get_paid_purchase_download(p_purchase_id); $$;
revoke all on function public.get_paid_purchase_download(uuid) from public,anon;
grant execute on function public.get_paid_purchase_download(uuid) to authenticated;


-- Public RPC wrappers must execute as the function owner so private-schema helpers stay unexposed.
-- Each underlying helper still validates auth.uid() and admin role where required.
create or replace function public.get_manual_payment_settings()
returns jsonb language sql stable security definer set search_path=''
as $$ select app_private.read_manual_payment_settings(); $$;
create or replace function public.admin_set_manual_payment_settings(p_enabled boolean,p_upi_id text,p_payee_name text,p_qr_image_url text,p_instructions text)
returns jsonb language sql security definer set search_path=''
as $$ select app_private.admin_set_manual_payment_settings(p_enabled,p_upi_id,p_payee_name,p_qr_image_url,p_instructions); $$;
create or replace function public.create_manual_purchase(p_license_id uuid)
returns uuid language sql security definer set search_path=''
as $$ select app_private.create_manual_purchase(p_license_id); $$;
create or replace function public.submit_manual_payment_proof(p_purchase_id uuid,p_utr_reference text,p_screenshot_path text)
returns uuid language sql security definer set search_path=''
as $$ select app_private.submit_manual_payment_proof(p_purchase_id,p_utr_reference,p_screenshot_path); $$;
create or replace function public.admin_review_manual_payment(p_proof_id uuid,p_approve boolean,p_review_note text default null)
returns jsonb language sql security definer set search_path=''
as $$ select app_private.admin_review_manual_payment(p_proof_id,p_approve,p_review_note); $$;
create or replace function public.get_paid_purchase_download(p_purchase_id uuid)
returns jsonb language sql security definer set search_path=''
as $$ select app_private.get_paid_purchase_download(p_purchase_id); $$;


-- Allow only administrators to inspect purchase details while reviewing payment proofs.
drop policy if exists "Admins can view all purchases" on public.purchases;
create policy "Admins can view all purchases" on public.purchases for select to authenticated
using(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'::public.account_role));


-- Never accept payment for a licence whose delivery file/rights flow is not ready.
create or replace function app_private.create_manual_purchase(p_license_id uuid)
returns uuid language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=auth.uid(); v_license public.track_licenses%rowtype; v_track public.tracks%rowtype; v_id uuid; v_delivery_path text;
begin
 if v_actor is null then raise exception 'Sign in before checkout' using errcode='42501'; end if;
 if not coalesce((app_private.read_manual_payment_settings()->>'enabled')::boolean,false) then raise exception 'Manual UPI checkout is not enabled yet'; end if;
 select * into v_license from public.track_licenses where id=p_license_id and is_available=true;
 if not found then raise exception 'This license is no longer available'; end if;
 select * into v_track from public.tracks where id=v_license.track_id and status='published';
 if not found then raise exception 'This sound is no longer available'; end if;
 if v_license.price_cents<=0 or coalesce(v_license.is_free_nonprofit,false) then raise exception 'Free licenses do not require payment'; end if;
 if v_license.tier::text in ('trackout','exclusive','custom') then raise exception 'This license type is not available for checkout yet'; end if;
 v_delivery_path:=coalesce(nullif(v_license.delivery_path,''),v_track.original_path);
 if v_license.tier::text='mp3' and lower(v_delivery_path) !~ '\.mp3$' then raise exception 'The creator has not uploaded an MP3 master for this license'; end if;
 if v_license.tier::text='wav' and lower(v_delivery_path) !~ '\.wav$' then raise exception 'The creator has not uploaded a WAV master for this license'; end if;
 if nullif(v_delivery_path,'') is null then raise exception 'The creator has not uploaded a downloadable master for this license'; end if;
 insert into public.purchases(buyer_id,creator_id,license_id,amount_cents,currency,payment_status)
 values(v_actor,v_track.creator_id,v_license.id,v_license.price_cents,'INR','pending') returning id into v_id;
 return v_id;
end; $$;

create or replace function app_private.get_paid_purchase_download(p_purchase_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=auth.uid(); v_path text; v_title text;
begin
 select coalesce(nullif(l.delivery_path,''),t.original_path),t.title into v_path,v_title
 from public.purchases p join public.track_licenses l on l.id=p.license_id join public.tracks t on t.id=l.track_id
 where p.id=p_purchase_id and p.buyer_id=v_actor and p.payment_status='paid';
 if not found then raise exception 'A verified paid purchase is required to download this license' using errcode='42501'; end if;
 if nullif(v_path,'') is null then raise exception 'The creator has not uploaded a downloadable master for this license'; end if;
 return jsonb_build_object('bucket','track-originals','path',v_path,'title',v_title);
end; $$;
