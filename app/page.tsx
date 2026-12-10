import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';

export default async function HomePage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  return <AppShell user={user} />;
}
