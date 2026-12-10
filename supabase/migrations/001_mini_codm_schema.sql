-- =============================================================================
-- MINI-CODM // PIXEL OPS — Supabase Postgres 17 Schema & Security-Hardened RPCs
-- Paste into Supabase SQL Editor and click Run (fully idempotent).
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

create sequence if not exists public.codm_uid_seq start with 100001;

-- -----------------------------------------------------------------------------
-- 1. Core Tables (RLS enabled + zero direct table access for anon/authenticated)
-- -----------------------------------------------------------------------------

create table if not exists public.codm_accounts (
  uid text primary key,
  username text not null,
  username_lower text not null unique,
  password_hash text not null,
  recovery_hash text not null,
  profile jsonb not null default '{}'::jsonb,
  missions jsonb not null default '{}'::jsonb,
  xp integer not null default 0,
  level integer not null default 1,
  kills integer not null default 0,
  deaths integer not null default 0,
  wins integer not null default 0,
  matches integer not null default 0,
  credits integer not null default 250,
  last_sync_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists codm_accounts_xp_idx
  on public.codm_accounts (xp desc, kills desc);

create table if not exists public.codm_sessions (
  token text primary key,
  uid text not null references public.codm_accounts(uid) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists codm_sessions_uid_idx
  on public.codm_sessions (uid);

create index if not exists codm_sessions_expires_idx
  on public.codm_sessions (expires_at);

create table if not exists public.codm_friendships (
  uid_a text not null references public.codm_accounts(uid) on delete cascade,
  uid_b text not null references public.codm_accounts(uid) on delete cascade,
  status text not null check (status in ('pending', 'accepted')),
  requester_uid text not null,
  created_at timestamptz not null default now(),
  primary key (uid_a, uid_b),
  check (uid_a < uid_b)
);

create index if not exists codm_friendships_uid_a_idx
  on public.codm_friendships (uid_a);

create index if not exists codm_friendships_uid_b_idx
  on public.codm_friendships (uid_b);

create table if not exists public.codm_rooms (
  code text primary key,
  mode text not null default 'mp',
  sub_mode text not null default 'tdm',
  has_password boolean not null default false,
  password_hash text,
  host_name text not null default 'HOST',
  player_count integer not null default 1,
  updated_at timestamptz not null default now()
);

create index if not exists codm_rooms_updated_idx
  on public.codm_rooms (updated_at desc);

-- Enable RLS & deny all direct PostgREST table reads/writes (RPC-only access)
alter table public.codm_accounts enable row level security;
alter table public.codm_sessions enable row level security;
alter table public.codm_friendships enable row level security;
alter table public.codm_rooms enable row level security;

revoke all on table public.codm_accounts from public, anon, authenticated;
revoke all on table public.codm_sessions from public, anon, authenticated;
revoke all on table public.codm_friendships from public, anon, authenticated;
revoke all on table public.codm_rooms from public, anon, authenticated;
revoke all on sequence public.codm_uid_seq from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. Internal Helper Functions (SET search_path = '')
-- -----------------------------------------------------------------------------

create or replace function public.codm_rank_from_level(p_level integer)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when coalesce(p_level, 1) >= 20 then 'LEGENDARY'
    when coalesce(p_level, 1) >= 15 then 'GRANDMASTER'
    when coalesce(p_level, 1) >= 11 then 'MASTER I'
    when coalesce(p_level, 1) >= 8  then 'PRO III'
    when coalesce(p_level, 1) >= 5  then 'ELITE I'
    when coalesce(p_level, 1) >= 3  then 'VETERAN II'
    else 'ROOKIE I'
  end;
$$;

create or replace function public.codm_safe_int(p_val text, p_default integer default 0)
returns integer
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_val is null or trim(p_val) = '' then
    return p_default;
  end if;
  return floor(p_val::numeric)::integer;
exception when others then
  return p_default;
end;
$$;

create or replace function public.codm_today_utc()
returns text
language sql
volatile
set search_path = ''
as $$
  select to_char(now() at time zone 'UTC', 'YYYY-MM-DD');
$$;

create or replace function public.codm_normalize_missions(p_missions jsonb)
returns jsonb
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_today text := public.codm_today_utc();
begin
  if p_missions is null or coalesce(p_missions->>'dateKey', '') <> v_today then
    return jsonb_build_object(
      'dateKey', v_today,
      'kills', 0,
      'headshots', 0,
      'wins', 0,
      'claimed', '[]'::jsonb
    );
  end if;

  return jsonb_build_object(
    'dateKey', v_today,
    'kills', greatest(0, public.codm_safe_int(p_missions->>'kills', 0)),
    'headshots', greatest(0, public.codm_safe_int(p_missions->>'headshots', 0)),
    'wins', greatest(0, public.codm_safe_int(p_missions->>'wins', 0)),
    'claimed', case when jsonb_typeof(p_missions->'claimed') = 'array' then p_missions->'claimed' else '[]'::jsonb end
  );
end;
$$;

create or replace function public.codm_public_account(acc public.codm_accounts)
returns jsonb
language sql
volatile
set search_path = ''
as $$
  select jsonb_build_object(
    'uid', acc.uid,
    'username', acc.username,
    'rank', public.codm_rank_from_level(acc.level),
    'createdAt', acc.created_at,
    'profile', jsonb_build_object(
      'xp', acc.xp,
      'level', acc.level,
      'credits', acc.credits,
      'kills', acc.kills,
      'deaths', acc.deaths,
      'wins', acc.wins,
      'matches', acc.matches,
      'charId', coalesce(nullif(acc.profile->>'charId', ''), 'ghost'),
      'classId', coalesce(nullif(acc.profile->>'classId', ''), 'assault'),
      'primaryId', coalesce(nullif(acc.profile->>'primaryId', ''), 'ar'),
      'secondaryId', coalesce(nullif(acc.profile->>'secondaryId', ''), 'pistol'),
      'camoId', coalesce(nullif(acc.profile->>'camoId', ''), 'default'),
      'opticId', coalesce(nullif(acc.profile->>'opticId', ''), 'reddot'),
      'weaponXp', coalesce(acc.profile->'weaponXp', '{}'::jsonb),
      'gunsmith', coalesce(acc.profile->'gunsmith', '{}'::jsonb),
      'matchHistory', coalesce(acc.profile->'matchHistory', '[]'::jsonb)
    ),
    'missions', public.codm_normalize_missions(acc.missions)
  );
$$;

revoke all on function public.codm_safe_int(text, integer) from public, anon, authenticated;
revoke all on function public.codm_today_utc() from public, anon, authenticated;
revoke all on function public.codm_normalize_missions(jsonb) from public, anon, authenticated;
revoke all on function public.codm_public_account(public.codm_accounts) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. Public Validated SECURITY DEFINER RPCs
-- -----------------------------------------------------------------------------

-- 3.1 Register Account
create or replace function public.codm_register(
  p_username text,
  p_password text,
  p_guest_profile jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user text := trim(coalesce(p_username, ''));
  v_lower text := lower(v_user);
  v_pass text := coalesce(p_password, '');
  v_gp jsonb := coalesce(p_guest_profile, '{}'::jsonb);
  v_uid text;
  v_raw_hex text;
  v_recovery_code text;
  v_token text;
  v_xp integer;
  v_level integer;
  v_credits integer;
  v_kills integer;
  v_deaths integer;
  v_wins integer;
  v_matches integer;
  v_cosmetics jsonb;
  v_missions jsonb;
  v_acc public.codm_accounts;
begin
  if v_user !~ '^[A-Za-z0-9_-]{3,16}$' then
    return jsonb_build_object('ok', false, 'error', 'Username must be 3-16 characters (letters, numbers, _ or -).');
  end if;

  if length(v_pass) < 4 or length(v_pass) > 64 then
    return jsonb_build_object('ok', false, 'error', 'Password must be 4-64 characters.');
  end if;

  if exists (select 1 from public.codm_accounts where username_lower = v_lower) then
    return jsonb_build_object('ok', false, 'error', 'Username is already taken.');
  end if;

  v_uid := nextval('public.codm_uid_seq')::text;
  v_raw_hex := upper(encode(extensions.gen_random_bytes(3), 'hex'));
  v_recovery_code := 'CODM-' || substr(v_raw_hex, 1, 4) || '-' || substr(v_raw_hex, 5, 2);
  v_token := encode(extensions.gen_random_bytes(24), 'hex');

  -- Anti-tamper caps on migrated guest profile
  v_xp := least(500, greatest(0, public.codm_safe_int(v_gp->>'xp', 0)));
  v_level := floor(v_xp / 200.0)::integer + 1;
  v_credits := least(2000, greatest(0, public.codm_safe_int(v_gp->>'credits', 250)));
  v_kills := least(50, greatest(0, public.codm_safe_int(v_gp->>'kills', 0)));
  v_deaths := least(50, greatest(0, public.codm_safe_int(v_gp->>'deaths', 0)));
  v_wins := least(5, greatest(0, public.codm_safe_int(v_gp->>'wins', 0)));
  v_matches := least(10, greatest(0, public.codm_safe_int(v_gp->>'matches', 0)));

  v_cosmetics := jsonb_build_object(
    'charId', left(coalesce(nullif(v_gp->>'charId', ''), 'ghost'), 24),
    'classId', left(coalesce(nullif(v_gp->>'classId', ''), 'assault'), 24),
    'primaryId', left(coalesce(nullif(v_gp->>'primaryId', ''), 'ar'), 24),
    'secondaryId', left(coalesce(nullif(v_gp->>'secondaryId', ''), 'pistol'), 24),
    'camoId', left(coalesce(nullif(v_gp->>'camoId', ''), 'default'), 24),
    'opticId', left(coalesce(nullif(v_gp->>'opticId', ''), 'reddot'), 24)
  );
  v_missions := public.codm_normalize_missions(null);

  insert into public.codm_accounts (
    uid, username, username_lower, password_hash, recovery_hash,
    profile, missions, xp, level, kills, deaths, wins, matches, credits
  )
  values (
    v_uid,
    v_user,
    v_lower,
    extensions.crypt(v_pass, extensions.gen_salt('bf', 10)),
    extensions.crypt(v_recovery_code, extensions.gen_salt('bf', 10)),
    v_cosmetics,
    v_missions,
    v_xp, v_level, v_kills, v_deaths, v_wins, v_matches, v_credits
  )
  returning * into v_acc;

  insert into public.codm_sessions (token, uid, expires_at)
  values (v_token, v_uid, now() + interval '14 days');

  return jsonb_build_object(
    'ok', true,
    'token', v_token,
    'recoveryCode', v_recovery_code,
    'account', public.codm_public_account(v_acc)
  );
end;
$$;

-- 3.2 Login Account
create or replace function public.codm_login(
  p_username text,
  p_password text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lower text := lower(trim(coalesce(p_username, '')));
  v_pass text := coalesce(p_password, '');
  v_acc public.codm_accounts;
  v_norm_missions jsonb;
  v_token text;
begin
  select * into v_acc
  from public.codm_accounts
  where username_lower = v_lower;

  if not found or extensions.crypt(v_pass, v_acc.password_hash) <> v_acc.password_hash then
    return jsonb_build_object('ok', false, 'error', 'Invalid username or password.');
  end if;

  -- Prune expired sessions and enforce max 5 concurrent sessions per UID
  delete from public.codm_sessions
  where uid = v_acc.uid
    and (
      expires_at <= now()
      or token not in (
        select s.token
        from public.codm_sessions s
        where s.uid = v_acc.uid and s.expires_at > now()
        order by s.created_at desc
        limit 4
      )
    );

  v_token := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.codm_sessions (token, uid, expires_at)
  values (v_token, v_acc.uid, now() + interval '14 days');

  v_norm_missions := public.codm_normalize_missions(v_acc.missions);
  if v_norm_missions is distinct from v_acc.missions then
    update public.codm_accounts
    set missions = v_norm_missions
    where uid = v_acc.uid
    returning * into v_acc;
  end if;

  return jsonb_build_object(
    'ok', true,
    'token', v_token,
    'account', public.codm_public_account(v_acc)
  );
end;
$$;

-- 3.3 Restore Active Session (/me)
create or replace function public.codm_me(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid text;
  v_acc public.codm_accounts;
  v_norm_missions jsonb;
begin
  if coalesce(trim(p_token), '') = '' then
    return jsonb_build_object('ok', false, 'error', 'Missing session token.');
  end if;

  select uid into v_uid
  from public.codm_sessions
  where token = p_token and expires_at > now();

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Session expired.');
  end if;

  select * into v_acc
  from public.codm_accounts
  where uid = v_uid;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Account not found.');
  end if;

  v_norm_missions := public.codm_normalize_missions(v_acc.missions);
  if v_norm_missions is distinct from v_acc.missions then
    update public.codm_accounts
    set missions = v_norm_missions
    where uid = v_acc.uid
    returning * into v_acc;
  end if;

  return jsonb_build_object(
    'ok', true,
    'account', public.codm_public_account(v_acc)
  );
end;
$$;

-- 3.4 Logout
create or replace function public.codm_logout(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(trim(p_token), '') <> '' then
    delete from public.codm_sessions where token = p_token;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- 3.5 Password Recovery
create or replace function public.codm_recover(
  p_username text,
  p_recovery_code text,
  p_new_password text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lower text := lower(trim(coalesce(p_username, '')));
  v_code text := upper(trim(coalesce(p_recovery_code, '')));
  v_new_pass text := coalesce(p_new_password, '');
  v_acc public.codm_accounts;
begin
  if length(v_new_pass) < 4 or length(v_new_pass) > 64 then
    return jsonb_build_object('ok', false, 'error', 'New password must be 4-64 characters.');
  end if;

  select * into v_acc
  from public.codm_accounts
  where username_lower = v_lower;

  if not found or extensions.crypt(v_code, v_acc.recovery_hash) <> v_acc.recovery_hash then
    return jsonb_build_object('ok', false, 'error', 'Invalid username or recovery code.');
  end if;

  update public.codm_accounts
  set password_hash = extensions.crypt(v_new_pass, extensions.gen_salt('bf', 10))
  where uid = v_acc.uid;

  -- Revoke all existing sessions on password reset
  delete from public.codm_sessions where uid = v_acc.uid;

  return jsonb_build_object('ok', true, 'message', 'Password reset! Sign in now.');
end;
$$;

-- 3.6 Anti-Tamper Profile & Mission Sync
create or replace function public.codm_sync_profile(
  p_token text,
  p_profile jsonb,
  p_mission_deltas jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid text;
  v_acc public.codm_accounts;
  v_in jsonb := coalesce(p_profile, '{}'::jsonb);
  v_md jsonb := coalesce(p_mission_deltas, '{}'::jsonb);
  v_xp integer;
  v_level integer;
  v_credits integer;
  v_kills integer;
  v_deaths integer;
  v_wins integer;
  v_matches integer;
  v_cosmetics jsonb;
  v_missions jsonb;
  v_dk integer;
  v_dh integer;
  v_dw integer;
begin
  select uid into v_uid
  from public.codm_sessions
  where token = p_token and expires_at > now();

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Unauthorized.');
  end if;

  select * into v_acc
  from public.codm_accounts
  where uid = v_uid
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Account not found.');
  end if;

  -- Bounded per-sync progression deltas + server-derived level
  v_xp := least(v_acc.xp + 800, greatest(v_acc.xp, public.codm_safe_int(v_in->>'xp', v_acc.xp)));
  v_level := floor(v_xp / 200.0)::integer + 1;
  v_credits := least(v_acc.credits + 600, greatest(0, public.codm_safe_int(v_in->>'credits', v_acc.credits)));
  v_kills := least(v_acc.kills + 40, greatest(v_acc.kills, public.codm_safe_int(v_in->>'kills', v_acc.kills)));
  v_deaths := least(v_acc.deaths + 40, greatest(v_acc.deaths, public.codm_safe_int(v_in->>'deaths', v_acc.deaths)));
  v_matches := least(v_acc.matches + 2, greatest(v_acc.matches, public.codm_safe_int(v_in->>'matches', v_acc.matches)));
  v_wins := least(v_acc.wins + 1, greatest(v_acc.wins, public.codm_safe_int(v_in->>'wins', v_acc.wins)));

  v_cosmetics := jsonb_build_object(
    'charId', left(coalesce(nullif(v_in->>'charId', ''), v_acc.profile->>'charId', 'ghost'), 24),
    'classId', left(coalesce(nullif(v_in->>'classId', ''), v_acc.profile->>'classId', 'assault'), 24),
    'primaryId', left(coalesce(nullif(v_in->>'primaryId', ''), v_acc.profile->>'primaryId', 'ar'), 24),
    'secondaryId', left(coalesce(nullif(v_in->>'secondaryId', ''), v_acc.profile->>'secondaryId', 'pistol'), 24),
    'camoId', left(coalesce(nullif(v_in->>'camoId', ''), v_acc.profile->>'camoId', 'default'), 24),
    'opticId', left(coalesce(nullif(v_in->>'opticId', ''), v_acc.profile->>'opticId', 'reddot'), 24),
    'weaponXp', case when jsonb_typeof(v_in->'weaponXp') = 'object' then v_in->'weaponXp' else coalesce(v_acc.profile->'weaponXp', '{}'::jsonb) end,
    'gunsmith', case when jsonb_typeof(v_in->'gunsmith') = 'object' then v_in->'gunsmith' else coalesce(v_acc.profile->'gunsmith', '{}'::jsonb) end,
    'matchHistory', case when jsonb_typeof(v_in->'matchHistory') = 'array' then v_in->'matchHistory' else coalesce(v_acc.profile->'matchHistory', '[]'::jsonb) end
  );

  v_missions := public.codm_normalize_missions(v_acc.missions);
  v_dk := least(40, greatest(0, public.codm_safe_int(v_md->>'kills', 0)));
  v_dh := least(40, greatest(0, public.codm_safe_int(v_md->>'headshots', 0)));
  v_dw := least(1,  greatest(0, public.codm_safe_int(v_md->>'wins', 0)));

  v_missions := jsonb_build_object(
    'dateKey', v_missions->>'dateKey',
    'kills', public.codm_safe_int(v_missions->>'kills', 0) + v_dk,
    'headshots', public.codm_safe_int(v_missions->>'headshots', 0) + v_dh,
    'wins', public.codm_safe_int(v_missions->>'wins', 0) + v_dw,
    'claimed', v_missions->'claimed'
  );

  update public.codm_accounts
  set
    xp = v_xp,
    level = v_level,
    credits = v_credits,
    kills = v_kills,
    deaths = v_deaths,
    wins = v_wins,
    matches = v_matches,
    profile = v_cosmetics,
    missions = v_missions,
    last_sync_at = now()
  where uid = v_acc.uid
  returning * into v_acc;

  return jsonb_build_object(
    'ok', true,
    'account', public.codm_public_account(v_acc)
  );
end;
$$;

-- 3.7 Claim Daily Mission
create or replace function public.codm_claim_mission(
  p_token text,
  p_mission_id text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid text;
  v_acc public.codm_accounts;
  v_missions jsonb;
  v_claimed jsonb;
  v_progress integer := 0;
  v_target integer := 0;
  v_reward_xp integer := 0;
  v_reward_cp integer := 0;
  v_new_xp integer;
  v_new_level integer;
begin
  select uid into v_uid
  from public.codm_sessions
  where token = p_token and expires_at > now();

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Unauthorized.');
  end if;

  select * into v_acc
  from public.codm_accounts
  where uid = v_uid
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Account not found.');
  end if;

  v_missions := public.codm_normalize_missions(v_acc.missions);
  v_claimed := v_missions->'claimed';

  if exists (
    select 1
    from jsonb_array_elements_text(v_claimed) as elem
    where elem = p_mission_id
  ) then
    return jsonb_build_object('ok', false, 'error', 'Mission already claimed today.');
  end if;

  if p_mission_id = 'm_kills' then
    v_progress := public.codm_safe_int(v_missions->>'kills', 0);
    v_target := 10;
    v_reward_xp := 300;
    v_reward_cp := 150;
  elsif p_mission_id = 'm_headshots' then
    v_progress := public.codm_safe_int(v_missions->>'headshots', 0);
    v_target := 3;
    v_reward_xp := 250;
    v_reward_cp := 120;
  elsif p_mission_id = 'm_win' then
    v_progress := public.codm_safe_int(v_missions->>'wins', 0);
    v_target := 1;
    v_reward_xp := 500;
    v_reward_cp := 250;
  else
    return jsonb_build_object('ok', false, 'error', 'Unknown mission.');
  end if;

  if v_progress < v_target then
    return jsonb_build_object('ok', false, 'error', 'Mission objective not yet complete.');
  end if;

  v_new_xp := v_acc.xp + v_reward_xp;
  v_new_level := floor(v_new_xp / 200.0)::integer + 1;
  v_missions := jsonb_set(v_missions, '{claimed}', v_claimed || to_jsonb(p_mission_id));

  update public.codm_accounts
  set
    xp = v_new_xp,
    level = v_new_level,
    credits = v_acc.credits + v_reward_cp,
    missions = v_missions
  where uid = v_acc.uid
  returning * into v_acc;

  return jsonb_build_object(
    'ok', true,
    'rewardXp', v_reward_xp,
    'rewardCredits', v_reward_cp,
    'account', public.codm_public_account(v_acc)
  );
end;
$$;

-- 3.8 Global Leaderboard (Top 15 by XP)
create or replace function public.codm_get_leaderboard()
returns jsonb
language sql
security definer
set search_path = ''
as $$
  with ranked as (
    select
      row_number() over (order by xp desc, kills desc, created_at asc) as rank_pos,
      uid,
      username,
      level,
      xp,
      kills,
      deaths,
      wins,
      coalesce(nullif(profile->>'charId', ''), 'ghost') as char_id
    from public.codm_accounts
    order by xp desc, kills desc, created_at asc
    limit 15
  )
  select jsonb_build_object(
    'leaderboard',
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'rankPos', rank_pos,
          'uid', uid,
          'username', username,
          'level', level,
          'rank', public.codm_rank_from_level(level),
          'xp', xp,
          'kills', kills,
          'wins', wins,
          'kd', round((kills::numeric / greatest(1, deaths)), 2),
          'charId', char_id
        )
        order by rank_pos asc
      ),
      '[]'::jsonb
    )
  )
  from ranked;
$$;

-- 3.9 Friends List + Incoming / Outgoing Requests
create or replace function public.codm_get_friends(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid text;
  v_friends jsonb;
  v_incoming jsonb;
  v_outgoing jsonb;
begin
  select uid into v_uid
  from public.codm_sessions
  where token = p_token and expires_at > now();

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Unauthorized.');
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'uid', a.uid,
      'username', a.username,
      'level', a.level,
      'rank', public.codm_rank_from_level(a.level),
      'charId', coalesce(nullif(a.profile->>'charId', ''), 'ghost'),
      'online', false,
      'statusText', 'OFFLINE',
      'roomCode', null,
      'roomMode', null
    ) order by a.username asc
  ), '[]'::jsonb)
  into v_friends
  from public.codm_friendships f
  join public.codm_accounts a
    on a.uid = case when f.uid_a = v_uid then f.uid_b else f.uid_a end
  where f.status = 'accepted'
    and (f.uid_a = v_uid or f.uid_b = v_uid);

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'uid', a.uid,
      'username', a.username,
      'level', a.level,
      'rank', public.codm_rank_from_level(a.level),
      'charId', coalesce(nullif(a.profile->>'charId', ''), 'ghost')
    ) order by f.created_at desc
  ), '[]'::jsonb)
  into v_incoming
  from public.codm_friendships f
  join public.codm_accounts a on a.uid = f.requester_uid
  where f.status = 'pending'
    and (f.uid_a = v_uid or f.uid_b = v_uid)
    and f.requester_uid <> v_uid;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'uid', a.uid,
      'username', a.username,
      'level', a.level,
      'rank', public.codm_rank_from_level(a.level),
      'charId', coalesce(nullif(a.profile->>'charId', ''), 'ghost')
    ) order by f.created_at desc
  ), '[]'::jsonb)
  into v_outgoing
  from public.codm_friendships f
  join public.codm_accounts a
    on a.uid = case when f.uid_a = v_uid then f.uid_b else f.uid_a end
  where f.status = 'pending'
    and f.requester_uid = v_uid;

  return jsonb_build_object(
    'ok', true,
    'friends', v_friends,
    'incoming', v_incoming,
    'outgoing', v_outgoing
  );
