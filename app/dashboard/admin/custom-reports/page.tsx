'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { csrfHeaders } from '@/lib/csrf';
import { toast } from 'sonner';
import {
  FileText,
  Plus,
  Edit,
  Trash2,
  Download,
  Search,
  BarChart3,
  PieChart as PieChartIcon,
  TrendingUp,
  Filter,
  Save,
  Play,
  Copy,
  Clock,
  CheckCircle2,
  AlertCircle,
  Building2,
  Mail,
  X,
  Check,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
} from 'recharts';

import { Loader, BrandLoader } from '@/components/ui/loader';
function getCsrfToken(): string {
  const match = document.cookie.match(/(?:^|;\s*)csrf-token=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : '';
}

// Data source types
const DATA_SOURCES = [
  { id: 'monday', name: 'Monday.com Boards', icon: '📊' },
  { id: 'portal', name: 'Portal Database', icon: '💾' },
  { id: 'combined', name: 'Combined (Monday + Portal)', icon: '🔗' }
];

// Report types
const REPORT_TYPES = [
  { id: 'table', name: 'Table Report', icon: <BarChart3 className="h-4 w-4" />, description: 'Tabular data display' },
  { id: 'chart', name: 'Chart Report', icon: <PieChartIcon className="h-4 w-4" />, description: 'Chart preview in portal only. CSV will be sent in scheduled emails.' },
];

// Chart types
const CHART_TYPES = [
  { id: 'bar', name: 'Bar Chart' },
  { id: 'line', name: 'Line Chart' },
  { id: 'pie', name: 'Pie Chart' },
  { id: 'donut', name: 'Donut Chart' },
  { id: 'area', name: 'Area Chart' }
];

// Available fields for reporting
interface FieldGroup {
  groupId: string;
  groupName: string;
  source: 'monday' | 'portal';
  fields: { id: string; name: string; type: string; options?: string[] }[];
}

// Filter operators
const OPERATORS = [
  { id: 'equals', name: 'Equals', types: ['text', 'status', 'number', 'date'] },
  { id: 'not_equals', name: 'Not Equals', types: ['text', 'status', 'number', 'date'] },
  { id: 'contains', name: 'Contains', types: ['text', 'date'] },
  { id: 'starts_with', name: 'Starts With', types: ['text'] },
  { id: 'greater_than', name: 'Greater Than', types: ['number', 'date'] },
  { id: 'less_than', name: 'Less Than', types: ['number', 'date'] },
  { id: 'is_empty', name: 'Is Empty', types: ['text', 'status', 'date', 'number'] },
  { id: 'is_not_empty', name: 'Is Not Empty', types: ['text', 'status', 'date', 'number'] },
  { id: 'today', name: 'Today', types: ['date'] },
  { id: 'yesterday', name: 'Yesterday', types: ['date'] },
  { id: 'tomorrow', name: 'Tomorrow', types: ['date'] },
  { id: 'in_last_7_days', name: 'In Last 7 Days', types: ['date'] },
  { id: 'in_last_30_days', name: 'In Last 30 Days', types: ['date'] },
  { id: 'this_week', name: 'This Week', types: ['date'] },
  { id: 'this_month', name: 'This Month', types: ['date'] },
  { id: 'custom_range', name: 'Custom Range', types: ['date'] },
];

const CHART_COLORS = ['#6366f1', '#8b5cf6', '#a78bfa', '#c4b5fd', '#ddd6fe', '#ede9fe', '#4f46e5', '#7c3aed'];

interface ChartPreviewData {
  chartData: { label: string; value: number }[];
  totalRows: number;
  reportName: string;
  chartType: string;
  groupFieldName: string;
  valueFieldName: string;
  reportId: string;
}

interface ReportConfig {
  id: string;
  clientId: string;
  name: string;
  description: string;
  dataSource: string;
  reportType: string;
  chartType?: string;
  selectedFields: string[];
  fieldLabels?: Record<string, string>;   // per-report column header overrides (colId -> label)
  selectedBoardIds?: string[];
  filters: { field: string; operator: string; value: string }[];
  groupBy?: string[];
  orderBy?: { field: string; direction: 'asc' | 'desc' }[];
  schedule?: {
    enabled: boolean;
    frequency: 'daily' | 'weekly' | 'monthly';
    time?: string;
    timezone?: string;
    // Monthly: how the target day is chosen. 'first' = 1st, 'last' = last calendar day,
    // 'day' = a specific dayOfMonth (1-31, clamped to the month length).
    monthlyMode?: 'first' | 'last' | 'day';
    dayOfMonth?: number;
    // Weekly: fixed day-of-week (0 = Sun … 6 = Sat).
    dayOfWeek?: number;
    recipients: string[];
  } | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
  lastRun?: string | null;
}

interface ClientOption {
  id: string;
  name: string;
}

interface ReportRun {
  id: string;
  trigger: 'scheduled' | 'manual';
  status: 'sent' | 'partial' | 'failed' | 'downloaded';
  recipientCount: number;
  recipients: string[];
  failedRecipients: string[];
  rowCount: number;
  error: string | null;
  runBy: string | null;
  createdAt: string | null;
}

// Row shape returned by GET /api/admin/custom-reports/all (read-only cross-practice tracking)
interface AllReportRow {
  id: string;
  name: string;
  clientId: string;
  practiceName: string;
  dataSource: string;
  reportType: string;
  createdBy: string;
  createdByType: 'admin' | 'medical_practice';
  createdByName?: string | null;
  scheduleEnabled: boolean;
  scheduleFrequency?: string | null;
  recipientsCount: number;
  isActive: boolean;
  createdAt: string;
  lastRun: string | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

// Convert a wall-clock time in a given IANA timezone to a UTC Date (DST-safe via formatToParts)
function zonedTimeToUtc(year: number, monthIndex: number, day: number, hour: number, minute: number, tz: string): number {
  const utcGuess = Date.UTC(year, monthIndex, day, hour, minute, 0);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).formatToParts(new Date(utcGuess));
  const m: Record<string, string> = {};
  for (const p of parts) m[p.type] = p.value;
  const h = m.hour === '24' ? 0 : parseInt(m.hour, 10);
  const tzAsUtc = Date.UTC(+m.year, +m.month - 1, +m.day, h, +m.minute, +m.second);
  const offset = utcGuess - tzAsUtc;
  return utcGuess + offset;
}

// Date components (Y/M/D) of an instant in a timezone
function tzDateParts(ms: number, tz: string): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(ms));
  const m: Record<string, string> = {};
  for (const p of parts) m[p.type] = p.value;
  return { year: +m.year, month: +m.month, day: +m.day };
}

// Day-of-week (0=Sun … 6=Sat) of an instant, evaluated in a timezone
function tzDayOfWeek(ms: number, tz: string): number {
  const wd = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short' }).format(new Date(ms));
  const map: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return map[wd] ?? new Date(ms).getUTCDay();
}

// Next scheduled run instant (ms) for a report, mirroring the cron's "at/after scheduled time
// once the per-period gap has elapsed". Returns null if not scheduled/enabled.
function parseAnyDateMs(val: any): number | null {
  if (!val) return null;
  let d: Date;
  if (typeof val === 'object' && typeof val._seconds === 'number') d = new Date(val._seconds * 1000);
  else if (typeof val === 'object' && typeof val.seconds === 'number') d = new Date(val.seconds * 1000);
  else d = new Date(val);
  const ms = d.getTime();
  return isNaN(ms) ? null : ms;
}

