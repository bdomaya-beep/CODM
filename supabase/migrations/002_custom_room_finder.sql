-- =============================================================================
-- Mini-CODM // Pixel Ops — Migration 002: Custom Room Finder by Room ID
-- Run this once in Supabase SQL Editor if you already ran 001_mini_codm_schema.sql
-- =============================================================================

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

revoke execute on function public.codm_find_room(text) from public;
grant execute on function public.codm_find_room(text) to anon, authenticated;
