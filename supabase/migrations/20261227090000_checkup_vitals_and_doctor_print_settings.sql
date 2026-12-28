alter table public.checkups
  add column if not exists bp text not null default '',
  add column if not exists pulse text not null default '',
  add column if not exists temperature text not null default '',
  add column if not exists weight text not null default '',
  add column if not exists follow_up_date date;

alter table public.doctor_profiles
  add column if not exists qualification_en text not null default '',
  add column if not exists qualification_local text not null default '',
  add column if not exists specialty_en text not null default '',
  add column if not exists specialty_local text not null default '',
  add column if not exists license_no text not null default '',
  add column if not exists phone text not null default '',
  add column if not exists print_paper_size text not null default 'A4'
    check (print_paper_size in ('A4', 'A5')),
  add column if not exists print_language text not null default 'en'
    check (print_language in ('en', 'fa', 'ps')),
  add column if not exists print_show_complaint boolean not null default true,
  add column if not exists print_show_history boolean not null default true,
  add column if not exists print_show_examination boolean not null default true,
  add column if not exists print_show_diagnosis boolean not null default true,
  add column if not exists print_show_tests boolean not null default true,
  add column if not exists print_show_allergies boolean not null default true;

alter table public.hospital_settings
  drop constraint if exists hospital_settings_calendar_check;

alter table public.hospital_settings
  add constraint hospital_settings_calendar_check
  check (calendar in ('jalali', 'gregorian', 'hijri'));
