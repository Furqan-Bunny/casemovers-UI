'use client';

import { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  Building2,
  Users,
  Activity,
  Database,
  AlertTriangle,
  CheckCircle,
  Clock,
  TrendingUp,
  FileText,
  Settings,
  Plus,
  RefreshCw,
  Shield,
  Link2
} from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell } from 'recharts';

import { Loader } from '@/components/ui/loader';
export default function AdminDashboard() {
  const { user } = useAuth();

  const [stats, setStats] = useState({
    totalClients: 0,
    activeClients: 0,
    totalUsers: 0,
    activeUsers: 0,
    totalPatients: 0,
    syncedRecords: 0,
    pendingInvitations: 0,
    systemHealth: 98
  });

  const [loading, setLoading] = useState(true);
  const [clientGrowthData, setClientGrowthData] = useState<any[]>([]);
  const [recentActivity, setRecentActivity] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [growthPeriod, setGrowthPeriod] = useState<'daily' | 'weekly' | 'monthly'>('monthly');
  const [userDistribution, setUserDistribution] = useState<any[]>([]);
  const clientsDataRef = useRef<any[]>([]);
  const usersDataRef = useRef<any[]>([]);

  const fetchDashboardData = async (isRefresh = false) => {
      try {
        if (isRefresh) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }

        // Get CSRF token
        const csrfToken = document.cookie
          .split('; ')
          .find(row => row.startsWith('csrf-token='))
          ?.split('=')[1];

        const headers = {
          'x-csrf-token': csrfToken || ''
        };

        // Fetch all data in parallel for faster loading
        // Use /api/admin/patients/count for faster count-only fetch (uses Firebase count() aggregation)
        const [clientsRes, externalUsersRes, internalUsersRes, patientsRes, distributionRes, logsRes] = await Promise.all([
          fetch('/api/admin/clients', { headers }),
          fetch('/api/admin/external-users', { headers }),
          fetch('/api/admin/internal-users', { headers }),
          fetch('/api/admin/patients/count', { headers }),
          fetch('/api/admin/stats/user-distribution', { headers }),
          fetch('/api/admin/activity-logs?limit=10', { headers })
        ]);

        const [clientsData, externalUsersData, internalUsersData, patientsData, distributionData, logsData] = await Promise.all([
          clientsRes.json(),
          externalUsersRes.json(),
          internalUsersRes.json(),
          patientsRes.json(),
          distributionRes.json(),
          logsRes.json()
        ]);

        // Calculate stats
        const totalClients = clientsData.total || 0;
        const activeClients = clientsData.clients?.filter((c: any) =>
          c.status === 'active' || c.status === 'connected'
        ).length || 0;

        // Use totalUsers from user-distribution API which includes both external + internal users
        const totalUsers = distributionData.totalUsers || 0;
        // Count active users from both external and internal users
        const activeExternalUsers = externalUsersData.externalUsers?.filter((u: any) =>
          u.status === 'active'
        ).length || 0;
        const activeInternalUsers = internalUsersData.internalUsers?.filter((u: any) =>
          u.status === 'active'
        ).length || 0;
        const activeUsers = activeExternalUsers + activeInternalUsers;

        const totalPatients = patientsData.totalCount || 0;

        setStats({
          totalClients,
          activeClients,
          totalUsers,
          activeUsers,
          totalPatients,
          syncedRecords: totalPatients,
          pendingInvitations: externalUsersData.externalUsers?.filter((u: any) =>
            u.status === 'invited' || u.status === 'pending'
          ).length || 0,
          systemHealth: 98
        });

        // Store data for growth calculation (combine external + internal users)
        clientsDataRef.current = clientsData.clients || [];
        usersDataRef.current = [
          ...(externalUsersData.externalUsers || []),
          ...(internalUsersData.internalUsers || [])
        ];

        // Calculate initial growth data
        setClientGrowthData(calculateGrowthData(growthPeriod, clientsDataRef.current, usersDataRef.current));

        // Set user distribution
        if (distributionData.success && distributionData.distribution) {
          setUserDistribution(distributionData.distribution);
        }

        // Map logs to activity format - only if we have logs
        if (logsData.success && logsData.logs && logsData.logs.length > 0) {
          const activities = logsData.logs.map((log: any) => {
            const timestamp = log.timestamp?._seconds
              ? new Date(log.timestamp._seconds * 1000)
              : log.timestamp?.toDate?.() || new Date(log.timestamp);

            const timeAgo = getTimeAgo(timestamp);

            // Determine activity type based on action
            let activityType = 'activity';
            if (log.action?.includes('login') || log.action?.includes('LOGIN')) {
              activityType = 'user_invited';
            } else if (log.action?.includes('client') || log.action?.includes('practice')) {
              activityType = 'client_added';
            } else if (log.action?.includes('user') || log.action?.includes('invite')) {
              activityType = 'user_invited';
            } else if (log.action?.includes('sync')) {
              activityType = 'sync_completed';
            } else if (log.action?.includes('document')) {
              activityType = 'document_uploaded';
            } else if (log.action?.includes('board') || log.action?.includes('monday')) {
              activityType = 'board_connected';
            }

            return {
              id: log.id,
              type: activityType,
              description: log.description,
              time: timeAgo,
              user: log.performedBy || log.adminEmail || log.email || 'System'
            };
          });

          setRecentActivity(activities);
        } else {
          setRecentActivity([]);
        }

      } catch (error) {
        console.error('Failed to fetch dashboard data:', error);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  // Recalculate growth data when period changes
  useEffect(() => {
    if (clientsDataRef.current.length > 0 && usersDataRef.current.length > 0) {
      setClientGrowthData(calculateGrowthData(growthPeriod, clientsDataRef.current, usersDataRef.current));
    }
  }, [growthPeriod]);

  // Helper function to calculate growth data based on period
  const calculateGrowthData = (period: 'daily' | 'weekly' | 'monthly', clients: any[], users: any[]) => {
    const periods = [];
    const now = new Date();

    if (period === 'daily') {
      // Last 7 days
      for (let i = 6; i >= 0; i--) {
        const date = new Date(now);
        date.setDate(date.getDate() - i);
        date.setHours(0, 0, 0, 0);
        const label = date.toLocaleString('en-US', { month: 'short', day: 'numeric' });
        periods.push({
          label,
          clients: 0,
          users: 0,
          timestamp: date.getTime(),
          endTimestamp: date.getTime() + 86400000 - 1 // End of day
        });
      }
    } else if (period === 'weekly') {
      // Last 8 weeks
      for (let i = 7; i >= 0; i--) {
        const startDate = new Date(now);
        startDate.setDate(startDate.getDate() - (i * 7));
        startDate.setHours(0, 0, 0, 0);
        const endDate = new Date(startDate);
        endDate.setDate(endDate.getDate() + 6);
        const label = `Week ${8 - i}`;
        periods.push({
          label,
          clients: 0,
          users: 0,
          timestamp: startDate.getTime(),
          endTimestamp: endDate.getTime() + 86400000 - 1
        });
      }
    } else {
      // Last 6 months (monthly)
      for (let i = 5; i >= 0; i--) {
        const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const monthName = date.toLocaleString('en-US', { month: 'short' });
        const monthEnd = new Date(date.getFullYear(), date.getMonth() + 1, 0);
        periods.push({
          label: monthName,
          clients: 0,
          users: 0,
          timestamp: date.getTime(),
          endTimestamp: monthEnd.getTime() + 86400000 - 1
        });
      }
    }

    // Count clients by period (cumulative)
    clients?.forEach((client: any) => {
      const createdAt = client.createdAt?._seconds
        ? new Date(client.createdAt._seconds * 1000)
        : client.createdAt?.toDate?.() || new Date(client.createdAt);

      periods.forEach(p => {
        if (createdAt.getTime() <= p.endTimestamp) {
          p.clients++;
        }
      });
    });

    // Count users by period (cumulative)
    users?.forEach((user: any) => {
      const createdAt = user.createdAt?._seconds
        ? new Date(user.createdAt._seconds * 1000)
        : user.createdAt?.toDate?.() || new Date(user.createdAt);

      periods.forEach(p => {
        if (createdAt.getTime() <= p.endTimestamp) {
          p.users++;
        }
      });
    });

    return periods.map(({ label, clients, users }) => ({
      month: label,
      clients,
      users
    }));
  };

  // Helper function to calculate time ago
  const getTimeAgo = (date: Date) => {
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 60) {
      return diffMins <= 1 ? 'Just now' : `${diffMins} minutes ago`;
    } else if (diffHours < 24) {
      return diffHours === 1 ? '1 hour ago' : `${diffHours} hours ago`;
    } else {
      return diffDays === 1 ? '1 day ago' : `${diffDays} days ago`;
    }
  };

  const syncStatus = [
    { name: 'Synced', value: 95, color: '#10b981' },
    { name: 'Pending', value: 3, color: '#f59e0b' },
    { name: 'Failed', value: 2, color: '#ef4444' }
  ];

  const getActivityIcon = (type: string) => {
    switch (type) {
      case 'client_added': return <Building2 className="h-4 w-4 text-blue-600" />;
      case 'user_invited': return <Users className="h-4 w-4 text-green-600" />;
      case 'sync_completed': return <RefreshCw className="h-4 w-4 text-purple-600" />;
      case 'document_uploaded': return <FileText className="h-4 w-4 text-orange-600" />;
      case 'board_connected': return <Link2 className="h-4 w-4 text-indigo-600" />;
      default: return <Activity className="h-4 w-4 text-gray-600" />;
    }
  };

  return (
    <div className="p-6">
      {/* Welcome Section */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">System Administrator Dashboard</h1>
        <p className="text-gray-600">Welcome back, {user?.displayName || 'Admin'}. Here's your system overview.</p>
      </div>


      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Clients</CardTitle>
            <Building2 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-2">
                <div className="h-8 bg-gray-200 rounded animate-pulse" />
                <div className="h-4 bg-gray-100 rounded animate-pulse w-20" />
              </div>
            ) : (
              <>
                <div className="text-2xl font-bold">{stats.totalClients}</div>
                <p className="text-xs text-muted-foreground">
                  {stats.activeClients} active
                </p>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Users</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-2">
                <div className="h-8 bg-gray-200 rounded animate-pulse" />
                <div className="h-4 bg-gray-100 rounded animate-pulse w-32" />
              </div>
            ) : (
              <>
                <div className="text-2xl font-bold">{stats.totalUsers}</div>
                <p className="text-xs text-muted-foreground">
                  {stats.activeUsers} active
                </p>
              </>
            )}
          </CardContent>
        </Card>

      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        {/* Client Growth Chart */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Client & User Growth</CardTitle>
                <CardDescription>
                  {growthPeriod === 'daily' ? 'Last 7 days' : growthPeriod === 'weekly' ? 'Last 8 weeks' : 'Last 6 months'}
                </CardDescription>
              </div>
              <div className="flex gap-1">
                <Button
                  variant={growthPeriod === 'daily' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setGrowthPeriod('daily')}
                  className="text-xs"
                >
                  Daily
                </Button>
                <Button
                  variant={growthPeriod === 'weekly' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setGrowthPeriod('weekly')}
                  className="text-xs"
                >
                  Weekly
                </Button>
                <Button
                  variant={growthPeriod === 'monthly' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setGrowthPeriod('monthly')}
                  className="text-xs"
                >
                  Monthly
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex items-center justify-center h-[300px]">
                <div className="space-y-4 w-full">
                  <div className="h-6 bg-gray-200 rounded animate-pulse w-3/4 mx-auto" />
                  <div className="h-6 bg-gray-200 rounded animate-pulse w-2/3 mx-auto" />
                  <div className="h-6 bg-gray-200 rounded animate-pulse w-1/2 mx-auto" />
                </div>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={clientGrowthData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis />
                  <Tooltip />
                  <Line type="monotone" dataKey="clients" stroke="#3b82f6" strokeWidth={2} name="Clients" />
                  <Line type="monotone" dataKey="users" stroke="#10b981" strokeWidth={2} name="Users" />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* User Distribution */}
        <Card>
          <CardHeader>
            <CardTitle>User Distribution by Role</CardTitle>
            <CardDescription>
              Breakdown of all users across clients
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex items-center justify-center h-[300px]">
                <div className="space-y-4 w-full">
                  <div className="h-6 bg-gray-200 rounded animate-pulse w-3/4 mx-auto" />
                  <div className="h-6 bg-gray-200 rounded animate-pulse w-2/3 mx-auto" />
                  <div className="h-6 bg-gray-200 rounded animate-pulse w-1/2 mx-auto" />
                </div>
              </div>
            ) : userDistribution.length > 0 ? (
              <>
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={userDistribution}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={100}
                      paddingAngle={2}
                      dataKey="value"
                    >
                      {userDistribution.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
                <div className="flex flex-wrap justify-center mt-4 gap-4">
                  {userDistribution.map((entry, index) => (
                    <div key={index} className="flex items-center">
                      <div className="w-3 h-3 rounded-full mr-2" style={{ backgroundColor: entry.color }} />
                      <span className="text-sm">{entry.name} ({entry.value})</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="flex items-center justify-center h-[300px] text-gray-500">
                <div className="text-center">
                  <Users className="h-12 w-12 mx-auto mb-3 opacity-30" />
                  <p className="text-sm font-medium">No User Data Available</p>
                  <p className="text-xs mt-1">User distribution will appear when users are added</p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Activity */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Recent System Activity</CardTitle>
            <CardDescription>
              Latest actions across all clients
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchDashboardData(true)}
            disabled={refreshing}
          >
            {refreshing ? <Loader className="h-4 w-4 mr-2" /> : <RefreshCw className="h-4 w-4 mr-2" />}
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </Button>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="flex items-start space-x-4 p-3">
                  <div className="h-4 w-4 bg-gray-200 rounded animate-pulse" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 bg-gray-200 rounded animate-pulse w-3/4" />
                    <div className="h-3 bg-gray-100 rounded animate-pulse w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : recentActivity.length > 0 ? (
            <div className="space-y-4">
              {recentActivity.map((activity) => (
                <div key={activity.id} className="flex items-start space-x-4 p-3 rounded-lg hover:bg-gray-50 transition-colors">
                  <div className="flex-shrink-0 mt-1">
                    {getActivityIcon(activity.type)}
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-gray-900">{activity.description}</p>
                    <div className="flex items-center gap-4 mt-1">
                      <span className="text-xs text-gray-500">{activity.time}</span>
                      <span className="text-xs text-gray-500">by {activity.user}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12 text-gray-500">
              <Activity className="h-12 w-12 mx-auto mb-3 opacity-30" />
              <p className="text-sm font-medium">No Recent Activity Found</p>
              <p className="text-xs mt-1">Activity logs will appear here when actions are performed</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}