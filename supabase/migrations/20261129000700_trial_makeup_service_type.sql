-- Beaura: let makeup artists mark a service as a Trial Makeup appointment.
-- Existing services remain regular services by default.
begin;

alter table public.mua_services
  add column if not exists is_trial boolean not null default false;

comment on column public.mua_services.is_trial is
  'True when this service is a makeup trial appointment.';

commit;