end;
$$;

-- 3.10 Send Friend Request (by Username or UID)
create or replace function public.codm_friend_request(
  p_token text,
  p_query text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid text;
  v_q text := trim(coalesce(p_query, ''));
  v_q_uid text := ltrim(v_q, '#');
  v_target public.codm_accounts;
  v_a text;
  v_b text;
  v_existing public.codm_friendships;
begin
  select uid into v_uid
  from public.codm_sessions
  where token = p_token and expires_at > now();

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Unauthorized.');
  end if;

  if v_q = '' then
    return jsonb_build_object('ok', false, 'error', 'Enter a username or UID.');
  end if;

  select * into v_target
  from public.codm_accounts
  where username_lower = lower(v_q) or uid = v_q_uid
  limit 1;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Operator not found.');
  end if;

  if v_target.uid = v_uid then
    return jsonb_build_object('ok', false, 'error', 'Cannot add yourself.');
  end if;

  v_a := least(v_uid, v_target.uid);
  v_b := greatest(v_uid, v_target.uid);

  select * into v_existing
  from public.codm_friendships
  where uid_a = v_a and uid_b = v_b;

  if found then
    if v_existing.status = 'accepted' then
      return jsonb_build_object('ok', false, 'error', 'Already friends with ' || v_target.username || '.');
    elsif v_existing.requester_uid = v_uid then
      return jsonb_build_object('ok', false, 'error', 'Request already sent to ' || v_target.username || '.');
    else
      -- Mutual request -> auto-accept!
      update public.codm_friendships
      set status = 'accepted'
      where uid_a = v_a and uid_b = v_b;
      return jsonb_build_object(
        'ok', true,
        'message', 'Now friends with ' || v_target.username || '!',
        'targetUid', v_target.uid
      );
    end if;
  end if;

  insert into public.codm_friendships (uid_a, uid_b, status, requester_uid)
  values (v_a, v_b, 'pending', v_uid);

  return jsonb_build_object(
    'ok', true,
    'message', 'Friend request sent to ' || v_target.username || '!',
    'targetUid', v_target.uid
  );
end;
$$;

-- 3.11 Respond to Friend Request
create or replace function public.codm_friend_respond(
  p_token text,
  p_from_uid text,
  p_accept boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid text;
  v_a text;
  v_b text;
begin
  select uid into v_uid
  from public.codm_sessions
  where token = p_token and expires_at > now();

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Unauthorized.');
  end if;

  v_a := least(v_uid, coalesce(p_from_uid, ''));
  v_b := greatest(v_uid, coalesce(p_from_uid, ''));

  if not exists (
    select 1 from public.codm_friendships
    where uid_a = v_a and uid_b = v_b
      and status = 'pending'
      and requester_uid = p_from_uid
  ) then
    return jsonb_build_object('ok', false, 'error', 'Friend request not found.');
  end if;

  if coalesce(p_accept, false) then
    update public.codm_friendships
    set status = 'accepted'
    where uid_a = v_a and uid_b = v_b;
    return jsonb_build_object('ok', true, 'message', 'Friend request accepted!', 'targetUid', p_from_uid);
  else
    delete from public.codm_friendships
    where uid_a = v_a and uid_b = v_b;
    return jsonb_build_object('ok', true, 'message', 'Friend request declined.', 'targetUid', p_from_uid);
  end if;
end;
$$;

-- 3.12 Remove Friend
create or replace function public.codm_friend_remove(
  p_token text,
  p_friend_uid text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid text;
  v_a text;
  v_b text;
begin
  select uid into v_uid
  from public.codm_sessions
  where token = p_token and expires_at > now();

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Unauthorized.');
  end if;

  v_a := least(v_uid, coalesce(p_friend_uid, ''));
  v_b := greatest(v_uid, coalesce(p_friend_uid, ''));

  delete from public.codm_friendships
  where uid_a = v_a and uid_b = v_b;

  return jsonb_build_object('ok', true, 'targetUid', p_friend_uid);
end;
$$;

-- 3.13 Room Directory Upsert (with password lock protection)
create or replace function public.codm_upsert_room(
  p_code text,
  p_mode text,
  p_sub_mode text,
  p_password text,
  p_host_name text,
  p_player_count integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := upper(left(regexp_replace(trim(coalesce(p_code, '')), '[^A-Za-z0-9_-]', '', 'g'), 10));
  v_mode text := case when lower(coalesce(p_mode, 'mp')) = 'br' then 'br' else 'mp' end;
  v_sub text := case
    when lower(coalesce(p_sub_mode, 'tdm')) in ('tdm', 'hardpoint', 'duel', 'ffa') then lower(p_sub_mode)
    else 'tdm'
  end;
  v_pass text := left(trim(coalesce(p_password, '')), 16);
  v_has_pass boolean := length(v_pass) > 0;
  v_host text := left(coalesce(nullif(trim(p_host_name), ''), 'HOST'), 16);
  v_count integer := least(16, greatest(0, coalesce(p_player_count, 1)));
  v_out_has_pass boolean;
begin
  if v_code = '' then
    v_code := 'CODM-1';
  end if;

  -- Prune stale rooms older than 3 minutes
  delete from public.codm_rooms where updated_at < now() - interval '3 minutes';

  if v_count <= 0 then
    delete from public.codm_rooms where code = v_code;
    return jsonb_build_object('ok', true, 'code', v_code, 'deleted', true);
  end if;

  insert into public.codm_rooms (code, mode, sub_mode, has_password, password_hash, host_name, player_count, updated_at)
  values (
    v_code,
    v_mode,
    v_sub,
    v_has_pass,
    case when v_has_pass then extensions.crypt(v_pass, extensions.gen_salt('bf', 8)) else null end,
    v_host,
    v_count,
    now()
  )
  on conflict (code) do update
  set
    mode = excluded.mode,
    sub_mode = excluded.sub_mode,
    host_name = excluded.host_name,
    player_count = excluded.player_count,
    updated_at = now()
  returning has_password into v_out_has_pass;

  return jsonb_build_object(
    'ok', true,
    'code', v_code,
    'hasPassword', coalesce(v_out_has_pass, false)
  );
end;
$$;

-- 3.14 Verify Room Password
create or replace function public.codm_verify_room_password(
  p_code text,
  p_password text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := upper(left(regexp_replace(trim(coalesce(p_code, '')), '[^A-Za-z0-9_-]', '', 'g'), 10));
  v_pass text := left(trim(coalesce(p_password, '')), 16);
  v_room public.codm_rooms;
begin
  delete from public.codm_rooms where updated_at < now() - interval '3 minutes';

  select * into v_room
  from public.codm_rooms
  where code = v_code;

  if not found then
    return jsonb_build_object('ok', true, 'exists', false, 'hasPassword', false);
  end if;

  if not v_room.has_password or v_room.password_hash is null then
    return jsonb_build_object(
      'ok', true,
      'exists', true,
      'hasPassword', false,
      'mode', v_room.mode,
      'subMode', v_room.sub_mode
    );
  end if;

  if extensions.crypt(v_pass, v_room.password_hash) <> v_room.password_hash then
    return jsonb_build_object('ok', false, 'exists', true, 'hasPassword', true, 'error', 'WRONG ROOM PASSWORD');
  end if;

  return jsonb_build_object(
    'ok', true,
    'exists', true,
    'hasPassword', true,
    'mode', v_room.mode,
    'subMode', v_room.sub_mode
  );
end;
$$;

-- 3.15 List Active Public/Private Rooms (prunes rooms older than 3 minutes)
create or replace function public.codm_list_rooms()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rooms jsonb;
begin
  delete from public.codm_rooms where updated_at < now() - interval '3 minutes';

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'code', r.code,
      'mode', r.mode,
      'subMode', r.sub_mode,
      'hasPassword', r.has_password,
      'hostName', r.host_name,
      'players', r.player_count
    ) order by r.updated_at desc
  ), '[]'::jsonb)
  into v_rooms
  from (
    select * from public.codm_rooms
    order by updated_at desc
    limit 25
  ) r;

  return jsonb_build_object('rooms', v_rooms);
end;
$$;

-- 3.16 Find a Specific Custom Room by Exact Room ID
create or replace function public.codm_find_room(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
  v_room public.codm_rooms%rowtype;
begin
  delete from public.codm_rooms where updated_at < now() - interval '3 minutes';

  v_code := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9_-]', '', 'g'));
  v_code := left(v_code, 10);
  if v_code = '' then
    return jsonb_build_object('ok', false, 'found', false, 'error', 'ENTER A VALID ROOM ID');
  end if;

  select * into v_room from public.codm_rooms where code = v_code;
  if not found or v_room.player_count <= 0 then
    return jsonb_build_object('ok', true, 'found', false, 'error', 'ROOM "' || v_code || '" NOT FOUND');
  end if;

  return jsonb_build_object(
    'ok', true,
    'found', true,
    'room', jsonb_build_object(
      'code', v_room.code,
      'mode', v_room.mode,
      'subMode', v_room.sub_mode,
      'hasPassword', v_room.has_password,
      'hostName', v_room.host_name,
      'players', v_room.player_count,
      'playerCount', v_room.player_count,
      'maxPlayers', 16
    )
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Explicit RPC Execute Grants (Revoke from PUBLIC, Grant to anon/authenticated)
-- -----------------------------------------------------------------------------

revoke execute on function public.codm_rank_from_level(integer) from public;
grant execute on function public.codm_rank_from_level(integer) to anon, authenticated;

revoke execute on function public.codm_register(text, text, jsonb) from public;
grant execute on function public.codm_register(text, text, jsonb) to anon, authenticated;

revoke execute on function public.codm_login(text, text) from public;
grant execute on function public.codm_login(text, text) to anon, authenticated;

revoke execute on function public.codm_me(text) from public;
grant execute on function public.codm_me(text) to anon, authenticated;

revoke execute on function public.codm_logout(text) from public;
grant execute on function public.codm_logout(text) to anon, authenticated;

revoke execute on function public.codm_recover(text, text, text) from public;
grant execute on function public.codm_recover(text, text, text) to anon, authenticated;

revoke execute on function public.codm_sync_profile(text, jsonb, jsonb) from public;
grant execute on function public.codm_sync_profile(text, jsonb, jsonb) to anon, authenticated;

revoke execute on function public.codm_claim_mission(text, text) from public;
grant execute on function public.codm_claim_mission(text, text) to anon, authenticated;

revoke execute on function public.codm_get_leaderboard() from public;
grant execute on function public.codm_get_leaderboard() to anon, authenticated;

revoke execute on function public.codm_get_friends(text) from public;
grant execute on function public.codm_get_friends(text) to anon, authenticated;

revoke execute on function public.codm_friend_request(text, text) from public;
grant execute on function public.codm_friend_request(text, text) to anon, authenticated;

revoke execute on function public.codm_friend_respond(text, text, boolean) from public;
grant execute on function public.codm_friend_respond(text, text, boolean) to anon, authenticated;

revoke execute on function public.codm_friend_remove(text, text) from public;
grant execute on function public.codm_friend_remove(text, text) to anon, authenticated;

revoke execute on function public.codm_upsert_room(text, text, text, text, text, integer) from public;
grant execute on function public.codm_upsert_room(text, text, text, text, text, integer) to anon, authenticated;

revoke execute on function public.codm_verify_room_password(text, text) from public;
grant execute on function public.codm_verify_room_password(text, text) to anon, authenticated;

revoke execute on function public.codm_list_rooms() from public;
grant execute on function public.codm_list_rooms() to anon, authenticated;

revoke execute on function public.codm_find_room(text) from public;
grant execute on function public.codm_find_room(text) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 5. Public Read-Only Storage Bucket for Optional Custom .glb 3D Assets
-- -----------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('codm-assets', 'codm-assets', true)
on conflict (id) do nothing;

drop policy if exists "Public read codm-assets" on storage.objects;
create policy "Public read codm-assets"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'codm-assets');
