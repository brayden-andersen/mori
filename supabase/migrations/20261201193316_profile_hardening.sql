-- Profile hardening (1 Dec 2026). Approved by Brayden in conversation ("do it all").
-- Applied to production with apply_migration (name: profile_hardening, version 20261201193316).
-- This copy drops each constraint first ("if exists"), so it's safe to run twice; otherwise it's
-- what was applied.
--
-- 1. Signed-out visitors (anon) lose every privilege on profiles. Row-level security already
--    stopped them; this removes the grants as well (defence in depth). Members lose privileges the
--    API never uses: TRUNCATE, TRIGGER, REFERENCES and DELETE (there's no delete policy; accounts
--    are deleted through auth.users, which cascades).
-- 2. Fields only the database sets, whatever the browser sends:
--      created_at  fixed when the profile is made
--      age         follows the date of birth (the directory shows it, so it can't be typed in);
--                  older profiles without a date of birth keep the age they had
--    (alongside sprint_rating and sprint_reviews, which this trigger already protected).
-- 3. The age check allows 16 to 120 (it stopped at 80, while sign-up accepts people up to 100).
-- 4. Length limits on profile text and lists, set above what the forms allow; photo and LinkedIn
--    addresses must be https. Every existing row was checked against them first.

revoke all on table public.profiles from anon;
revoke truncate, trigger, references, delete on table public.profiles from authenticated;

create or replace function public.protect_profile_stats()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Members (and anyone signed out) can't set these; the backend (service role) can.
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.sprint_rating := null;
      new.sprint_reviews := 0;
      new.created_at := now();
    else
      new.sprint_rating := old.sprint_rating;
      new.sprint_reviews := old.sprint_reviews;
      new.created_at := old.created_at;
    end if;
    if new.birth_date is not null then
      new.age := extract(year from pg_catalog.age(current_date::timestamp, new.birth_date::timestamp))::int;
    elsif tg_op = 'UPDATE' then
      new.age := old.age;
    else
      new.age := null;
    end if;
  end if;
  return new;
end;
$$;

comment on function public.protect_profile_stats() is
  'Members can''t set sprint_rating, sprint_reviews, created_at or age: the database keeps them (age follows birth_date).';

alter table public.profiles
  drop constraint if exists profiles_age_check,
  drop constraint if exists profiles_text_limits,
  drop constraint if exists profiles_list_limits,
  drop constraint if exists profiles_avatar_url_check,
  drop constraint if exists profiles_cover_url_length,
  drop constraint if exists profiles_linkedin_url_check;
alter table public.profiles
  add constraint profiles_age_check check (age between 16 and 120),
  add constraint profiles_text_limits check (
    char_length(first_name) <= 80
    and char_length(last_name) <= 80
    and char_length(headline) <= 160
    and char_length(bio) <= 1000
    and char_length(region) <= 80
    and char_length(employment_status) <= 80
    and char_length(phone_number) <= 40
    and char_length(cv_name) <= 255
    and char_length(cv_path) <= 512
  ),
  add constraint profiles_list_limits check (
    cardinality(skills) <= 30
    and char_length(array_to_string(skills, ',')) <= 1500
    and pg_column_size(languages) <= 4096
    and pg_column_size(links) <= 8192
  ),
  add constraint profiles_avatar_url_check check (avatar_url like 'https://%' and char_length(avatar_url) <= 1024),
  add constraint profiles_cover_url_length check (char_length(cover_url) <= 1024),
  add constraint profiles_linkedin_url_check check (linkedin_url like 'https://%' and char_length(linkedin_url) <= 300);
