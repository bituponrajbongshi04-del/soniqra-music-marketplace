-- Admin-managed homepage copy, brand artwork and accent color.
create table if not exists public.platform_site_settings (
  singleton boolean primary key default true check (singleton),
  hero_eyebrow text not null default 'THE SOUND OF WHAT''S NEXT',
  hero_title text not null default 'Your next sound',
  hero_highlight text not null default 'starts here.',
  hero_subtitle text not null default 'Discover original beats, connect with creators, and find the sound that moves your next project.',
  hero_image_url text,
  brand_logo_url text,
  announcement_badge text,
  accent_color text not null default '#9b7cff',
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);
insert into public.platform_site_settings(singleton) values(true) on conflict(singleton) do nothing;
alter table public.platform_site_settings enable row level security;
drop policy if exists "Public can read published site settings" on public.platform_site_settings;
create policy "Public can read published site settings" on public.platform_site_settings for select to anon, authenticated using (true);
revoke insert, update, delete on public.platform_site_settings from anon, authenticated;
grant select on public.platform_site_settings to anon, authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('site-assets','site-assets',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=true,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp'];
drop policy if exists "Admins upload site assets" on storage.objects;
create policy "Admins upload site assets" on storage.objects for insert to authenticated
with check (bucket_id='site-assets' and exists (select 1 from public.profiles p where p.id=auth.uid() and p.role='admin'::public.account_role));

create or replace function public.admin_update_site_settings(
 p_hero_eyebrow text,p_hero_title text,p_hero_highlight text,p_hero_subtitle text,
 p_hero_image_url text,p_brand_logo_url text,p_announcement_badge text,p_accent_color text
) returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=auth.uid(); v_result jsonb;
begin
 if v_actor is null or not exists(select 1 from public.profiles p where p.id=v_actor and p.role='admin'::public.account_role) then
  raise exception 'Only the primary administrator can update site appearance' using errcode='42501';
 end if;
 if length(coalesce(p_hero_eyebrow,''))>80 or length(coalesce(p_hero_title,''))>100 or length(coalesce(p_hero_highlight,''))>100 or length(coalesce(p_hero_subtitle,''))>400 or length(coalesce(p_announcement_badge,''))>80 then
  raise exception 'One or more homepage text fields are too long';
 end if;
 if p_accent_color !~ '^#[0-9A-Fa-f]{6}$' then raise exception 'Choose a valid six-digit accent color'; end if;
 if coalesce(p_hero_image_url,'')<>'' and p_hero_image_url not like 'https://%' then raise exception 'Homepage artwork must use a secure HTTPS URL'; end if;
 if coalesce(p_brand_logo_url,'')<>'' and p_brand_logo_url not like 'https://%' then raise exception 'Brand logo must use a secure HTTPS URL'; end if;
 insert into public.platform_site_settings(singleton,hero_eyebrow,hero_title,hero_highlight,hero_subtitle,hero_image_url,brand_logo_url,announcement_badge,accent_color,updated_at,updated_by)
 values(true,trim(p_hero_eyebrow),trim(p_hero_title),trim(p_hero_highlight),trim(p_hero_subtitle),nullif(trim(p_hero_image_url),''),nullif(trim(p_brand_logo_url),''),nullif(trim(p_announcement_badge),''),p_accent_color,now(),v_actor)
 on conflict(singleton) do update set hero_eyebrow=excluded.hero_eyebrow,hero_title=excluded.hero_title,hero_highlight=excluded.hero_highlight,hero_subtitle=excluded.hero_subtitle,hero_image_url=excluded.hero_image_url,brand_logo_url=excluded.brand_logo_url,announcement_badge=excluded.announcement_badge,accent_color=excluded.accent_color,updated_at=now(),updated_by=v_actor;
 select jsonb_build_object('hero_eyebrow',hero_eyebrow,'hero_title',hero_title,'hero_highlight',hero_highlight,'hero_subtitle',hero_subtitle,'hero_image_url',hero_image_url,'brand_logo_url',brand_logo_url,'announcement_badge',announcement_badge,'accent_color',accent_color,'updated_at',updated_at) into v_result from public.platform_site_settings where singleton=true;
 insert into public.platform_audit_events(actor_id,event_type,entity_type,summary,details) values(v_actor,'site_settings.updated','platform_settings','Homepage appearance updated',v_result);
 return v_result;
end; $$;
revoke all on function public.admin_update_site_settings(text,text,text,text,text,text,text,text) from public, anon;
grant execute on function public.admin_update_site_settings(text,text,text,text,text,text,text,text) to authenticated;
