-- ============================================================================
-- Mini-CODM // Pixel Ops — Incremental Migration 003:
-- Persist Gunsmith Attachments, Weapon XP Leveling & Match History in JSONB Profile
-- Safe to run on top of 001 + 002 in Supabase SQL Editor (idempotent).
-- ============================================================================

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
    'missions', public.codm_normalize_missions(acc.missions),
    'friendsCount', (
      select count(*)::integer
      from public.codm_friendships f
      where f.uid = acc.uid
    ),
    'incomingCount', (
      select count(*)::integer
      from public.codm_friend_requests r
      where r.to_uid = acc.uid
    )
  );
$$;

create or replace function public.codm_sync_profile(
  p_token text,
  p_profile jsonb default '{}'::jsonb,
  p_mission_deltas jsonb default null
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

revoke execute on function public.codm_public_account(public.codm_accounts) from public;
revoke execute on function public.codm_sync_profile(text, jsonb, jsonb) from public;
grant execute on function public.codm_sync_profile(text, jsonb, jsonb) to anon, authenticated;