// Calendar-aware "next run" predictor. Mirrors the cron isDue() logic so the countdown is
// accurate for daily / weekly (fixed day-of-week) / monthly (1st / last / specific day),
// with the same backward-compat fallbacks for legacy schedules missing the new fields.
function getNextRunMs(report: ReportConfig, nowMs: number): number | null {
  try {
    const sch = report.schedule as any;
    if (!sch?.enabled) return null;
    const [hhStr, mmStr] = String(sch.time || '08:00').split(':');
    const hour = parseInt(hhStr, 10) || 0;
    const minute = parseInt(mmStr, 10) || 0;
    const tz = sch.timezone || 'America/New_York';
    const freq = sch.frequency || 'weekly';

    const lastRunMs = parseAnyDateMs((report as any).lastRun);
    // Reference for legacy fallbacks: prefer createdAt so a legacy schedule keeps ~its original day.
    const refMs = parseAnyDateMs((report as any).createdAt) ?? lastRunMs ?? nowMs;
    const legacyDow = tzDayOfWeek(refMs, tz);
    const legacyDom = tzDateParts(refMs, tz).day;

    const targetDow = typeof sch.dayOfWeek === 'number' ? sch.dayOfWeek : legacyDow;
    const monthlyMode: 'first' | 'last' | 'day' = sch.monthlyMode || 'day';
    const specificDom = typeof sch.dayOfMonth === 'number' ? sch.dayOfMonth : legacyDom;

    const last = lastRunMs !== null ? tzDateParts(lastRunMs, tz) : null;

    // Walk forward day-by-day (in tz) until we hit the next matching target day that
    // isn't already covered by this period's run.
    let probe = nowMs;
    for (let i = 0; i < 800; i++) {
      const { year, month, day } = tzDateParts(probe, tz);

      let isTarget: boolean;
      if (freq === 'daily') {
        isTarget = true;
      } else if (freq === 'weekly') {
        isTarget = tzDayOfWeek(probe, tz) === targetDow;
      } else {
        const lastDom = new Date(year, month, 0).getDate(); // month is 1-based → last day of that month
        const targetDay = monthlyMode === 'first' ? 1
          : monthlyMode === 'last' ? lastDom
          : Math.min(specificDom, lastDom);
        isTarget = day === targetDay;
      }

      if (isTarget) {
        // Already ran during this period? (same day for daily/weekly, same month for monthly)
        const ranThisPeriod = !!last && (
          freq === 'monthly'
            ? last.year === year && last.month === month
            : last.year === year && last.month === month && last.day === day
        );
        if (!ranThisPeriod) {
          const candidate = zonedTimeToUtc(year, month - 1, day, hour, minute, tz);
          if (isFinite(candidate)) {
            if (candidate >= nowMs) return candidate;
            // Target day is today but the scheduled time already passed and it hasn't run
            // this period → the cron will fire it on its next pass → treat as imminent.
            return nowMs;
          }
        }
      }
      probe += DAY_MS;
    }
    return null;
  } catch {
    return null;
  }
}

// "in 5h 12m" / "in 3d 4h" style countdown
function formatCountdown(ms: number): string {
  if (ms <= 0) return 'sending soon';
  const totalMin = Math.floor(ms / 60000);
  const days = Math.floor(totalMin / (60 * 24));
  const hours = Math.floor((totalMin % (60 * 24)) / 60);
  const mins = totalMin % 60;
  if (days > 0) return `in ${days}d ${hours}h`;
  if (hours > 0) return `in ${hours}h ${mins}m`;
  return `in ${mins}m`;
}

function formatRunTime(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
    });
  } catch { return iso; }
}

