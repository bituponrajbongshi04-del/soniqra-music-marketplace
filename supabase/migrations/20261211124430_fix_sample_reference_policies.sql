-- Separate write permissions from the active-reference read policy to avoid redundant permissive SELECT policies.
drop policy if exists "Only admins manage sample references" on public.sample_reference_library;
drop policy if exists "Only admins insert sample references" on public.sample_reference_library;
drop policy if exists "Only admins update sample references" on public.sample_reference_library;
drop policy if exists "Only admins delete sample references" on public.sample_reference_library;

create policy "Only admins insert sample references"
on public.sample_reference_library for insert to authenticated
with check (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'::public.account_role));

create policy "Only admins update sample references"
on public.sample_reference_library for update to authenticated
using (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'::public.account_role))
with check (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'::public.account_role));

create policy "Only admins delete sample references"
on public.sample_reference_library for delete to authenticated
using (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'::public.account_role));
