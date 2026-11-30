begin;

create schema if not exists fireline_private;
revoke all on schema fireline_private from public, anon, authenticated;

create table if not exists fireline_private.positions (
  room text not null,
  member text not null,
  payload text not null,
  updated_at timestamptz not null default pg_catalog.clock_timestamp(),
  primary key (room, member)
);
alter table fireline_private.positions enable row level security;
create index if not exists positions_updated_at_idx on fireline_private.positions (updated_at);

create or replace function public.fireline_crew_exchange(
  room_id text, writer_id text default null, sealed_position text default null, remove_position boolean default false
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  member_id text;
  cutoff timestamptz := pg_catalog.clock_timestamp() - interval '75 seconds';
begin
  if room_id is null or room_id !~ '^[a-f0-9]{64}$'
      or (writer_id is not null and writer_id !~ '^[a-f0-9]{64}$')
      or (sealed_position is not null and (writer_id is null
          or length(sealed_position) not between 45 and 650 or sealed_position !~ '^[A-Za-z0-9_-]+$'))
      or (remove_position and writer_id is null) then
    raise exception using errcode = '22023', message = 'Invalid crew request';
  end if;
  if writer_id is not null then
    member_id := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(writer_id,'UTF8')),'hex');
  end if;
  if remove_position then
    delete from fireline_private.positions p where p.room = room_id and p.member = member_id;
  elsif sealed_position is not null then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(room_id,0));
    delete from fireline_private.positions p where p.room = room_id and p.updated_at < cutoff;
    if not exists (select 1 from fireline_private.positions p where p.room = room_id and p.member = member_id)
        and (select count(*) from fireline_private.positions p where p.room = room_id) >= 24 then
      raise exception using errcode = '22023', message = 'Crew room is full';
    end if;
    insert into fireline_private.positions as p (room,member,payload)
    values (room_id,member_id,sealed_position)
    on conflict (room,member) do update
    set payload = excluded.payload, updated_at = excluded.updated_at
    where p.updated_at < pg_catalog.clock_timestamp() - interval '5 seconds';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('member',p.member,'payload',p.payload,
      'age',pg_catalog.floor(extract(epoch from (pg_catalog.clock_timestamp() - p.updated_at)))))
    from fireline_private.positions p
    where p.room = room_id and p.updated_at >= cutoff and p.member is distinct from member_id
  ),'[]'::jsonb);
end;
$$;
revoke all on function public.fireline_crew_exchange(text,text,text,boolean) from public, authenticated;
grant execute on function public.fireline_crew_exchange(text,text,text,boolean) to anon;

create extension if not exists pg_cron;
select cron.schedule('fireline-expire-locations','* * * * *',
  $job$delete from fireline_private.positions where updated_at < now() - interval '75 seconds';$job$);
commit;
