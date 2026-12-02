'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { Sidebar } from '@/components/dashboard/sidebar';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Activity,
  Search,
  Filter,
  Download,
  RefreshCw,
  Eye,
  Calendar,
  User,
  ShieldCheck,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';

import { Loader } from '@/components/ui/loader';
interface LogEntry {
  id: string;
  userType: string;
  userTypeLabel: string;
  collection: string;
  action: string;
  description: string;
  performedBy: string;
  performedByUserId: string;
  ipAddress: string;
  userAgent: string;
  status: string;
  timestamp: string | null;
  timestampMs: number;
  metadata: any;
  rawData: any;
}

interface LogsResponse {
  success: boolean;
  logs: LogEntry[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
  actions: string[];
  sources: { key: string; label: string }[];
  error?: string;
}

function getCsrfToken(): string {
  const match = document.cookie.match(/(?:^|;\s*)csrf-token=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : '';
}

function formatTimestamp(ts: string | null): string {
  if (!ts) return '—';
  const d = new Date(ts);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleString();
}

function userTypeBadgeColor(userType: string): string {
  switch (userType) {
    case 'admin':
      return 'bg-purple-100 text-purple-800 border-purple-200';
    case 'internal_user':
      return 'bg-blue-100 text-blue-800 border-blue-200';
    case 'external_user':
      return 'bg-cyan-100 text-cyan-800 border-cyan-200';
    case 'attorney':
      return 'bg-indigo-100 text-indigo-800 border-indigo-200';
    case 'practice':
      return 'bg-green-100 text-green-800 border-green-200';
    case 'external_company':
      return 'bg-amber-100 text-amber-800 border-amber-200';
    case 'company_admin':
      return 'bg-orange-100 text-orange-800 border-orange-200';
    case 'phi_access':
      return 'bg-rose-100 text-rose-800 border-rose-200';
    case 'failed_login':
      return 'bg-red-100 text-red-800 border-red-200';
    case 'audit':
      return 'bg-fuchsia-100 text-fuchsia-800 border-fuchsia-200';
    case 'webhook':
      return 'bg-slate-100 text-slate-800 border-slate-200';
    default:
      return 'bg-neutral-100 text-neutral-800 border-neutral-200';
  }
}

function actionBadgeColor(action: string): string {
  const a = action.toLowerCase();
  if (a.includes('fail') || a.includes('error') || a.includes('revok') || a.includes('delete')) {
    return 'bg-red-50 text-red-700 border-red-200';
  }
  if (a.includes('login') || a.includes('logout') || a.includes('logged')) {
    return 'bg-blue-50 text-blue-700 border-blue-200';
  }
  if (a.includes('password')) {
    return 'bg-yellow-50 text-yellow-700 border-yellow-200';
  }
  if (a.includes('invit') || a.includes('create') || a.includes('sent')) {
    return 'bg-green-50 text-green-700 border-green-200';
  }
  if (a.includes('view') || a.includes('access') || a.includes('export')) {
    return 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200';
  }
  if (a.includes('update') || a.includes('config') || a.includes('chang')) {
    return 'bg-amber-50 text-amber-700 border-amber-200';
  }
  return 'bg-neutral-50 text-neutral-700 border-neutral-200';
}

function formatAction(action: string): string {
  return action
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function MedicalLogsPage() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [sources, setSources] = useState<{ key: string; label: string }[]>([]);
  const [actions, setActions] = useState<string[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [userType, setUserType] = useState<string>('all');
  const [action, setAction] = useState<string>('all');
  const [searchInput, setSearchInput] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  // Pagination
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);

  // Detail dialog
  const [selectedLog, setSelectedLog] = useState<LogEntry | null>(null);

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => {
      setSearchQuery(searchInput.trim());
      setPage(1);
    }, 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Reset page when filters change
  useEffect(() => {
    setPage(1);
  }, [userType, action, startDate, endDate, pageSize]);

  const fetchLogs = useCallback(
    async (isRefresh = false) => {
      try {
        if (isRefresh) setRefreshing(true);
        else setLoading(true);
        setError(null);

        const params = new URLSearchParams();
        if (userType !== 'all') params.set('userType', userType);
        if (action && action !== 'all') params.set('action', action);
        if (searchQuery) params.set('search', searchQuery);
        if (startDate) params.set('startDate', startDate);
        if (endDate) params.set('endDate', endDate);
        params.set('page', String(page));
        params.set('pageSize', String(pageSize));

        const res = await fetch(`/api/medical/logs?${params.toString()}`, {
          credentials: 'include',
          headers: { 'x-csrf-token': getCsrfToken() },
        });

        const data: LogsResponse = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || 'Failed to fetch logs');
        }

        setLogs(data.logs || []);
        setTotal(data.total || 0);
        setHasMore(data.hasMore || false);
        setActions(data.actions || []);
        if (data.sources && data.sources.length > 0) setSources(data.sources);
      } catch (err: any) {
        setError(err.message || 'Failed to load logs');
        setLogs([]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [userType, action, searchQuery, startDate, endDate, page, pageSize]
  );

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const clearFilters = () => {
    setUserType('all');
    setAction('all');
    setSearchInput('');
    setSearchQuery('');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  const hasActiveFilters =
    userType !== 'all' || action !== 'all' || !!searchQuery || !!startDate || !!endDate;

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  // CSV export of currently loaded page (or entire filtered result if small)
  const exportCsv = () => {
    if (logs.length === 0) return;
    const headers = [
      'Timestamp',
      'User Type',
      'Action',
      'Description',
      'Performed By',
      'User ID',
      'IP Address',
      'Status',
      'Collection',
    ];
    const rows = logs.map((l) => [
      l.timestamp || '',
      l.userTypeLabel,
      l.action,
      l.description,
      l.performedBy,
      l.performedByUserId,
      l.ipAddress,
      l.status,
      l.collection,
    ]);
    const csvContent = [
      headers.join(','),
      ...rows.map((row) =>
        row
          .map((val) => {
            const s = String(val ?? '').replace(/"/g, '""');
            return /[",\n]/.test(s) ? `"${s}"` : s;
          })
          .join(',')
      ),
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `activity-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Compute quick stats from the loaded page (for display)
  const stats = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayMs = today.getTime();

    const loginsToday = logs.filter(
      (l) => (l.action || '').toLowerCase().includes('login') && l.timestampMs >= todayMs
    ).length;
    const failedLoginsToday = logs.filter(
      (l) => l.userType === 'failed_login' && l.timestampMs >= todayMs
    ).length;
    const phiAccessToday = logs.filter(
      (l) => l.userType === 'phi_access' && l.timestampMs >= todayMs
    ).length;

    return {
      totalLoaded: total,
      loginsToday,
      failedLoginsToday,
      phiAccessToday,
    };
  }, [logs, total]);

  return (
    <div className="min-h-screen bg-gray-50 flex">
      <Sidebar userRole="medical" />

      <div className="flex-1 flex flex-col">
        <Header />

        <main className="flex-1 p-6 space-y-6">
          {/* Page header */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-neutral-900 flex items-center gap-2">
                <Activity className="h-6 w-6 text-primary" />
                Activity Logs
              </h1>
              <p className="text-sm text-neutral-600 mt-1">
                View and search activity, authentication events, and PHI access for your practice.
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => fetchLogs(true)}
                disabled={refreshing || loading}
              >
                {refreshing ? <Loader className="h-4 w-4 mr-2" /> : <RefreshCw className="h-4 w-4 mr-2" />}
                Refresh
              </Button>
              <Button
                variant="outline"
                onClick={exportCsv}
                disabled={logs.length === 0}
                title="Export current page to CSV"
              >
                <Download className="h-4 w-4 mr-2" />
                Export CSV
              </Button>
            </div>
          </div>

          {/* Stats cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Total (Filtered)</CardDescription>
                <CardTitle className="text-2xl">{stats.totalLoaded.toLocaleString()}</CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <p className="text-xs text-neutral-500 flex items-center gap-1">
                  <Activity className="h-3 w-3" /> All matching logs
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Logins (on this page, today)</CardDescription>
                <CardTitle className="text-2xl">{stats.loginsToday}</CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <p className="text-xs text-neutral-500 flex items-center gap-1">
                  <User className="h-3 w-3" /> User login events
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Failed Logins (today)</CardDescription>
                <CardTitle className="text-2xl text-red-700">
                  {stats.failedLoginsToday}
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <p className="text-xs text-neutral-500 flex items-center gap-1">
                  <AlertCircle className="h-3 w-3" /> On this page
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>PHI Access (today)</CardDescription>
                <CardTitle className="text-2xl text-rose-700">{stats.phiAccessToday}</CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <p className="text-xs text-neutral-500 flex items-center gap-1">
                  <ShieldCheck className="h-3 w-3" /> HIPAA tracked
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Filters */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Filter className="h-5 w-5" />
                Filters
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4">
                {/* Search */}
                <div className="lg:col-span-2">
                  <Label className="text-xs">Search</Label>
                  <div className="relative mt-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
                    <Input
                      placeholder="Email, action, description, IP..."
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      className="pl-9"
                    />
                    {searchInput && (
                      <button
                        onClick={() => setSearchInput('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 hover:bg-neutral-100 rounded"
                      >
                        <X className="h-3 w-3 text-neutral-400" />
                      </button>
                    )}
                  </div>
                </div>

                {/* User Type */}
                <div>
                  <Label className="text-xs">User Type</Label>
                  <Select value={userType} onValueChange={setUserType}>
                    <SelectTrigger className="mt-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Types</SelectItem>
                      {sources.map((s) => (
                        <SelectItem key={s.key} value={s.key}>
                          {s.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Action */}
                <div>
                  <Label className="text-xs">Action</Label>
                  <Select value={action} onValueChange={setAction}>
                    <SelectTrigger className="mt-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="max-h-72">
                      <SelectItem value="all">All Actions</SelectItem>
                      {actions.map((a) => (
                        <SelectItem key={a} value={a}>
                          {formatAction(a)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Start Date */}
                <div>
                  <Label className="text-xs">From Date</Label>
                  <Input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="mt-1"
                  />
                </div>

                {/* End Date */}
                <div>
                  <Label className="text-xs">To Date</Label>
                  <Input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="mt-1"
                  />
                </div>
              </div>

              {hasActiveFilters && (
                <div className="mt-4 flex items-center justify-between">
                  <div className="flex flex-wrap gap-2">
                    {userType !== 'all' && (
                      <Badge variant="outline" className="gap-1">
                        Type: {sources.find((s) => s.key === userType)?.label || userType}
                        <button onClick={() => setUserType('all')} className="ml-1">
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    )}
                    {action !== 'all' && (
                      <Badge variant="outline" className="gap-1">
                        Action: {formatAction(action)}
                        <button onClick={() => setAction('all')} className="ml-1">
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    )}
                    {searchQuery && (
                      <Badge variant="outline" className="gap-1">
                        Search: &quot;{searchQuery}&quot;
                        <button
                          onClick={() => {
                            setSearchInput('');
                            setSearchQuery('');
                          }}
                          className="ml-1"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    )}
                    {startDate && (
                      <Badge variant="outline" className="gap-1">
                        From: {startDate}
                        <button onClick={() => setStartDate('')} className="ml-1">
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    )}
                    {endDate && (
                      <Badge variant="outline" className="gap-1">
                        To: {endDate}
                        <button onClick={() => setEndDate('')} className="ml-1">
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    )}
                  </div>
                  <Button variant="ghost" size="sm" onClick={clearFilters}>
                    Clear All
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Logs table */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-lg">Activity Records</CardTitle>
                <CardDescription>
                  {loading ? 'Loading...' : `Showing ${logs.length} of ${total.toLocaleString()} logs`}
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Label className="text-xs text-neutral-600">Per page:</Label>
                <Select
                  value={String(pageSize)}
                  onValueChange={(v) => setPageSize(Number(v))}
                >
                  <SelectTrigger className="w-[80px] h-8">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="10">10</SelectItem>
                    <SelectItem value="25">25</SelectItem>
                    <SelectItem value="50">50</SelectItem>
                    <SelectItem value="100">100</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent>
              {error && (
                <Alert className="mb-4 border-red-200 bg-red-50">
                  <AlertCircle className="h-4 w-4 text-red-600" />
                  <AlertDescription className="text-red-700">{error}</AlertDescription>
                </Alert>
              )}

              {loading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader className="h-6 w-6 text-neutral-400" />
                  <span className="ml-2 text-neutral-600">Loading logs...</span>
                </div>
              ) : logs.length === 0 ? (
                <div className="text-center py-16">
                  <Activity className="h-12 w-12 text-neutral-300 mx-auto mb-3" />
                  <p className="text-neutral-600 font-medium">No logs found</p>
                  <p className="text-sm text-neutral-500 mt-1">
                    Try adjusting your filters or clearing them to see all logs.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-neutral-200 text-left text-xs uppercase text-neutral-500">
                        <th className="py-3 px-3 font-medium">Timestamp</th>
                        <th className="py-3 px-3 font-medium">User Type</th>
                        <th className="py-3 px-3 font-medium">Action</th>
                        <th className="py-3 px-3 font-medium">Description</th>
                        <th className="py-3 px-3 font-medium">Performed By</th>
                        <th className="py-3 px-3 font-medium"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {logs.map((log) => (
                        <tr
                          key={`${log.collection}-${log.id}`}
                          className="border-b border-neutral-100 hover:bg-neutral-50 transition-colors"
                        >
                          <td className="py-3 px-3 whitespace-nowrap text-neutral-700">
                            <div className="flex items-center gap-1">
                              <Calendar className="h-3 w-3 text-neutral-400" />
                              {formatTimestamp(log.timestamp)}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <Badge
                              variant="outline"
                              className={`${userTypeBadgeColor(log.userType)} text-xs`}
                            >
                              {log.userTypeLabel}
                            </Badge>
                          </td>
                          <td className="py-3 px-3">
                            <Badge
                              variant="outline"
                              className={`${actionBadgeColor(log.action)} text-xs`}
                            >
                              {formatAction(log.action)}
                            </Badge>
                          </td>
                          <td className="py-3 px-3 text-neutral-700 max-w-sm">
                            <div className="truncate" title={log.description}>
                              {log.description}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-neutral-700">
                            <div className="flex items-center gap-1">
                              <User className="h-3 w-3 text-neutral-400" />
                              <span className="truncate max-w-[200px]" title={log.performedBy}>
                                {log.performedBy}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setSelectedLog(log)}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Pagination */}
              {!loading && logs.length > 0 && (
                <div className="flex items-center justify-between mt-4 pt-4 border-t border-neutral-200">
                  <div className="text-sm text-neutral-600">
                    Page {page} of {totalPages}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page === 1 || loading}
                      onClick={() => setPage(1)}
                    >
                      First
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page === 1 || loading}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="h-4 w-4" />
                      Prev
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!hasMore || loading}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      Next
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page >= totalPages || loading}
                      onClick={() => setPage(totalPages)}
                    >
                      Last
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Log detail dialog */}
          <Dialog open={!!selectedLog} onOpenChange={(open) => !open && setSelectedLog(null)}>
            <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Activity className="h-5 w-5" />
                  Log Detail
                </DialogTitle>
                <DialogDescription>
                  {selectedLog && formatTimestamp(selectedLog.timestamp)}
                </DialogDescription>
              </DialogHeader>

              {selectedLog && (
                <div className="space-y-4">
                  {/* Summary grid */}
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <div className="text-xs text-neutral-500 font-medium uppercase">User Type</div>
                      <Badge
                        variant="outline"
                        className={`${userTypeBadgeColor(selectedLog.userType)} mt-1`}
                      >
                        {selectedLog.userTypeLabel}
                      </Badge>
                    </div>
                    <div>
                      <div className="text-xs text-neutral-500 font-medium uppercase">Action</div>
                      <Badge
                        variant="outline"
                        className={`${actionBadgeColor(selectedLog.action)} mt-1`}
                      >
                        {formatAction(selectedLog.action)}
                      </Badge>
                    </div>
                    <div className="col-span-2">
                      <div className="text-xs text-neutral-500 font-medium uppercase">Description</div>
                      <div className="mt-1 text-neutral-800">{selectedLog.description}</div>
                    </div>
                    <div>
                      <div className="text-xs text-neutral-500 font-medium uppercase">Performed By</div>
                      <div className="mt-1 text-neutral-800">{selectedLog.performedBy}</div>
                    </div>
                    <div>
                      <div className="text-xs text-neutral-500 font-medium uppercase">User ID</div>
                      <div className="mt-1 text-neutral-800 font-mono text-xs break-all">
                        {selectedLog.performedByUserId || '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-neutral-500 font-medium uppercase">IP Address</div>
                      <div className="mt-1 text-neutral-800 font-mono">
                        {selectedLog.ipAddress || '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-neutral-500 font-medium uppercase">Status</div>
                      <div className="mt-1 text-neutral-800">{selectedLog.status || '—'}</div>
                    </div>
                    <div className="col-span-2">
                      <div className="text-xs text-neutral-500 font-medium uppercase">User Agent</div>
                      <div className="mt-1 text-neutral-800 text-xs break-all">
                        {selectedLog.userAgent || '—'}
                      </div>
                    </div>
                    <div className="col-span-2">
                      <div className="text-xs text-neutral-500 font-medium uppercase">
                        Source Collection
                      </div>
                      <div className="mt-1 text-neutral-800 font-mono text-xs">
                        {selectedLog.collection}
                      </div>
                    </div>
                  </div>

                  {/* Metadata */}
                  {selectedLog.metadata && Object.keys(selectedLog.metadata).length > 0 && (
                    <div>
                      <div className="text-xs text-neutral-500 font-medium uppercase mb-2">
                        Metadata
                      </div>
                      <pre className="bg-neutral-50 border border-neutral-200 rounded p-3 text-xs overflow-x-auto">
                        {JSON.stringify(selectedLog.metadata, null, 2)}
                      </pre>
                    </div>
                  )}

                  {/* Raw data */}
                  <details className="border-t border-neutral-200 pt-3">
                    <summary className="cursor-pointer text-xs text-neutral-600 font-medium uppercase">
                      Raw Data
                    </summary>
                    <pre className="bg-neutral-50 border border-neutral-200 rounded p-3 text-xs overflow-x-auto mt-2">
                      {JSON.stringify(selectedLog.rawData, null, 2)}
                    </pre>
                  </details>
                </div>
              )}
            </DialogContent>
          </Dialog>
        </main>
      </div>
    </div>
  );
}