export default function CustomReportsPage() {
  const [reports, setReports] = useState<ReportConfig[]>([]);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [loadedClientId, setLoadedClientId] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [runningReportId, setRunningReportId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mondayFieldGroups, setMondayFieldGroups] = useState<FieldGroup[]>([]);
  const [portalFieldGroups, setPortalFieldGroups] = useState<FieldGroup[]>([]);

  const [selectedReport, setSelectedReport] = useState<ReportConfig | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [chartPreview, setChartPreview] = useState<ChartPreviewData | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [fieldSearchQuery, setFieldSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('all');

  // Top-level view switch: existing per-client builder vs read-only cross-practice tracking
  const [topView, setTopView] = useState<'builder' | 'tracking'>('builder');
  const [allReports, setAllReports] = useState<AllReportRow[]>([]);
  const [loadingAll, setLoadingAll] = useState(false);
  const [allReportsError, setAllReportsError] = useState<string | null>(null);
  const [trackingSearch, setTrackingSearch] = useState('');

  // Form state
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    dataSource: '',
    reportType: '',
    chartType: '',
    selectedFields: [] as string[],
    fieldLabels: {} as Record<string, string>,
    selectedBoardIds: [] as string[],
    filters: [] as { field: string; operator: string; value: string }[],
    groupBy: [] as string[],
    orderBy: [] as { field: string; direction: 'asc' | 'desc' }[],
    scheduleEnabled: false,
    scheduleFrequency: 'weekly' as 'daily' | 'weekly' | 'monthly',
    scheduleTime: '08:00' as string,
    scheduleTimezone: 'America/New_York' as string,
    scheduleMonthlyMode: 'first' as 'first' | 'last' | 'day',
    scheduleDayOfMonth: 1 as number,
    scheduleDayOfWeek: 1 as number, // 0=Sun … 6=Sat (default Monday)
    scheduleRecipients: [] as string[]
  });

  // Raw text for the recipients textarea (parsed into an array on save).
  // Kept separate so typing commas/new lines isn't reformatted mid-keystroke.
  const [recipientsText, setRecipientsText] = useState('');

  // History tab state
  const [runsByReport, setRunsByReport] = useState<Record<string, ReportRun[]>>({});
  const [loadingRuns, setLoadingRuns] = useState(false);
  const [nowTick, setNowTick] = useState<number>(0);

  const fetchRuns = useCallback(async (clientId: string) => {
    if (!clientId) return;
    try {
      setLoadingRuns(true);
      const res = await fetch(`/api/admin/custom-reports/runs?clientId=${clientId}`, {
        credentials: 'include',
        headers: { 'x-csrf-token': getCsrfToken() },
      });
      if (res.ok) {
        const data = await res.json();
        setRunsByReport(data.runsByReport || {});
      }
    } catch (err) {
      console.error('Failed to fetch run history:', err);
    } finally {
      setLoadingRuns(false);
    }
  }, []);

  // Load run history when the History tab is opened
  useEffect(() => {
    if (activeTab === 'history' && selectedClientId) {
      fetchRuns(selectedClientId);
    }
  }, [activeTab, selectedClientId, fetchRuns]);

  // Live countdown ticker (only runs while the History tab is active)
  useEffect(() => {
    if (activeTab !== 'history') return;
    setNowTick(Date.now());
    const id = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(id);
  }, [activeTab]);

  // Fetch every custom report across all practices (read-only tracking view)
  const fetchAllReports = useCallback(async () => {
    try {
      setLoadingAll(true);
      setAllReportsError(null);
      const res = await fetch('/api/admin/custom-reports/all', {
        credentials: 'include',
        headers: csrfHeaders(),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to fetch reports');
      }
      setAllReports(data.reports || []);
    } catch (err: any) {
      setAllReportsError(err.message || 'Failed to load reports');
      setAllReports([]);
    } finally {
      setLoadingAll(false);
    }
  }, []);

  // Load the cross-practice list whenever the tracking view is opened
  useEffect(() => {
    if (topView === 'tracking') {
      fetchAllReports();
    }
  }, [topView, fetchAllReports]);

  // Fetch reports
  const fetchReports = useCallback(async (clientId?: string) => {
    try {
      setLoading(true);
      setError(null);

      const params = new URLSearchParams();
      if (clientId) params.set('clientId', clientId);

      const res = await fetch(`/api/admin/custom-reports?${params.toString()}`, {
        credentials: 'include',
        headers: { 'x-csrf-token': getCsrfToken() },
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to fetch reports');
      }

      setReports(data.reports || []);
      setLoadedClientId(clientId || '');
      if (data.clients?.length > 0) setClients(data.clients);
      if (data.fieldGroups) {
        setMondayFieldGroups(data.fieldGroups.monday || []);
        setPortalFieldGroups(data.fieldGroups.portal || []);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load reports');
      setReports([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial load - fetch clients list
  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  // Fetch reports when client changes
  useEffect(() => {
    if (selectedClientId) {
      // Clear old reports and show loader immediately on client switch
      setReports([]);
      setLoading(true);
      fetchReports(selectedClientId);
    }
  }, [selectedClientId, fetchReports]);

  const filteredReports = reports.filter(report => {
    const matchesSearch = report.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         report.description.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesTab = activeTab === 'all' ||
                      (activeTab === 'scheduled' && report.schedule?.enabled) ||
                      (activeTab === 'active' && report.isActive);
    return matchesSearch && matchesTab;
  });

  const handleCreateReport = () => {
    if (!selectedClientId) {
      toast.error('Please select a client first');
      return;
    }
    setFormData({
      name: '', description: '', dataSource: '', reportType: '', chartType: '',
      selectedFields: [], fieldLabels: {}, selectedBoardIds: [], filters: [], groupBy: [], orderBy: [],
      scheduleEnabled: false, scheduleFrequency: 'weekly',
      scheduleTime: '08:00', scheduleTimezone: 'America/New_York',
      scheduleMonthlyMode: 'first', scheduleDayOfMonth: 1, scheduleDayOfWeek: 1,
      scheduleRecipients: []
    });
    setRecipientsText('');
    setFieldSearchQuery('');
    setIsCreateModalOpen(true);
  };

  const handleEditReport = (report: ReportConfig) => {
    setSelectedReport(report);
    setFormData({
      name: report.name,
      description: report.description,
      dataSource: report.dataSource,
      reportType: report.reportType,
      chartType: report.chartType || '',
      selectedFields: report.selectedFields,
      fieldLabels: report.fieldLabels || {},
      selectedBoardIds: report.selectedBoardIds || [],
      filters: report.filters,
      groupBy: report.groupBy || [],
      orderBy: report.orderBy || [],
      scheduleEnabled: report.schedule?.enabled || false,
      scheduleFrequency: report.schedule?.frequency || 'weekly',
      scheduleTime: report.schedule?.time || '08:00',
      scheduleTimezone: report.schedule?.timezone || 'America/New_York',
      scheduleMonthlyMode: report.schedule?.monthlyMode || 'first',
      scheduleDayOfMonth: report.schedule?.dayOfMonth ?? 1,
      scheduleDayOfWeek: report.schedule?.dayOfWeek ?? 1,
      scheduleRecipients: report.schedule?.recipients || []
    });
    setRecipientsText((report.schedule?.recipients || []).join(', '));
    setFieldSearchQuery('');
    setIsEditModalOpen(true);
  };

  const handleDeleteReport = async (reportId: string) => {
    if (!confirm('Are you sure you want to delete this report?')) return;

    try {
      const res = await fetch(`/api/admin/custom-reports/${reportId}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'x-csrf-token': getCsrfToken() },
      });

      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to delete report');

      setReports(reports.filter(r => r.id !== reportId));
      toast.success('Report deleted');
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete report');
    }
  };

  const handleRunReport = async (reportId: string) => {
    const report = reports.find(r => r.id === reportId);
    const isChartReport = report?.reportType === 'chart';
    setRunningReportId(reportId);

    try {
      const url = isChartReport
        ? `/api/admin/custom-reports/${reportId}/run?format=json`
        : `/api/admin/custom-reports/${reportId}/run`;

      const res = await fetch(url, {
        method: 'POST',
        credentials: 'include',
        headers: { 'x-csrf-token': getCsrfToken() },
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Failed to run report');
      }

      if (isChartReport) {
        // Parse JSON and open chart preview
        const data = await res.json();
        setChartPreview({ ...data, reportId });
      } else {
        // Download the CSV
        const blob = await res.blob();
        const disposition = res.headers.get('Content-Disposition');
        const filenameMatch = disposition?.match(/filename="?(.+?)"?$/);
        const filename = filenameMatch?.[1] || 'report.csv';

        const dlUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = dlUrl;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(dlUrl);
        toast.success('Report generated and downloaded');
      }

      // Update lastRun in local state
      setReports(reports.map(r =>
        r.id === reportId ? { ...r, lastRun: new Date().toISOString() } : r
      ));
    } catch (err: any) {
      toast.error(err.message || 'Failed to run report');
    } finally {
      setRunningReportId(null);
    }
  };

  const handleDownloadCSV = async (reportId: string) => {
    setRunningReportId(reportId);
    try {
      const res = await fetch(`/api/admin/custom-reports/${reportId}/run`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'x-csrf-token': getCsrfToken() },
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Failed to download report');
      }

      const blob = await res.blob();
      const disposition = res.headers.get('Content-Disposition');
      const filenameMatch = disposition?.match(/filename="?(.+?)"?$/);
      const filename = filenameMatch?.[1] || 'report.csv';

      const dlUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = dlUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(dlUrl);
      toast.success('CSV downloaded');
    } catch (err: any) {
      toast.error(err.message || 'Failed to download CSV');
    } finally {
      setRunningReportId(null);
    }
  };

  const handleDuplicateReport = async (report: ReportConfig) => {
    if (!selectedClientId) return;

    setSaving(true);
    try {
      const res = await fetch('/api/admin/custom-reports', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': getCsrfToken(),
        },
        body: JSON.stringify({
          clientId: selectedClientId,
          name: `${report.name} (Copy)`,
          description: report.description,
          dataSource: report.dataSource,
          reportType: report.reportType,
          chartType: report.chartType,
          selectedFields: report.selectedFields,
          filters: report.filters,
          groupBy: report.groupBy,
          orderBy: report.orderBy,
          schedule: report.schedule,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to duplicate report');

      setReports([data.report, ...reports]);
      toast.success('Report duplicated');
    } catch (err: any) {
      toast.error(err.message || 'Failed to duplicate report');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveReport = async () => {
    if (!formData.name || !formData.dataSource || !formData.reportType) {
      toast.error('Please fill in all required fields');
      return;
    }
    if (formData.selectedFields.length === 0) {
      toast.error('Please select at least one field');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/admin/custom-reports', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': getCsrfToken(),
        },
        body: JSON.stringify({
          clientId: selectedClientId,
          name: formData.name,
          description: formData.description,
          dataSource: formData.dataSource,
          reportType: formData.reportType,
          chartType: formData.chartType || null,
          selectedFields: formData.selectedFields,
          fieldLabels: formData.fieldLabels,
          selectedBoardIds: formData.selectedBoardIds,
          filters: formData.filters,
          groupBy: formData.groupBy,
          orderBy: formData.orderBy,
          schedule: formData.scheduleEnabled ? {
            enabled: true,
            frequency: formData.scheduleFrequency,
            time: formData.scheduleTime,
            timezone: formData.scheduleTimezone,
            ...(formData.scheduleFrequency === 'weekly' ? { dayOfWeek: formData.scheduleDayOfWeek } : {}),
            ...(formData.scheduleFrequency === 'monthly' ? {
              monthlyMode: formData.scheduleMonthlyMode,
              ...(formData.scheduleMonthlyMode === 'day' ? { dayOfMonth: formData.scheduleDayOfMonth } : {}),
            } : {}),
            recipients: recipientsText.split(/[\n,;]+/).map(e => e.trim()).filter(Boolean),
          } : null,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to create report');

      setReports([data.report, ...reports]);
      setIsCreateModalOpen(false);
      toast.success('Report created');
    } catch (err: any) {
      toast.error(err.message || 'Failed to create report');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateReport = async () => {
    if (!selectedReport) return;

    setSaving(true);
    try {
      const res = await fetch(`/api/admin/custom-reports/${selectedReport.id}`, {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': getCsrfToken(),
        },
        body: JSON.stringify({
          clientId: selectedClientId,
          name: formData.name,
          description: formData.description,
          dataSource: formData.dataSource,
          reportType: formData.reportType,
          chartType: formData.chartType || null,
          selectedFields: formData.selectedFields,
          fieldLabels: formData.fieldLabels,
          selectedBoardIds: formData.selectedBoardIds,
          filters: formData.filters,
          groupBy: formData.groupBy,
          orderBy: formData.orderBy,
          schedule: formData.scheduleEnabled ? {
            enabled: true,
            frequency: formData.scheduleFrequency,
            time: formData.scheduleTime,
            timezone: formData.scheduleTimezone,
            ...(formData.scheduleFrequency === 'weekly' ? { dayOfWeek: formData.scheduleDayOfWeek } : {}),
            ...(formData.scheduleFrequency === 'monthly' ? {
              monthlyMode: formData.scheduleMonthlyMode,
              ...(formData.scheduleMonthlyMode === 'day' ? { dayOfMonth: formData.scheduleDayOfMonth } : {}),
            } : {}),
            recipients: recipientsText.split(/[\n,;]+/).map(e => e.trim()).filter(Boolean),
          } : null,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to update report');

      setReports(reports.map(r => r.id === selectedReport.id ? data.report : r));
      setIsEditModalOpen(false);
      toast.success('Report updated');
    } catch (err: any) {
      toast.error(err.message || 'Failed to update report');
    } finally {
      setSaving(false);
    }
  };

  const addFilter = () => {
    setFormData({
      ...formData,
      filters: [...formData.filters, { field: '', operator: '', value: '' }]
    });
  };

  const removeFilter = (index: number) => {
    setFormData({
      ...formData,
      filters: formData.filters.filter((_, i) => i !== index)
    });
  };

  const updateFilter = (index: number, updates: Partial<{ field: string; operator: string; value: string }>) => {
    setFormData({
      ...formData,
      filters: formData.filters.map((f, i) => i === index ? { ...f, ...updates } : f)
    });
  };

  const activeFieldGroups = formData.dataSource === 'monday'
    ? mondayFieldGroups
    : formData.dataSource === 'portal'
    ? portalFieldGroups
    : [...mondayFieldGroups, ...portalFieldGroups];

  // Filter Monday boards to only selected ones for dropdowns
  const selectedFieldGroups = activeFieldGroups.filter(g => {
    if (g.source === 'monday' && formData.selectedBoardIds.length > 0) {
      return formData.selectedBoardIds.includes(g.groupId.replace('board_', ''));
    }
    return true;
  });

  // Flat list of all fields for filters/groupBy dropdowns
  const allFieldsFlat = selectedFieldGroups.flatMap(g =>
    g.fields.map(f => ({ ...f, groupName: g.groupName }))
  );
  // Deduplicate by id
  const uniqueFieldsFlat = allFieldsFlat.filter((f, i, arr) => arr.findIndex(x => x.id === f.id) === i);

  const formatDate = (dateStr: string | null | undefined) => {
    if (!dateStr) return null;
    const d = new Date(dateStr);
    return isNaN(d.getTime()) ? null : d.toLocaleDateString();
  };

  const renderFormContent = (isEdit: boolean) => (
    <DialogContent className="max-w-5xl max-h-[90vh] overflow-hidden">
      <DialogHeader>
        <DialogTitle>{isEdit ? 'Edit Report' : 'Create Custom Report'}</DialogTitle>
        <DialogDescription>
          Configure data sources, fields, filters, and scheduling for your custom report
        </DialogDescription>
      </DialogHeader>

      <div className="overflow-y-auto max-h-[calc(90vh-200px)] pr-4">
        <Tabs defaultValue="basic" className="w-full">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="basic">Basic Info</TabsTrigger>
            <TabsTrigger value="data">Data & Fields</TabsTrigger>
            <TabsTrigger value="filters">Filters & Sorting</TabsTrigger>
            <TabsTrigger value="schedule">Schedule</TabsTrigger>
          </TabsList>

          {/* Basic Info Tab */}
          <TabsContent value="basic" className="space-y-4 mt-4">
            <div>
              <Label htmlFor="reportName">Report Name <span className="text-red-500">*</span></Label>
              <Input
                id="reportName"
                placeholder="e.g., Monthly Revenue Report"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              />
            </div>

            <div>
              <Label htmlFor="reportDesc">Description</Label>
              <Textarea
                id="reportDesc"
                placeholder="Brief description of this report"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                rows={3}
              />
            </div>

            <div>
              <Label>Data Source <span className="text-red-500">*</span></Label>
              <Select value={formData.dataSource} onValueChange={(value) => setFormData({ ...formData, dataSource: value, selectedFields: [], selectedBoardIds: [] })}>
                <SelectTrigger>
                  <SelectValue placeholder="Select data source" />
                </SelectTrigger>
                <SelectContent>
                  {DATA_SOURCES.map(source => (
                    <SelectItem key={source.id} value={source.id}>
                      {source.icon} {source.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>Report Type <span className="text-red-500">*</span></Label>
              <div className="grid grid-cols-2 gap-3 mt-2">
                {REPORT_TYPES.map(type => (
                  <Card
                    key={type.id}
                    className={`cursor-pointer transition-all ${
                      formData.reportType === type.id ? 'border-blue-500 bg-blue-50' : 'hover:border-gray-400'
                    }`}
                    onClick={() => setFormData({ ...formData, reportType: type.id })}
                  >
                    <CardContent className="p-4">
                      <div className="flex items-center gap-3">
                        {type.icon}
                        <div>
                          <p className="font-medium text-sm">{type.name}</p>
                          <p className="text-xs text-gray-500">{type.description}</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>

            {formData.reportType === 'chart' && (
              <div>
                <Label>Chart Type</Label>
                <Select value={formData.chartType} onValueChange={(value) => setFormData({ ...formData, chartType: value })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select chart type" />
                  </SelectTrigger>
                  <SelectContent>
                    {CHART_TYPES.map(chart => (
                      <SelectItem key={chart.id} value={chart.id}>
                        {chart.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </TabsContent>

          {/* Data & Fields Tab */}
          <TabsContent value="data" className="space-y-4 mt-4">
            {!formData.dataSource ? (
              <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>Please select a data source in the Basic Info tab first.</AlertDescription>
              </Alert>
            ) : activeFieldGroups.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-gray-500">
                <Loader className="h-6 w-6 mb-2" />
                <p className="text-sm">Loading available fields for this client...</p>
                <p className="text-xs mt-1">If this persists, the client may not have Monday.com boards configured.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Board Selector — only for Monday/Combined data sources */}
                {(formData.dataSource === 'monday' || formData.dataSource === 'combined') && mondayFieldGroups.length > 0 && (
                  <div>
                    <Label className="mb-3 block">Select Boards to Include <span className="text-red-500">*</span></Label>
                    <div className="border rounded-lg p-4 space-y-2">
                      {mondayFieldGroups.map(group => {
                        const boardId = group.groupId.replace('board_', '');
                        const isSelected = formData.selectedBoardIds.includes(boardId);
                        return (
                          <div key={group.groupId} className="flex items-center gap-3">
                            <Checkbox
                              checked={isSelected}
                              onCheckedChange={(checked) => {
                                const newBoardIds = checked
                                  ? [...formData.selectedBoardIds, boardId]
                                  : formData.selectedBoardIds.filter(id => id !== boardId);
                                // Also remove fields from deselected boards
                                const remainingGroups = mondayFieldGroups.filter(g =>
                                  newBoardIds.includes(g.groupId.replace('board_', ''))
                                );
                                const remainingFieldIds = new Set(remainingGroups.flatMap(g => g.fields.map(f => f.id)));
                                // Keep portal fields + fields that exist in remaining boards
                                const newFields = formData.selectedFields.filter(f =>
                                  remainingFieldIds.has(f) || portalFieldGroups.some(pg => pg.fields.some(pf => pf.id === f))
                                );
                                setFormData({ ...formData, selectedBoardIds: newBoardIds, selectedFields: newFields });
                              }}
                            />
                            <div className="flex items-center gap-2">
                              <Badge variant="default" className="text-xs">Monday.com</Badge>
                              <span className="text-sm font-medium">{group.groupName}</span>
                              <span className="text-xs text-gray-400">({group.fields.length} fields)</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                <Label className="mb-3 block">Select Fields to Include <span className="text-red-500">*</span></Label>
                {(formData.dataSource === 'monday' || formData.dataSource === 'combined') && formData.selectedBoardIds.length === 0 && mondayFieldGroups.length > 0 ? (
                  <div className="border rounded-lg p-6 text-center text-gray-500 text-sm">
                    Please select at least one board above to see available fields.
                  </div>
                ) : (
                <div className="border rounded-lg">
                  <div className="p-3 border-b">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                      <Input
                        placeholder="Search fields..."
                        className="pl-9 h-8 text-sm"
                        value={fieldSearchQuery}
                        onChange={(e) => setFieldSearchQuery(e.target.value)}
                      />
                    </div>
                  </div>
                  <ScrollArea className="h-[350px] p-4">
                    <div className="space-y-6">
                      {activeFieldGroups.filter(group => {
                        // For Monday boards, only show fields from selected boards
                        if (group.source === 'monday') {
                          const boardId = group.groupId.replace('board_', '');
                          return formData.selectedBoardIds.includes(boardId);
                        }
                        return true; // Always show portal groups
                      }).map(group => {
                        const filteredFields = fieldSearchQuery
                          ? group.fields.filter(field => field.name.toLowerCase().includes(fieldSearchQuery.toLowerCase()))
                          : group.fields;
                        if (filteredFields.length === 0) return null;
                        return (
                          <div key={group.groupId}>
                            <div className="flex items-center gap-2 mb-3 pb-2 border-b">
                              <Badge variant={group.source === 'monday' ? 'default' : 'secondary'} className="text-xs">
                                {group.source === 'monday' ? '📊 Monday.com' : '💾 Portal'}
                              </Badge>
                              <span className="font-semibold text-sm text-gray-800">{group.groupName}</span>
                              <span className="text-xs text-gray-400">({filteredFields.length} fields)</span>
                            </div>
                            <div className="space-y-2 pl-2">
                              {filteredFields.map(field => {
                                const isSelected = formData.selectedFields.includes(field.id);
                                return (
                                <div key={`${group.groupId}_${field.id}`} className="flex flex-col gap-1">
                                  <div className="flex items-center gap-3">
                                    <Checkbox
                                      checked={isSelected}
                                      onCheckedChange={(checked) => {
                                        setFormData({
                                          ...formData,
                                          selectedFields: checked
                                            ? [...formData.selectedFields, field.id]
                                            : formData.selectedFields.filter(f => f !== field.id)
                                        });
                                      }}
                                    />
                                    <div className="flex-1">
                                      <Label className="font-normal cursor-pointer text-sm">
                                        {field.name}
                                        <Badge variant="outline" className="ml-2 text-xs">{field.type}</Badge>
                                      </Label>
                                    </div>
                                  </div>
                                  {/* Per-report column header rename (only for selected fields) */}
                                  {isSelected && (
                                    <Input
                                      value={formData.fieldLabels[field.id] || ''}
                                      onChange={(e) => setFormData({
                                        ...formData,
                                        fieldLabels: { ...formData.fieldLabels, [field.id]: e.target.value }
                                      })}
                                      placeholder={`Rename column in report (default: ${field.name})`}
                                      className="h-7 text-xs ml-6"
                                    />
                                  )}
                                </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                      {activeFieldGroups.every(group => {
                        const filtered = fieldSearchQuery
                          ? group.fields.filter(f => f.name.toLowerCase().includes(fieldSearchQuery.toLowerCase()))
                          : group.fields;
                        return filtered.length === 0;
                      }) && fieldSearchQuery && (
                        <div className="text-center text-gray-400 text-sm py-6">No fields matching &ldquo;{fieldSearchQuery}&rdquo;</div>
                      )}
                    </div>
                  </ScrollArea>
                </div>
                )}
                </div>
              </div>
            )}

            {formData.selectedFields.length > 0 && (
              <div className="p-3 bg-blue-50 rounded-lg">
                <p className="text-sm font-medium text-blue-900">
                  Selected: {formData.selectedFields.length} field{formData.selectedFields.length !== 1 ? 's' : ''}
                </p>
              </div>
            )}
          </TabsContent>

          {/* Filters & Sorting Tab */}
          <TabsContent value="filters" className="space-y-4 mt-4">
            <div>
              <div className="flex items-center justify-between mb-3">
                <Label>Filters (Optional)</Label>
                <Button size="sm" variant="outline" onClick={addFilter}>
                  <Plus className="h-4 w-4 mr-1" />
                  Add Filter
                </Button>
              </div>

              <div className="space-y-3">
                {formData.filters.map((filter, index) => {
                  const selectedField = uniqueFieldsFlat.find(f => f.id === filter.field);
                  const fieldType = selectedField?.type || 'text';
                  const filteredOperators = OPERATORS.filter(op => op.types.includes(fieldType));
                  const hideValue = ['is_empty', 'is_not_empty', 'today', 'yesterday', 'tomorrow', 'in_last_7_days', 'in_last_30_days', 'this_week', 'this_month'].includes(filter.operator);

                  return (
                  <Card key={index}>
                    <CardContent className="p-4">
                      <div className="grid grid-cols-12 gap-3">
                        <div className="col-span-4">
                          <Select
                            value={filter.field}
                            onValueChange={(value) => updateFilter(index, { field: value, operator: '', value: '' })}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Select field" />
                            </SelectTrigger>
                            <SelectContent>
                              {uniqueFieldsFlat.map(field => (
                                <SelectItem key={field.id} value={field.id}>
                                  {field.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="col-span-3">
                          <Select
                            value={filter.operator}
                            onValueChange={(value) => updateFilter(index, { operator: value })}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Operator" />
                            </SelectTrigger>
                            <SelectContent>
                              {filteredOperators.map(op => (
                                <SelectItem key={op.id} value={op.id}>
                                  {op.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="col-span-4">
                          {hideValue ? (
                            <Input disabled placeholder="No value needed" />
                          ) : filter.operator === 'custom_range' ? (
                            <div className="flex gap-2">
                              <Input
                                type="date"
                                value={(filter.value || '').split('|')[0] || ''}
                                onChange={(e) => {
                                  const end = (filter.value || '').split('|')[1] || '';
                                  updateFilter(index, { value: `${e.target.value}|${end}` });
                                }}
                              />
                              <Input
                                type="date"
                                value={(filter.value || '').split('|')[1] || ''}
                                onChange={(e) => {
                                  const start = (filter.value || '').split('|')[0] || '';
                                  updateFilter(index, { value: `${start}|${e.target.value}` });
                                }}
                              />
                            </div>
                          ) : fieldType === 'date' ? (
                            <Input
                              type="date"
                              value={filter.value}
                              onChange={(e) => updateFilter(index, { value: e.target.value })}
                            />
                          ) : fieldType === 'number' ? (
                            <Input
                              type="number"
                              placeholder="Enter number"
                              value={filter.value}
                              onChange={(e) => updateFilter(index, { value: e.target.value })}
                            />
                          ) : (fieldType === 'status' && (selectedField?.options?.length || 0) > 0 && ['equals', 'not_equals'].includes(filter.operator)) ? (
                            (() => {
                              const opts = selectedField?.options || [];
                              const selected = (filter.value || '').split(',').map(s => s.trim()).filter(Boolean);
                              const toggle = (opt: string) => {
                                const next = selected.includes(opt) ? selected.filter(s => s !== opt) : [...selected, opt];
                                updateFilter(index, { value: next.join(',') });
                              };
                              return (
                                <Popover>
                                  <PopoverTrigger asChild>
                                    <Button variant="outline" className="w-full justify-start font-normal h-10">
                                      <span className="truncate">{selected.length ? selected.join(', ') : 'Select value(s)'}</span>
                                    </Button>
                                  </PopoverTrigger>
                                  <PopoverContent className="w-56 p-2 max-h-64 overflow-y-auto" align="start">
                                    {opts.length === 0 ? (
                                      <p className="text-xs text-gray-400 px-2 py-1">No options</p>
                                    ) : opts.map(opt => (
                                      <label key={opt} className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-gray-50 cursor-pointer text-sm">
                                        <Checkbox checked={selected.includes(opt)} onCheckedChange={() => toggle(opt)} />
                                        <span className="truncate">{opt}</span>
                                      </label>
                                    ))}
                                  </PopoverContent>
                                </Popover>
                              );
                            })()
                          ) : (
                            <Input
                              placeholder="Enter value"
                              value={filter.value}
                              onChange={(e) => updateFilter(index, { value: e.target.value })}
                            />
                          )}
                        </div>
                        <div className="col-span-1 flex items-center">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => removeFilter(index)}
                          >
                            <Trash2 className="h-4 w-4 text-red-600" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                  );
                })}

                {formData.filters.length === 0 && (
                  <p className="text-sm text-gray-500 text-center py-4">
                    No filters added. Click &quot;Add Filter&quot; to create conditions.
                  </p>
                )}
              </div>
            </div>

            <Separator />

            <div>
              <Label>Group By (Optional)</Label>
              <Select
                value={formData.groupBy[0] || 'none'}
                onValueChange={(value) => setFormData({ ...formData, groupBy: value !== 'none' ? [value] : [] })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select field to group by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {formData.selectedFields.map(fieldId => {
                    const field = uniqueFieldsFlat.find(f => f.id === fieldId);
                    return field ? (
                      <SelectItem key={field.id} value={field.id}>
                        {field.name}
                      </SelectItem>
                    ) : null;
                  })}
                </SelectContent>
              </Select>
            </div>

            <Separator />

            <div>
              <div className="flex items-center justify-between mb-3">
                <Label>Sort By (Optional)</Label>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setFormData({ ...formData, orderBy: [...formData.orderBy, { field: '', direction: 'asc' }] })}
                  disabled={formData.orderBy.length >= 3}
                >
                  <Plus className="h-4 w-4 mr-1" />
                  Add Sort
                </Button>
              </div>

              <div className="space-y-3">
                {formData.orderBy.map((sort, index) => (
                  <Card key={index}>
                    <CardContent className="p-4">
                      <div className="grid grid-cols-12 gap-3">
                        <div className="col-span-5">
                          <Select
                            value={sort.field}
                            onValueChange={(value) => {
                              const updated = [...formData.orderBy];
                              updated[index] = { ...updated[index], field: value };
                              setFormData({ ...formData, orderBy: updated });
                            }}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Select field" />
                            </SelectTrigger>
                            <SelectContent>
                              {formData.selectedFields.map(fieldId => {
                                const field = uniqueFieldsFlat.find(f => f.id === fieldId);
                                return field ? (
                                  <SelectItem key={field.id} value={field.id}>
                                    {field.name}
                                  </SelectItem>
                                ) : null;
                              })}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="col-span-5">
                          <Select
                            value={sort.direction}
                            onValueChange={(value) => {
                              const updated = [...formData.orderBy];
                              updated[index] = { ...updated[index], direction: value as 'asc' | 'desc' };
                              setFormData({ ...formData, orderBy: updated });
                            }}
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="asc">Ascending (A-Z, 0-9, Oldest first)</SelectItem>
                              <SelectItem value="desc">Descending (Z-A, 9-0, Newest first)</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="col-span-2 flex items-center">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              const updated = formData.orderBy.filter((_, i) => i !== index);
                              setFormData({ ...formData, orderBy: updated });
                            }}
                          >
                            <Trash2 className="h-4 w-4 text-red-600" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}

                {formData.orderBy.length === 0 && (
                  <p className="text-sm text-gray-500 text-center py-4">
                    No sorting applied. Click &quot;Add Sort&quot; to order results.
                  </p>
                )}
              </div>
            </div>
          </TabsContent>

          {/* Schedule Tab */}
          <TabsContent value="schedule" className="space-y-4 mt-4">
            <div className="flex items-center justify-between">
              <div>
                <Label>Enable Scheduled Reports</Label>
                <p className="text-xs text-gray-500">Automatically generate and email this report</p>
              </div>
              <Checkbox
                checked={formData.scheduleEnabled}
                onCheckedChange={(checked) => setFormData({ ...formData, scheduleEnabled: checked as boolean })}
              />
            </div>

            {formData.scheduleEnabled && (
              <>
                <Separator />
                <div>
                  <Label>Frequency</Label>
                  <Select
                    value={formData.scheduleFrequency}
                    onValueChange={(value: any) => setFormData({ ...formData, scheduleFrequency: value })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="daily">Daily</SelectItem>
                      <SelectItem value="weekly">Weekly</SelectItem>
                      <SelectItem value="monthly">Monthly</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {formData.scheduleFrequency === 'weekly' && (
                  <div>
                    <Label>Day of Week</Label>
                    <Select
                      value={String(formData.scheduleDayOfWeek)}
                      onValueChange={(value: string) => setFormData({ ...formData, scheduleDayOfWeek: parseInt(value, 10) })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="0">Sunday</SelectItem>
                        <SelectItem value="1">Monday</SelectItem>
                        <SelectItem value="2">Tuesday</SelectItem>
                        <SelectItem value="3">Wednesday</SelectItem>
                        <SelectItem value="4">Thursday</SelectItem>
                        <SelectItem value="5">Friday</SelectItem>
                        <SelectItem value="6">Saturday</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-gray-500 mt-1">Report is sent every week on this day</p>
                  </div>
                )}

                {formData.scheduleFrequency === 'monthly' && (
                  <div>
                    <Label>Monthly Schedule</Label>
                    <Select
                      value={formData.scheduleMonthlyMode}
                      onValueChange={(value: any) => setFormData({ ...formData, scheduleMonthlyMode: value })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="first">1st of the month</SelectItem>
                        <SelectItem value="last">Last day of the month</SelectItem>
                        <SelectItem value="day">Specific day of the month</SelectItem>
                      </SelectContent>
                    </Select>
                    {formData.scheduleMonthlyMode === 'day' && (
                      <div className="mt-2">
                        <Label>Day of Month (1-31)</Label>
                        <Input
                          type="number"
                          min={1}
                          max={31}
                          value={formData.scheduleDayOfMonth}
                          onChange={(e) => {
                            const n = parseInt(e.target.value, 10);
                            const clamped = isNaN(n) ? 1 : Math.min(31, Math.max(1, n));
                            setFormData({ ...formData, scheduleDayOfMonth: clamped });
                          }}
                        />
                        <p className="text-xs text-gray-500 mt-1">
                          Days beyond a month&apos;s length fall back to that month&apos;s last day
                        </p>
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <Label>Delivery Time</Label>
                  <Select
                    value={formData.scheduleTime}
                    onValueChange={(value: string) => setFormData({ ...formData, scheduleTime: value })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select time" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="00:00">12:00 AM (Midnight)</SelectItem>
                      <SelectItem value="01:00">1:00 AM</SelectItem>
                      <SelectItem value="02:00">2:00 AM</SelectItem>
                      <SelectItem value="03:00">3:00 AM</SelectItem>
                      <SelectItem value="04:00">4:00 AM</SelectItem>
                      <SelectItem value="05:00">5:00 AM</SelectItem>
                      <SelectItem value="06:00">6:00 AM</SelectItem>
                      <SelectItem value="07:00">7:00 AM</SelectItem>
                      <SelectItem value="08:00">8:00 AM</SelectItem>
                      <SelectItem value="09:00">9:00 AM</SelectItem>
                      <SelectItem value="10:00">10:00 AM</SelectItem>
                      <SelectItem value="11:00">11:00 AM</SelectItem>
                      <SelectItem value="12:00">12:00 PM (Noon)</SelectItem>
                      <SelectItem value="13:00">1:00 PM</SelectItem>
                      <SelectItem value="14:00">2:00 PM</SelectItem>
                      <SelectItem value="15:00">3:00 PM</SelectItem>
                      <SelectItem value="16:00">4:00 PM</SelectItem>
                      <SelectItem value="17:00">5:00 PM</SelectItem>
                      <SelectItem value="18:00">6:00 PM</SelectItem>
                      <SelectItem value="19:00">7:00 PM</SelectItem>
                      <SelectItem value="20:00">8:00 PM</SelectItem>
                      <SelectItem value="21:00">9:00 PM</SelectItem>
                      <SelectItem value="22:00">10:00 PM</SelectItem>
                      <SelectItem value="23:00">11:00 PM</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label>Timezone</Label>
                  <Select
                    value={formData.scheduleTimezone}
                    onValueChange={(value: string) => setFormData({ ...formData, scheduleTimezone: value })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select timezone" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="America/New_York">Eastern Time (ET)</SelectItem>
                      <SelectItem value="America/Chicago">Central Time (CST)</SelectItem>
                      <SelectItem value="America/Denver">Mountain Time (MT)</SelectItem>
                      <SelectItem value="America/Los_Angeles">Pacific Time (PT)</SelectItem>
                      <SelectItem value="America/Anchorage">Alaska Time (AKT)</SelectItem>
                      <SelectItem value="Pacific/Honolulu">Hawaii Time (HT)</SelectItem>
                      <SelectItem value="Asia/Karachi">Pakistan Time (PKT)</SelectItem>
                      <SelectItem value="UTC">UTC</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-gray-500 mt-1">
                    Report will be sent at the selected time in this timezone
                  </p>
                </div>

                <div>
                  <Label>Email Recipients</Label>
                  <Textarea
                    placeholder="Enter email addresses (separate with commas or new lines)"
                    value={recipientsText}
                    onChange={(e) => setRecipientsText(e.target.value)}
                    rows={4}
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Reports will be sent to these email addresses. Separate multiple addresses with commas or new lines.
                  </p>
                </div>
              </>
            )}
          </TabsContent>
        </Tabs>
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={() => isEdit ? setIsEditModalOpen(false) : setIsCreateModalOpen(false)} disabled={saving}>
          Cancel
        </Button>
        <Button onClick={isEdit ? handleUpdateReport : handleSaveReport} disabled={saving}>
          {saving ? <Loader className="h-4 w-4 mr-2" /> : <Save className="h-4 w-4 mr-2" />}
          {isEdit ? 'Update' : 'Create'} Report
        </Button>
      </DialogFooter>
    </DialogContent>
  );

  return (
    <div className="p-4 md:p-6">
      {/* Page Header */}
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-2">
          <FileText className="h-8 w-8 text-purple-600" />
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Custom Reports</h1>
            <p className="text-gray-600">Create and manage custom reports from Monday.com and portal data</p>
          </div>
        </div>
      </div>

      {/* Top view switcher: per-client builder vs cross-practice tracking */}
      <div className="flex gap-2 mb-6 border-b border-gray-200">
        <button
          onClick={() => setTopView('builder')}
          className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${topView === 'builder' ? 'border-purple-600 text-purple-700' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
        >
          My Reports
        </button>
        <button
          onClick={() => setTopView('tracking')}
          className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${topView === 'tracking' ? 'border-purple-600 text-purple-700' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
        >
          Report Tracking (All Practices)
        </button>
      </div>

      {topView === 'tracking' ? (
        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="text-lg">All Reports — Tracking</CardTitle>
                <p className="text-sm text-gray-500 mt-0.5">Every custom report across all practices, including reports created by medical practices themselves.</p>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <Input
                    placeholder="Search report / practice / creator..."
                    value={trackingSearch}
                    onChange={(e) => setTrackingSearch(e.target.value)}
                    className="pl-8 w-full sm:w-64"
                  />
                </div>
                <Button variant="outline" size="sm" onClick={fetchAllReports} disabled={loadingAll}>
                  {loadingAll ? <Loader className="h-4 w-4" /> : <RefreshCw className="h-4 w-4" />}
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {loadingAll ? (
              <div className="flex items-center justify-center py-12">
                <Loader className="h-6 w-6 text-purple-600" />
                <span className="ml-2 text-gray-600">Loading reports...</span>
              </div>
            ) : allReportsError ? (
              <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription>{allReportsError}</AlertDescription></Alert>
            ) : (() => {
              const q = trackingSearch.trim().toLowerCase();
              const rows = q
                ? allReports.filter(r =>
                    (r.name || '').toLowerCase().includes(q) ||
                    (r.practiceName || '').toLowerCase().includes(q) ||
                    (r.createdBy || '').toLowerCase().includes(q))
                : allReports;
              if (rows.length === 0) {
                return <div className="text-center py-12 text-gray-500">No reports found.</div>;
              }
              const fmt = (iso: string | null) => iso ? new Date(iso).toLocaleString() : 'Never';
              return (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs uppercase text-gray-500">
                        <th className="py-2 px-3 font-medium">Report</th>
                        <th className="py-2 px-3 font-medium">Practice</th>
                        <th className="py-2 px-3 font-medium">Created By</th>
                        <th className="py-2 px-3 font-medium">Source</th>
                        <th className="py-2 px-3 font-medium">Schedule</th>
                        <th className="py-2 px-3 font-medium">Status</th>
                        <th className="py-2 px-3 font-medium">Created</th>
                        <th className="py-2 px-3 font-medium">Last Run</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map(r => (
                        <tr key={r.id} className="border-b border-gray-100 hover:bg-gray-50">
                          <td className="py-2.5 px-3 font-medium text-gray-900">{r.name}</td>
                          <td className="py-2.5 px-3 text-gray-700">{r.practiceName}</td>
                          <td className="py-2.5 px-3 text-gray-700">
                            <div>{r.createdBy || '—'}</div>
                            {r.createdByName && <div className="text-xs text-gray-400">{r.createdByName}</div>}
                          </td>
                          <td className="py-2.5 px-3">
                            <Badge variant="outline" className={r.createdByType === 'medical_practice' ? 'bg-teal-50 text-teal-700 border-teal-200' : 'bg-purple-50 text-purple-700 border-purple-200'}>
                              {r.createdByType === 'medical_practice' ? 'Medical Practice' : 'Admin'}
                            </Badge>
                          </td>
                          <td className="py-2.5 px-3 text-gray-700">
                            {r.scheduleEnabled ? `${r.scheduleFrequency || 'scheduled'} · ${r.recipientsCount} recipient${r.recipientsCount === 1 ? '' : 's'}` : 'Manual'}
                          </td>
                          <td className="py-2.5 px-3">
                            <Badge variant="outline" className={r.isActive ? 'bg-green-50 text-green-700 border-green-200' : 'bg-gray-100 text-gray-600 border-gray-200'}>
                              {r.isActive ? 'Active' : 'Inactive'}
                            </Badge>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap text-gray-600">{fmt(r.createdAt)}</td>
                          <td className="py-2.5 px-3 whitespace-nowrap text-gray-600">{fmt(r.lastRun)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })()}
          </CardContent>
        </Card>
      ) : (
      <>
      {/* Client Selector */}
      <Card className="mb-6">
        <CardContent className="pt-6">
          <div className="flex items-center gap-4">
            <Building2 className="h-5 w-5 text-gray-500" />
            <div className="flex-1">
              <Label className="mb-1 block text-sm font-medium">Select Client</Label>
              <Select value={selectedClientId} onValueChange={setSelectedClientId}>
                <SelectTrigger className="w-full max-w-md">
                  <SelectValue placeholder="Choose a client to manage reports..." />
                </SelectTrigger>
                <SelectContent>
                  {clients.map(client => (
                    <SelectItem key={client.id} value={client.id}>
                      {client.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {!selectedClientId ? (
        <Card className="p-12 text-center">
          <Building2 className="h-12 w-12 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-900 mb-2">Select a Client</h3>
          <p className="text-gray-600">Choose a client above to view and manage their custom reports</p>
        </Card>
      ) : loading || loadedClientId !== selectedClientId ? (
        <div className="flex items-center justify-center py-12">
          <BrandLoader label="Loading reports" />
        </div>
      ) : error ? (
        <Alert variant="destructive" className="mb-6">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : (
        <>
          {/* Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mb-6">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Reports</CardTitle>
                <FileText className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{reports.length}</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Scheduled</CardTitle>
                <Clock className="h-4 w-4 text-blue-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {reports.filter(r => r.schedule?.enabled).length}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Active</CardTitle>
                <CheckCircle2 className="h-4 w-4 text-green-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {reports.filter(r => r.isActive).length}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Last 24h</CardTitle>
                <TrendingUp className="h-4 w-4 text-purple-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {reports.filter(r => {
                    if (!r.lastRun) return false;
                    return (Date.now() - new Date(r.lastRun).getTime()) < 24 * 60 * 60 * 1000;
                  }).length}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Tabs */}
          <Tabs value={activeTab} onValueChange={setActiveTab} className="mb-6">
            <TabsList>
              <TabsTrigger value="all">All Reports</TabsTrigger>
              <TabsTrigger value="scheduled">Scheduled</TabsTrigger>
              <TabsTrigger value="active">Active</TabsTrigger>
              <TabsTrigger value="history">History</TabsTrigger>
            </TabsList>
          </Tabs>

          {/* Actions & Search */}
          <div className="flex flex-col sm:flex-row gap-4 mb-6">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                placeholder="Search reports..."
                className="pl-10"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <Button onClick={handleCreateReport}>
              <Plus className="h-4 w-4 mr-2" />
              Create Report
            </Button>
          </div>

          {/* Reports List */}
          <div className="space-y-4">
            {filteredReports.map(report => (
              <Card key={report.id}>
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <CardTitle className="text-lg">{report.name}</CardTitle>
                        {report.isActive && (
                          <Badge className="bg-green-100 text-green-800">Active</Badge>
                        )}
                        {report.schedule?.enabled && (
                          <Badge variant="secondary">
                            <Clock className="h-3 w-3 mr-1" />
                            {report.schedule.frequency}{report.schedule.time ? ` at ${(() => { const h = parseInt(report.schedule.time.split(':')[0]); return h === 0 ? '12 AM' : h === 12 ? '12 PM' : h > 12 ? `${h-12} PM` : `${h} AM`; })()} ${report.schedule.timezone ? ({ 'America/New_York': 'ET', 'America/Chicago': 'CST', 'America/Denver': 'MT', 'America/Los_Angeles': 'PT', 'America/Anchorage': 'AKT', 'Pacific/Honolulu': 'HT', 'Asia/Karachi': 'PKT', 'UTC': 'UTC' }[report.schedule.timezone] || '') : 'ET'}` : ''}
                          </Badge>
                        )}
                      </div>
                      <CardDescription className="mb-3">{report.description}</CardDescription>
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="outline">
                          {DATA_SOURCES.find(s => s.id === report.dataSource)?.icon}{' '}
                          {DATA_SOURCES.find(s => s.id === report.dataSource)?.name}
                        </Badge>
                        <Badge variant="outline">
                          {REPORT_TYPES.find(t => t.id === report.reportType)?.name}
                        </Badge>
                        <Badge variant="outline">
                          {report.selectedFields.length} field{report.selectedFields.length !== 1 ? 's' : ''}
                        </Badge>
                        {report.lastRun && formatDate(report.lastRun) && (
                          <Badge variant="outline" className="text-xs">
                            Last run: {formatDate(report.lastRun)}
                          </Badge>
                        )}
                      </div>
                      {report.schedule?.enabled && report.schedule.recipients?.length > 0 && (
                        <div className="flex items-center gap-1 mt-2 text-xs text-gray-500">
                          <Mail className="h-3 w-3" />
                          <span>{report.schedule.recipients.join(', ')}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRunReport(report.id)}
                        disabled={runningReportId === report.id}
                        title="Run & Download"
                      >
                        {runningReportId === report.id
                          ? <Loader className="h-4 w-4" />
                          : <Play className="h-4 w-4" />
                        }
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDownloadCSV(report.id)}
                        disabled={runningReportId === report.id}
                        title="Download CSV"
                      >
                        <Download className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDuplicateReport(report)}
                        disabled={saving}
                        title="Duplicate"
                      >
                        <Copy className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleEditReport(report)}
                        title="Edit"
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteReport(report.id)}
                        title="Delete"
                      >
                        <Trash2 className="h-4 w-4 text-red-600" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>

                {report.filters.length > 0 && (
                  <CardContent>
                    <div className="flex items-center gap-2 text-sm text-gray-600">
                      <Filter className="h-4 w-4" />
                      <span className="font-medium">Filters:</span>
                      <span>{report.filters.length} active</span>
                    </div>
                  </CardContent>
                )}
              </Card>
            ))}
          </div>

          {filteredReports.length === 0 && activeTab !== 'history' && (
            <Card className="p-12 text-center">
              <FileText className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-gray-900 mb-2">No reports found</h3>
              <p className="text-gray-600 mb-4">
                {searchQuery ? 'Try adjusting your search' : 'Create your first custom report to get started'}
              </p>
              {!searchQuery && (
                <Button onClick={handleCreateReport}>
                  <Plus className="h-4 w-4 mr-2" />
                  Create Report
                </Button>
              )}
            </Card>
          )}

          {/* History Tab: per-report next-run countdown + recent run history */}
          {activeTab === 'history' && (
            <div className="space-y-4">
              {loadingRuns && (
                <div className="flex items-center gap-2 text-sm text-gray-500">
                  <Loader className="h-4 w-4" /> Loading history…
                </div>
              )}
              {reports.length === 0 && !loadingRuns && (
                <Card className="p-12 text-center text-gray-500">No reports for this client.</Card>
              )}
              {reports.map(report => {
                const nextRunMs = getNextRunMs(report, nowTick || Date.now());
                const runs = runsByReport[report.id] || [];
                return (
                  <Card key={report.id}>
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <CardTitle className="text-base">{report.name}</CardTitle>
                          <CardDescription>{report.description || 'Custom report'}</CardDescription>
                        </div>
                        {report.schedule?.enabled ? (
                          <div className="text-right shrink-0">
                            <div className="text-xs text-gray-500">Next send</div>
                            {nextRunMs ? (
                              <>
                                <div className="text-sm font-semibold text-[#2B8C82]">
                                  {formatCountdown(nextRunMs - (nowTick || Date.now()))}
                                </div>
                                <div className="text-xs text-gray-500">{formatRunTime(new Date(nextRunMs).toISOString())}</div>
                              </>
                            ) : (
                              <div className="text-sm text-gray-400">—</div>
                            )}
                          </div>
                        ) : (
                          <Badge variant="outline" className="shrink-0">Not scheduled</Badge>
                        )}
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="text-xs font-medium text-gray-500 mb-2">Recent runs</div>
                      {runs.length === 0 ? (
                        <p className="text-sm text-gray-400">No runs yet.</p>
                      ) : (
                        <div className="space-y-2">
                          {runs.map(run => {
                            const ok = run.status === 'sent' || run.status === 'downloaded';
                            const partial = run.status === 'partial';
                            return (
                              <div key={run.id} className="flex items-center justify-between text-sm border rounded-md px-3 py-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  {ok ? <Check className="h-4 w-4 text-green-600 shrink-0" />
                                    : partial ? <AlertCircle className="h-4 w-4 text-amber-500 shrink-0" />
                                    : <AlertCircle className="h-4 w-4 text-red-500 shrink-0" />}
                                  <span className="font-medium">
                                    {run.status === 'downloaded' ? 'Downloaded' : run.status === 'sent' ? 'Sent' : partial ? 'Partial' : 'Failed'}
                                  </span>
                                  <Badge variant="secondary" className="text-xs">{run.trigger}</Badge>
                                  <span className="text-gray-500 truncate">
                                    {run.trigger === 'scheduled'
                                      ? `${run.recipientCount} recipient${run.recipientCount === 1 ? '' : 's'}`
                                      : (run.runBy || '')}
                                    {run.rowCount ? ` · ${run.rowCount} rows` : ''}
                                  </span>
                                </div>
                                <span className="text-xs text-gray-500 shrink-0">{formatRunTime(run.createdAt)}</span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Create Modal */}
      <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
        {renderFormContent(false)}
      </Dialog>

      {/* Edit Modal */}
      <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
        {renderFormContent(true)}
      </Dialog>

      {/* Chart Preview Modal */}
      <Dialog open={!!chartPreview} onOpenChange={(open) => { if (!open) setChartPreview(null); }}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5" />
              {chartPreview?.reportName || 'Chart Preview'}
            </DialogTitle>
            <DialogDescription>
              {chartPreview?.totalRows} total records | Grouped by: {chartPreview?.groupFieldName} | Values: {chartPreview?.valueFieldName}
            </DialogDescription>
          </DialogHeader>

          <div className="py-4">
            {chartPreview && chartPreview.chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height={400}>
                {(() => {
                  const data = chartPreview.chartData;
                  const type = chartPreview.chartType;

                  if (type === 'pie' || type === 'donut') {
                    return (
                      <PieChart>
                        <Pie
                          data={data}
                          dataKey="value"
                          nameKey="label"
                          cx="50%"
                          cy="50%"
                          outerRadius={type === 'donut' ? 140 : 160}
                          innerRadius={type === 'donut' ? 80 : 0}
                          paddingAngle={2}
                          label={({ label, percent }) => `${label} (${(percent * 100).toFixed(0)}%)`}
                        >
                          {data.map((_, i) => (
                            <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <RechartsTooltip formatter={(value: any) => [value, chartPreview.valueFieldName]} />
                        <Legend />
                      </PieChart>
                    );
                  }

                  if (type === 'line') {
                    return (
                      <LineChart data={data}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} angle={-30} textAnchor="end" height={80} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <RechartsTooltip />
                        <Legend />
                        <Line type="monotone" dataKey="value" name={chartPreview.valueFieldName} stroke="#6366f1" strokeWidth={2} dot={{ r: 4 }} />
                      </LineChart>
                    );
                  }

                  if (type === 'area') {
                    return (
                      <AreaChart data={data}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} angle={-30} textAnchor="end" height={80} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <RechartsTooltip />
                        <Legend />
                        <Area type="monotone" dataKey="value" name={chartPreview.valueFieldName} stroke="#6366f1" fill="#6366f1" fillOpacity={0.3} />
                      </AreaChart>
                    );
                  }

                  // Default: bar chart
                  return (
                    <BarChart data={data}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} angle={-30} textAnchor="end" height={80} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <RechartsTooltip />
                      <Legend />
                      <Bar dataKey="value" name={chartPreview.valueFieldName} radius={[4, 4, 0, 0]}>
                        {data.map((_, i) => (
                          <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  );
                })()}
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-[300px] text-muted-foreground">
                No chart data available
              </div>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => chartPreview && handleDownloadCSV(chartPreview.reportId)}>
              <Download className="h-4 w-4 mr-2" />
              Download CSV
            </Button>
            <Button variant="outline" onClick={() => setChartPreview(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
        </>
      )}
    </div>
  );
}
