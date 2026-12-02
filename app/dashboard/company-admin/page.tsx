'use client';

import { useState, useEffect } from 'react';
import { DashboardWidgetsGrid } from '@/components/dashboard/dashboard-widgets';
import { useRouter } from 'next/navigation';
import { Sidebar } from '@/components/dashboard/sidebar';
import { Header } from '@/components/dashboard/header';
import { useAuth } from '@/hooks/use-auth';
import { useCompanyAdmin } from '@/hooks/use-company-admin';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Building2,
  Users,
  UserPlus,
  Globe,
  Shield,
  Activity,
  ArrowRight,
  Clock,
  LogIn,
  UserX
} from 'lucide-react';

import { Loader } from '@/components/ui/loader';
export default function CompanyAdminDashboard() {
  const router = useRouter();
  const { user } = useAuth();
  const { users, companyInfo, loading } = useCompanyAdmin();

  const companyDomain = user?.companyDomain || companyInfo?.companyName?.split('.')[0] || 'yourcompany.com';
  const companyName = user?.companyName || companyInfo?.companyName || user?.profile?.organization || 'Your Company';

  const activeCount = users.filter(u => u.status === 'active').length;
  const pendingCount = users.filter(u => u.status === 'pending').length;
  const revokedCount = users.filter(u => u.status === 'revoked').length;

  const [widgetsConfig, setWidgetsConfig] = useState<any>(null);
  const [widgetsClientId, setWidgetsClientId] = useState<string | null>(null);
  const [navigatingTo, setNavigatingTo] = useState<string | null>(null);

  const handleNavigate = (path: string, key: string) => {
    setNavigatingTo(key);
    router.push(path);
  };

  useEffect(() => {
    const fetchWidgetsConfig = async () => {
      try {
        const res = await fetch('/api/stakeholder/dashboard-config', { credentials: 'include' });
        if (res.ok) {
          const data = await res.json();
          const dashboardWithWidgets = data.dashboards?.find((d: any) => d.widgetsConfig?.enabled);
          if (dashboardWithWidgets?.widgetsConfig) {
            setWidgetsConfig(dashboardWithWidgets.widgetsConfig);
            if (dashboardWithWidgets.clientId) {
              setWidgetsClientId(dashboardWithWidgets.clientId);
            }
          }
        }
      } catch {}
    };
    fetchWidgetsConfig();
  }, []);

  return (
    <div className="min-h-screen bg-gray-50 flex">
      <Sidebar userRole="company_admin" />

        <div className="flex-1 flex flex-col">
          <Header />

          <main className="flex-1 p-4 md:p-6">
            {/* Welcome Header */}
            <div className="mb-6 md:mb-8">
              <h1 className="text-2xl font-bold text-gray-900 mb-2">
                Welcome back, {user?.displayName || 'Admin'}
              </h1>
              <p className="text-gray-600">Here&apos;s an overview of your company&apos;s activity</p>
            </div>

            {/* Dashboard widgets — single free-resize/move grid (company admin can edit & save layout) */}
            <DashboardWidgetsGrid config={widgetsConfig} clientId={widgetsClientId} editable />

            {/* Company Info Card */}
            <Card className="mb-6 shadow-sm overflow-hidden">
              <CardContent className="p-6">
                <div className="flex flex-col lg:flex-row lg:items-center gap-6">
                  <div className="h-14 w-14 bg-gradient-to-br from-blue-500 to-purple-600 rounded-xl flex items-center justify-center flex-shrink-0 shadow-md">
                    <Building2 className="h-7 w-7 text-white" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 mb-1.5 flex-wrap">
                      <h2 className="text-xl font-bold text-gray-900 truncate">{companyName}</h2>
                      <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 font-medium">Active</Badge>
                    </div>
                    <div className="flex items-center gap-4 text-sm text-gray-500 flex-wrap">
                      <span className="flex items-center gap-1">
                        <Globe className="h-3.5 w-3.5" />
                        {companyDomain}
                      </span>
                      <span className="flex items-center gap-1">
                        <Shield className="h-3.5 w-3.5" />
                        Company Admin
                      </span>
                    </div>
                  </div>

                  {/* User stats + actions */}
                  <div className="flex items-center gap-4 lg:border-l lg:pl-6 border-gray-200">
                    <div className="flex items-center gap-5">
                      <div className="text-center">
                        <div className="flex items-center justify-center h-10 w-10 bg-blue-50 rounded-lg mx-auto mb-1">
                          <Users className="h-5 w-5 text-blue-600" />
                        </div>
                        <p className="text-lg font-bold text-gray-900 leading-none">{loading ? '-' : users.length}</p>
                        <p className="text-[11px] text-gray-400 mt-0.5">Total</p>
                      </div>
                      {pendingCount > 0 && (
                        <div className="text-center">
                          <div className="flex items-center justify-center h-10 w-10 bg-amber-50 rounded-lg mx-auto mb-1">
                            <UserX className="h-5 w-5 text-amber-600" />
                          </div>
                          <p className="text-lg font-bold text-gray-900 leading-none">{pendingCount}</p>
                          <p className="text-[11px] text-gray-400 mt-0.5">Pending</p>
                        </div>
                      )}
                    </div>
                    <div className="flex flex-col gap-2 ml-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-sm"
                        disabled={navigatingTo === 'viewAll'}
                        onClick={() => handleNavigate('/dashboard/company-admin/users', 'viewAll')}
                      >
                        {navigatingTo === 'viewAll' ? (
                          <Loader className="h-4 w-4 mr-1" />
                        ) : (
                          <ArrowRight className="h-4 w-4 mr-1" />
                        )}
                        View All
                      </Button>
                      <Button
                        size="sm"
                        className="text-sm bg-blue-600 hover:bg-blue-700"
                        disabled={navigatingTo === 'addUser'}
                        onClick={() => handleNavigate('/dashboard/company-admin/users', 'addUser')}
                      >
                        {navigatingTo === 'addUser' ? (
                          <Loader className="h-4 w-4 mr-1" />
                        ) : (
                          <UserPlus className="h-4 w-4 mr-1" />
                        )}
                        Add User
                      </Button>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Company Activity - Login Details */}
            <Card className="mb-6 border-0 shadow-sm">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-lg">
                      <div className="h-8 w-8 bg-purple-100 rounded-lg flex items-center justify-center">
                        <Activity className="h-4 w-4 text-purple-600" />
                      </div>
                      Company Activity
                    </CardTitle>
                    <CardDescription className="mt-1">
                      User login details for {companyName}
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-emerald-700 border-emerald-200 bg-emerald-50 font-medium">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 mr-1.5 inline-block" />
                      {activeCount} Active
                    </Badge>
                    {pendingCount > 0 && (
                      <Badge variant="outline" className="text-amber-700 border-amber-200 bg-amber-50 font-medium">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500 mr-1.5 inline-block" />
                        {pendingCount} Pending
                      </Badge>
                    )}
                    {revokedCount > 0 && (
                      <Badge variant="outline" className="text-red-700 border-red-200 bg-red-50 font-medium">
                        <span className="h-1.5 w-1.5 rounded-full bg-red-500 mr-1.5 inline-block" />
                        {revokedCount} Revoked
                      </Badge>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <div className="space-y-3">
                    {[...Array(4)].map((_, i) => (
                      <div key={i} className="flex items-center gap-4 py-3">
                        <Skeleton className="h-9 w-9 rounded-full flex-shrink-0" />
                        <div className="flex-1 space-y-2">
                          <Skeleton className="h-4 w-[180px]" />
                          <Skeleton className="h-3 w-[220px]" />
                        </div>
                        <Skeleton className="h-5 w-[70px] rounded-full" />
                        <Skeleton className="h-5 w-[60px] rounded-full" />
                        <Skeleton className="h-4 w-[130px]" />
                        <Skeleton className="h-4 w-[30px]" />
                      </div>
                    ))}
                  </div>
                ) : users.length === 0 ? (
                  <div className="text-center py-8">
                    <div className="h-12 w-12 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-3">
                      <Users className="h-6 w-6 text-gray-400" />
                    </div>
                    <p className="text-sm font-medium text-gray-900">No users yet</p>
                    <p className="text-xs text-gray-500 mt-1">Add users to your company to see activity here</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto -mx-6">
                    <table className="w-full text-sm min-w-[640px]">
                      <thead>
                        <tr className="border-b border-gray-100 text-left">
                          <th className="pb-3 pl-6 pr-4 font-medium text-gray-500 text-xs uppercase tracking-wider">User</th>
                          <th className="pb-3 pr-4 font-medium text-gray-500 text-xs uppercase tracking-wider">Role</th>
                          <th className="pb-3 pr-4 font-medium text-gray-500 text-xs uppercase tracking-wider">Status</th>
                          <th className="pb-3 pr-4 font-medium text-gray-500 text-xs uppercase tracking-wider">Last Login</th>
                          <th className="pb-3 pr-6 font-medium text-gray-500 text-xs uppercase tracking-wider">Logins</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50">
                        {[...users]
                          .sort((a, b) => {
                            const aTime = a.lastLogin?._seconds || a.lastLogin?.seconds || 0;
                            const bTime = b.lastLogin?._seconds || b.lastLogin?.seconds || 0;
                            return bTime - aTime;
                          })
                          .map((u) => {
                            const lastLoginDate = u.lastLogin?._seconds
                              ? new Date(u.lastLogin._seconds * 1000)
                              : u.lastLogin?.seconds
                              ? new Date(u.lastLogin.seconds * 1000)
                              : u.lastLogin
                              ? new Date(u.lastLogin)
                              : null;

                            const avatarColors = [
                              'bg-blue-100 text-blue-700',
                              'bg-purple-100 text-purple-700',
                              'bg-emerald-100 text-emerald-700',
                              'bg-amber-100 text-amber-700',
                              'bg-rose-100 text-rose-700',
                              'bg-cyan-100 text-cyan-700',
                            ];
                            const colorIndex = (u.name?.charCodeAt(0) || 0) % avatarColors.length;

                            return (
                              <tr key={u.id} className="hover:bg-gray-50/50 transition-colors">
                                <td className="py-3.5 pl-6 pr-4">
                                  <div className="flex items-center gap-3">
                                    <div className={`h-9 w-9 rounded-full flex items-center justify-center flex-shrink-0 ${avatarColors[colorIndex]}`}>
                                      <span className="text-sm font-semibold">
                                        {u.name?.charAt(0)?.toUpperCase() || '?'}
                                      </span>
                                    </div>
                                    <div className="min-w-0">
                                      <p className="font-medium text-gray-900 truncate">{u.name}</p>
                                      <p className="text-xs text-gray-400 truncate">{u.email}</p>
                                    </div>
                                  </div>
                                </td>
                                <td className="py-3.5 pr-4">
                                  <Badge variant="outline" className="capitalize font-normal text-gray-600 border-gray-200">
                                    {u.role?.replace('-', ' ')}
                                  </Badge>
                                </td>
                                <td className="py-3.5 pr-4">
                                  <Badge
                                    className={
                                      u.status === 'active'
                                        ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
                                        : u.status === 'pending'
                                        ? 'bg-amber-100 text-amber-700 border-amber-200'
                                        : u.status === 'revoked'
                                        ? 'bg-red-100 text-red-700 border-red-200'
                                        : 'bg-gray-100 text-gray-600 border-gray-200'
                                    }
                                  >
                                    <span className={`h-1.5 w-1.5 rounded-full mr-1.5 inline-block ${
                                      u.status === 'active' ? 'bg-emerald-500' :
                                      u.status === 'pending' ? 'bg-amber-500' :
                                      u.status === 'revoked' ? 'bg-red-500' : 'bg-gray-400'
                                    }`} />
                                    {u.status}
                                  </Badge>
                                </td>
                                <td className="py-3.5 pr-4">
                                  {lastLoginDate ? (
                                    <div className="flex items-center gap-1.5 text-gray-600">
                                      <Clock className="h-3.5 w-3.5 text-gray-400 flex-shrink-0" />
                                      <div>
                                        <span className="text-sm">{lastLoginDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                                        <span className="text-gray-400 text-xs ml-1.5">
                                          {lastLoginDate.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
                                        </span>
                                      </div>
                                    </div>
                                  ) : (
                                    <span className="text-gray-300 text-xs italic">Never logged in</span>
                                  )}
                                </td>
                                <td className="py-3.5 pr-6">
                                  <div className="flex items-center gap-1.5">
                                    <LogIn className="h-3.5 w-3.5 text-gray-400" />
                                    <span className="text-gray-600 font-medium">{u.loginCount || 0}</span>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Info Card */}
            <Card className="border-blue-200 bg-blue-50">
              <CardContent className="p-6">
                <div className="flex items-start gap-4">
                  <div className="h-10 w-10 bg-blue-100 rounded-full flex items-center justify-center flex-shrink-0">
                    <Shield className="h-5 w-5 text-blue-600" />
                  </div>
                  <div className="flex-1">
                    <h3 className="font-semibold text-blue-900 mb-1">
                      Company Administrator Access
                    </h3>
                    <p className="text-sm text-blue-800">
                      As a company administrator, you can manage users from your organization with email addresses
                      from <strong>@{companyDomain}</strong>. All user activities are logged for security and compliance.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </main>
      </div>
    </div>
  );
}
