import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';

import { PersonView } from '@/components/PersonView';
import { safeTimeZone } from '@/lib/dates';
import { getPersonDetail } from '@/lib/queries';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function PersonPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();

  const supabase = await createClient();
  const data = await getPersonDetail(supabase, id);
  if (!data) notFound();

  const cookieStore = await cookies();
  const timezone = safeTimeZone(cookieStore.get('orbit_tz')?.value);
  const now = new Date();

  return (
    <PersonView
      data={data}
      nowIso={now.toISOString()}
      timezone={timezone}
    />
  );
}
