import type { SupabaseClient } from '@supabase/supabase-js';

import { safeTimeZone } from './dates';
import type { Profile } from './types';

interface ProfileRow {
  id: string;
  timezone: string;
  quiet_start: string;
  quiet_end: string;
  digest_enabled: boolean;
  theme: string;
  daily_capacity_minutes: number;
}

export function mapProfile(row: ProfileRow): Profile {
  return {
    id: row.id,
    timezone: safeTimeZone(row.timezone),
    quietStart: (row.quiet_start ?? '22:00').slice(0, 5),
    quietEnd: (row.quiet_end ?? '07:00').slice(0, 5),
    digestEnabled: row.digest_enabled,
    theme: row.theme === 'light' || row.theme === 'dark' ? row.theme : 'system',
    dailyCapacityMinutes: row.daily_capacity_minutes ?? 120,
  };
}

export const DEFAULT_PROFILE: Omit<Profile, 'id'> = {
  timezone: 'America/New_York',
  quietStart: '22:00',
  quietEnd: '07:00',
  digestEnabled: true,
  theme: 'system',
  dailyCapacityMinutes: 120,
};

/** Loads the profile row, creating it when the trigger did not run. */
export async function getProfile(supabase: SupabaseClient, user: { id: string }): Promise<Profile> {
  const { data, error } = await supabase
    .from('profiles')
    .select(
      'id, timezone, quiet_start, quiet_end, digest_enabled, theme, daily_capacity_minutes',
    )
    .eq('id', user.id)
    .maybeSingle();

  if (error) {
    throw new Error(`Could not load profile: ${error.message}`);
  }
  if (data) return mapProfile(data as ProfileRow);

  const { data: created, error: createError } = await supabase
    .from('profiles')
    .upsert({ id: user.id, timezone: DEFAULT_PROFILE.timezone })
    .select(
      'id, timezone, quiet_start, quiet_end, digest_enabled, theme, daily_capacity_minutes',
    )
    .single();

  if (createError || !created) {
    throw new Error(`Could not create profile: ${createError?.message ?? 'no row'}`);
  }
  return mapProfile(created as ProfileRow);
}
