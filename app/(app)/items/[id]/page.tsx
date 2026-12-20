import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { ItemDetail } from '@/components/ItemDetail';
import { PageHeader } from '@/components/ui';
import { getItemDetail, mapPerson } from '@/lib/queries';
import { getProfile } from '@/lib/session';
import { createClient } from '@/lib/supabase/server';
import type { Person } from '@/lib/types';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Item' };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const profile = await getProfile(supabase, user);
  const detail = await getItemDetail(supabase, id);
  if (!detail) notFound();

  const { data: peopleRows } = await supabase
    .from('people')
    .select('id, name, last_contacted_at, created_at')
    .order('name', { ascending: true })
    .returns<{ id: string; name: string; last_contacted_at: string | null; created_at: string }[]>();
  const people: Person[] = (peopleRows ?? []).map(mapPerson);

  return (
    <div>
      <PageHeader
        title="Item"
        subtitle={
          <Link href="/items" className="underline-offset-2 hover:underline">
            ← Back to items
          </Link>
        }
      />
      <ItemDetail
        detail={detail}
        people={people}
        timezone={profile.timezone}
        nowIso={new Date().toISOString()}
      />
    </div>
  );
}
