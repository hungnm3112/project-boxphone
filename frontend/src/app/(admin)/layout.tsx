import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { AdminShell } from '@/components/layout/admin_shell';
import { apiGet } from '@/lib/api';
import type { AdminUserProfile } from '@/types/auth';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const profile_res = await apiGet<AdminUserProfile>('/auth/profile');
  if (!profile_res.success) {
    redirect('/login');
  }

  return <AdminShell user={profile_res.data}>{children}</AdminShell>;
}
