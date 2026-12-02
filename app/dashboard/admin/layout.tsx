'use client';

import { Sidebar } from '@/components/dashboard/sidebar';
import { Header } from '@/components/dashboard/header';
import { AdminGuard } from '@/components/auth/admin-guard';

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AdminGuard>
      <div className="min-h-screen bg-gray-50 flex overflow-x-hidden">
        <Sidebar userRole="super_admin" />

        <div className="flex-1 flex flex-col min-w-0 overflow-x-hidden">
          <Header />

          <main className="flex-1 overflow-x-hidden">
            {children}
          </main>
        </div>
      </div>
    </AdminGuard>
  );
}