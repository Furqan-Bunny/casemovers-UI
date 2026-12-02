'use client';

import React, { useState, useEffect, useRef } from 'react';
import { DashboardWidgets } from '@/components/dashboard/dashboard-widgets';
import { useRouter } from 'next/navigation';
import { Sidebar } from '@/components/dashboard/sidebar';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress-simple';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import {
  Briefcase,
  X,
  ChevronRight,
  Calendar as CalendarIcon,
  User,
  FileText,
  MessageSquare,
  RefreshCw,
  Eye,
  ExternalLink
} from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, PieChart as RechartsPieChart, Cell } from 'recharts';
import { Pie } from 'recharts';
import { format } from 'date-fns';
import { DateRange } from 'react-day-picker';

import { Loader, BrandLoader } from '@/components/ui/loader';
export default function InternalUserDashboard() {
  const [chartView, setChartView] = useState<'monthly' | 'weekly' | 'dateRange'>('monthly');
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: new Date(new Date().setMonth(new Date().getMonth() - 1)),
    to: new Date()
  });

  // Dynamic active cases state
  const [activeCases, setActiveCases] = useState<number>(0);
  const [totalCases, setTotalCases] = useState<number>(0);
  const [loadingCases, setLoadingCases] = useState<boolean>(true);
  const [fetchError, setFetchError] = useState<boolean>(false);
  const [recentCases, setRecentCases] = useState<any[]>([]);
  const [statusDistribution, setStatusDistribution] = useState<any[]>([]);
  const [monthlyData, setMonthlyData] = useState<any[]>([]);
  const [weeklyData, setWeeklyData] = useState<any[]>([]);
  const [allItems, setAllItems] = useState<any[]>([]); // Store all items for drill-down

  // Drill-down state
  const [drillDownType, setDrillDownType] = useState<'month' | 'week' | 'status' | null>(null);
  const [drillDownValue, setDrillDownValue] = useState<string | null>(null);

  // Patient detail modal state
  const [selectedPatient, setSelectedPatient] = useState<any>(null);
  const [patientModalOpen, setPatientModalOpen] = useState(false);
  const [patientData, setPatientData] = useState<any>(null);
  const [patientLoading, setPatientLoading] = useState(false);
  const [patientUpdates, setPatientUpdates] = useState<any[]>([]);
  const [updatesLoading, setUpdatesLoading] = useState(false);
  const [activePatientTab, setActivePatientTab] = useState('info');
  const [loadedBoards, setLoadedBoards] = useState<Record<string, any>>({});
  const [loadingBoard, setLoadingBoard] = useState<string | null>(null);

  const router = useRouter();

  // Status colors mapping
  const statusColors: Record<string, string> = {
    'Intake': '#f97316',
    'Scheduling': '#eab308',
    'Treatment': '#3b82f6',
    'Discharge': '#10b981',
    'Case Closed': '#6b7280',
    'Settled': '#22c55e',
    'Active': '#3b82f6',
    'Pending': '#f59e0b',
    'Unknown': '#9ca3af'
  };

  // Process items into dashboard state
  const processItems = (items: any[], total: number) => {
    const activeCount = items.filter((item: any) => item.state === 'active').length || total;

    setTotalCases(total);
    setActiveCases(activeCount);
    setAllItems(items);

    // Calculate status distribution
    // Use column_values status if available, otherwise use item.state
    const statusCounts: Record<string, number> = {};
    const hasColumnValues = items.some((item: any) => item.column_values?.length > 0);
    items.forEach((item: any) => {
      let status = 'Unknown';
      if (hasColumnValues) {
        const statusCol = item.column_values?.find((cv: any) =>
          cv.type === 'status' || cv.id?.toLowerCase().includes('status')
        );
        status = statusCol?.text || 'Unknown';
      } else {
        status = item.state === 'active' ? 'Active' : item.state === 'archived' ? 'Archived' : (item.state || 'Unknown');
      }
      statusCounts[status] = (statusCounts[status] || 0) + 1;
    });

    const distribution = Object.entries(statusCounts).map(([name, value]) => ({
      name,
      value,
      fill: statusColors[name] || '#9ca3af'
    }));
    setStatusDistribution(distribution);

    // Calculate monthly data (last 6 months)
    const now = new Date();
    const mNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthlyStats: Record<string, number> = {};

    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${mNames[d.getMonth()]}`;
      monthlyStats[key] = 0;
    }

    items.forEach((item: any) => {
      const createdAt = new Date(item.created_at);
      const monthKey = mNames[createdAt.getMonth()];
      if (monthlyStats.hasOwnProperty(monthKey)) {
        monthlyStats[monthKey]++;
      }
    });

    const monthlyChartData = Object.entries(monthlyStats).map(([month, cases]) => ({
      month,
      cases
    }));
    setMonthlyData(monthlyChartData);

    // Calculate weekly data (last 8 weeks)
    const weeklyStats: Record<string, number> = {};
    for (let i = 7; i >= 0; i--) {
      weeklyStats[`W${8 - i}`] = 0;
    }

    items.forEach((item: any) => {
      const createdAt = new Date(item.created_at);
      const weeksDiff = Math.floor((now.getTime() - createdAt.getTime()) / (7 * 24 * 60 * 60 * 1000));
      if (weeksDiff >= 0 && weeksDiff < 8) {
        const weekKey = `W${8 - weeksDiff}`;
        if (weeklyStats.hasOwnProperty(weekKey)) {
          weeklyStats[weekKey]++;
        }
      }
    });

    const weeklyChartData = Object.entries(weeklyStats).map(([week, cases]) => ({
      week,
      cases
    }));
    setWeeklyData(weeklyChartData);

    // Get 3 most recent cases (sorted by updated_at)
    const sortedItems = [...items].sort((a: any, b: any) => {
      const dateA = new Date(a.updated_at || a.created_at || 0).getTime();
      const dateB = new Date(b.updated_at || b.created_at || 0).getTime();
      return dateB - dateA;
    });

    const recent = sortedItems.slice(0, 3).map((item: any) => {
      let status = 'Unknown';
      if (hasColumnValues) {
        const statusCol = item.column_values?.find((cv: any) =>
          cv.type === 'status' || cv.id?.toLowerCase().includes('status')
        );
        status = statusCol?.text || 'Unknown';
      } else {
        status = item.state === 'active' ? 'Active' : (item.state || 'Unknown');
      }

      const updatedAt = new Date(item.updated_at || item.created_at);
      const diffDays = Math.floor((now.getTime() - updatedAt.getTime()) / (1000 * 60 * 60 * 24));
      let lastUpdate = 'Today';
      if (diffDays === 1) lastUpdate = 'Yesterday';
      else if (diffDays > 1) lastUpdate = `${diffDays} days ago`;

      return {
        id: item.id,
        patientName: item.name || 'Unknown',
        status: status,
        lastUpdate: lastUpdate,
        clientName: item._clientName || ''
      };
    });

    setRecentCases(recent);
  };

  const CACHE_KEY = 'internal_dashboard_cases';
  const boardSlugRef = useRef('case-management');
  const [widgetsConfig, setWidgetsConfig] = useState<any>(null);
  // Avoid flashing default sections before we know if custom widgets are configured.
  const [widgetsConfigLoaded, setWidgetsConfigLoaded] = useState<boolean>(false);

  // Resolve which board slug to use for the dashboard overview
  const resolveBoardSlug = async (signal?: AbortSignal) => {
    try {
      const configRes = await fetch('/api/stakeholder/dashboard-config', {
        credentials: 'include',
        signal
      });
      if (configRes.ok) {
        const configData = await configRes.json();
        const allBoards = configData.dashboards
          ?.flatMap((d: any) => d.boards || []);
        const primaryBoard = allBoards?.find((b: any) => b.isPrimaryBoard && b.enabled !== false);
        const targetBoard = primaryBoard || allBoards?.find((b: any) => b.enabled !== false);
        if (targetBoard?.boardSlug) {
          boardSlugRef.current = targetBoard.boardSlug;
        }
        // Extract widgets config
        const dashboard = configData.dashboards?.[0];
        if (dashboard?.widgetsConfig) {
          setWidgetsConfig(dashboard.widgetsConfig);
        }
        setWidgetsConfigLoaded(true);
      }
    } catch (e: any) {
      if (e?.name === 'AbortError') throw e;
    }
    return boardSlugRef.current;
  };

  // Fetch cases from API — no hard timeout, auto-retries on failure
  const fetchCases = async (isBackground = false, signal?: AbortSignal) => {
    if (!isBackground) {
      setFetchError(false);
      setLoadingCases(true);
    }

    const maxRetries = 2;
    let lastError: any = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

        const boardSlug = boardSlugRef.current;
        const response = await fetch(`/api/stakeholder/boards/${boardSlug}?overview=true`, {
          credentials: 'include',
          signal
        });

        if (response.ok) {
          const data = await response.json();
          const items = data.board?.items || [];
          const total = data.board?.totalItems || 0;

          try {
            sessionStorage.setItem(CACHE_KEY, JSON.stringify({
              items, total, timestamp: Date.now()
            }));
          } catch {}

          processItems(items, total);
          if (!isBackground) setLoadingCases(false);
          return; // Success — exit
        }
        lastError = new Error(`API returned ${response.status}`);
      } catch (error: any) {
        if (error?.name === 'AbortError') {
          // Component unmounted — stop silently
          return;
        }
        lastError = error;
      }

      // Wait before retrying (backend may have cached the result by now)
      if (attempt < maxRetries) {
        console.log(`Dashboard fetch attempt ${attempt + 1} failed, retrying in 5s...`);
        await new Promise(r => setTimeout(r, 5000));
      }
    }

    // All retries exhausted
    console.error('Dashboard fetch failed after retries:', lastError);
    if (!isBackground) {
      setFetchError(true);
      setLoadingCases(false);
    }
  };

  // Stale-while-revalidate: show cached data instantly, fetch fresh in background
  useEffect(() => {
    const controller = new AbortController();
    let hasCachedData = false;
    try {
      const cached = sessionStorage.getItem(CACHE_KEY);
      if (cached) {
        const { items, total, timestamp } = JSON.parse(cached);
        if (Date.now() - timestamp < 10 * 60 * 1000) {
          processItems(items, total);
          setLoadingCases(false);
          hasCachedData = true;
        }
      }
    } catch {}

    // Resolve board slug first, then fetch data
    resolveBoardSlug(controller.signal).then(() => {
      fetchCases(hasCachedData, controller.signal);
    }).catch(() => {}); // Ignore abort errors from cleanup

    return () => controller.abort();
  }, []);

  const chartData = chartView === 'monthly' ? monthlyData : weeklyData;

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'High': return 'bg-red-500';
      case 'Medium': return 'bg-yellow-500';
      case 'Low': return 'bg-green-500';
      default: return 'bg-gray-500';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Intake': return 'bg-orange-100 text-orange-800';
      case 'Scheduling': return 'bg-yellow-100 text-yellow-800';
      case 'Treatment': return 'bg-blue-100 text-blue-800';
      case 'Discharge': return 'bg-green-100 text-green-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  // Month names for filtering
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  // Get drill-down cases based on selection
  const getDrillDownCases = () => {
    if (!drillDownType || !drillDownValue) return [];

    const now = new Date();

    return allItems.filter((item: any) => {
      if (drillDownType === 'status') {
        const statusCol = item.column_values?.find((cv: any) =>
          cv.type === 'status' || cv.id?.toLowerCase().includes('status')
        );
        const status = statusCol?.text || 'Unknown';
        return status === drillDownValue;
      } else if (drillDownType === 'month') {
        const createdAt = new Date(item.created_at);
        const monthKey = monthNames[createdAt.getMonth()];
        return monthKey === drillDownValue;
      } else if (drillDownType === 'week') {
        const createdAt = new Date(item.created_at);
        const weeksDiff = Math.floor((now.getTime() - createdAt.getTime()) / (7 * 24 * 60 * 60 * 1000));
        const weekKey = `W${8 - weeksDiff}`;
        return weekKey === drillDownValue && weeksDiff >= 0 && weeksDiff < 8;
      }
      return false;
    }).map((item: any) => {
      const statusCol = item.column_values?.find((cv: any) =>
        cv.type === 'status' || cv.id?.toLowerCase().includes('status')
      );
      const status = statusCol?.text || 'Unknown';
      const updatedAt = new Date(item.updated_at || item.created_at);
      const diffDays = Math.floor((now.getTime() - updatedAt.getTime()) / (1000 * 60 * 60 * 24));
      let lastUpdate = 'Today';
      if (diffDays === 1) lastUpdate = 'Yesterday';
      else if (diffDays > 1) lastUpdate = `${diffDays} days ago`;

      return {
        id: item.id,
        patientName: item.name || 'Unknown',
        status: status,
        lastUpdate: lastUpdate,
        clientName: item._clientName || '',
        createdAt: format(new Date(item.created_at), 'MMM d, yyyy')
      };
    });
  };

  const drillDownCases = getDrillDownCases();

  // Handle chart click for line chart
  const handleLineChartClick = (data: any) => {
    if (data && data.activePayload && data.activePayload.length > 0) {
      const clickedData = data.activePayload[0].payload;
      const key = chartView === 'monthly' ? clickedData.month : clickedData.week;
      if (clickedData.cases > 0) {
        setDrillDownType(chartView === 'monthly' ? 'month' : 'week');
        setDrillDownValue(key);
      }
    }
  };

  // Handle pie chart click
  const handlePieClick = (data: any) => {
    if (data && data.name) {
      setDrillDownType('status');
      setDrillDownValue(data.name);
    }
  };

  // Close drill-down
  const closeDrillDown = () => {
    setDrillDownType(null);
    setDrillDownValue(null);
  };

  // Get drill-down title
  const getDrillDownTitle = () => {
    if (drillDownType === 'status') {
      return `Cases with status: ${drillDownValue}`;
    } else if (drillDownType === 'month') {
      return `Cases created in ${drillDownValue}`;
    } else if (drillDownType === 'week') {
      return `Cases created in ${drillDownValue}`;
    }
    return 'Cases';
  };

  // Open patient modal
  const openPatientModal = async (caseItem: any) => {
    // Find the original item to get clientId
    const originalItem = allItems.find(item => item.id === caseItem.id);
    const clientId = originalItem?._clientId;

    setSelectedPatient({ ...caseItem, clientId });
    setPatientModalOpen(true);
    setPatientLoading(true);
    setPatientData(null);
    setPatientUpdates([]);
    setLoadedBoards({}); // Reset loaded boards
    setActivePatientTab('info');

    try {
      // Fetch patient details
      const url = clientId
        ? `/api/stakeholder/patients/${caseItem.id}?clientId=${clientId}&lazy=true`
        : `/api/stakeholder/patients/${caseItem.id}?lazy=true`;

      const response = await fetch(url, { credentials: 'include' });

      if (response.ok) {
        const data = await response.json();
        setPatientData(data);
      }
    } catch (error) {
      console.error('Error fetching patient details:', error);
    } finally {
      setPatientLoading(false);
    }
  };

  // Fetch patient updates
  const fetchPatientUpdates = async () => {
    if (!selectedPatient) return;

    setUpdatesLoading(true);
    try {
      const url = selectedPatient.clientId
        ? `/api/stakeholder/patients/${selectedPatient.id}/updates?clientId=${selectedPatient.clientId}`
        : `/api/stakeholder/patients/${selectedPatient.id}/updates`;

      const response = await fetch(url, { credentials: 'include' });

      if (response.ok) {
        const data = await response.json();
        setPatientUpdates(data.updates || []);
      }
    } catch (error) {
      console.error('Error fetching updates:', error);
    } finally {
      setUpdatesLoading(false);
    }
  };

  // Fetch individual board data
  const fetchBoardData = async (boardSlug: string) => {
    if (!selectedPatient || loadedBoards[boardSlug]) return;

    setLoadingBoard(boardSlug);
    try {
      const url = selectedPatient.clientId
        ? `/api/stakeholder/patients/${selectedPatient.id}?clientId=${selectedPatient.clientId}&board=${boardSlug}`
        : `/api/stakeholder/patients/${selectedPatient.id}?board=${boardSlug}`;

      const response = await fetch(url, { credentials: 'include' });

      if (response.ok) {
        const data = await response.json();
        if (data.board) {
          setLoadedBoards(prev => ({ ...prev, [boardSlug]: data.board }));
        }
      }
    } catch (error) {
      console.error(`Error fetching board ${boardSlug}:`, error);
    } finally {
      setLoadingBoard(null);
    }
  };

  // Load board data when tab changes
  useEffect(() => {
    if (activePatientTab && activePatientTab !== 'info' && activePatientTab !== 'updates' && selectedPatient) {
      if (!loadedBoards[activePatientTab]) {
        fetchBoardData(activePatientTab);
      }
    }
  }, [activePatientTab, selectedPatient]);

  // Load updates when tab changes
  useEffect(() => {
    if (activePatientTab === 'updates' && patientUpdates.length === 0 && selectedPatient) {
      fetchPatientUpdates();
    }
  }, [activePatientTab, selectedPatient]);

  // Format date for updates
  const formatUpdateDate = (dateString: string) => {
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return dateString;
    }
  };

  // Navigate to full patient page
  const goToPatientPage = () => {
    if (selectedPatient) {
      const url = selectedPatient.clientId
        ? `/dashboard/internal/patients/${selectedPatient.id}?clientId=${selectedPatient.clientId}`
        : `/dashboard/internal/patients/${selectedPatient.id}`;
      router.push(url);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex">
      <Sidebar userRole="internal_user" />

      <div className="flex-1 flex flex-col">
        <Header />

          <main className="flex-1 p-6">
          {/* Welcome Section */}
          <div className="mb-8">
            <h1 className="text-2xl font-bold text-gray-900 mb-2">Welcome back!</h1>
            <p className="text-gray-600">Here's what's happening with your cases today.</p>
          </div>

          {/* Slot 1: After Welcome Header */}
          <DashboardWidgets config={widgetsConfig} slot={1} />

          {/* Key Metrics Cards — hidden when custom widgets are enabled */}
          {widgetsConfigLoaded && !(widgetsConfig?.enabled && widgetsConfig?.widgets?.length > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-1 gap-6 mb-8">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Active Cases</CardTitle>
                {loadingCases ? (
                  <Loader className="h-4 w-4 text-muted-foreground" />
                ) : (
                  <Briefcase className="h-4 w-4 text-muted-foreground" />
                )}
              </CardHeader>
              <CardContent>
                {loadingCases ? (
                  <div className="flex items-center gap-2">
                    <Loader className="h-5 w-5 text-muted-foreground" />
                    <span className="text-sm text-muted-foreground">Loading...</span>
                  </div>
                ) : fetchError ? (
                  <div className="flex items-center gap-3">
                    <span className="text-sm text-red-600">Failed to load</span>
                    <Button variant="outline" size="sm" onClick={() => fetchCases()}>
                      <RefreshCw className="h-3 w-3 mr-1" /> Try Again
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="text-2xl font-bold">{activeCases}</div>
                    <p className="text-xs text-muted-foreground">
                      Out of {totalCases} total cases
                    </p>
                  </>
                )}
              </CardContent>
            </Card>
          </div>
          )}

          {/* Slot 2: After Metrics */}
          <DashboardWidgets config={widgetsConfig} slot={2} />

          {/* Monthly Case Progress chart — hidden when custom widgets are enabled. */}
          {widgetsConfigLoaded && !(widgetsConfig?.enabled && widgetsConfig?.widgets?.length > 0) && (
          <div className="grid grid-cols-1 gap-6 mb-8">
            {/* Monthly Progress Chart */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>
                      {chartView === 'monthly' ? 'Monthly' : 'Weekly'} Case Progress
                    </CardTitle>
                    <CardDescription>
                      Cases created over time
                    </CardDescription>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant={chartView === 'monthly' ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => setChartView('monthly')}
                    >
                      Monthly
                    </Button>
                    <Button
                      variant={chartView === 'weekly' ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => setChartView('weekly')}
                    >
                      Weekly
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {loadingCases ? (
                  <div className="flex items-center justify-center h-[300px]">
                    <Loader className="h-6 w-6 text-muted-foreground" />
                  </div>
                ) : fetchError ? (
                  <div className="flex flex-col items-center justify-center h-[300px] gap-3">
                    <span className="text-sm text-red-600">Failed to load chart data</span>
                    <Button variant="outline" size="sm" onClick={() => fetchCases()}>
                      <RefreshCw className="h-3 w-3 mr-1" /> Try Again
                    </Button>
                  </div>
                ) : (
                  <>
                    <ResponsiveContainer width="100%" height={300}>
                      <LineChart data={chartData} onClick={handleLineChartClick} style={{ cursor: 'pointer' }}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey={chartView === 'monthly' ? 'month' : 'week'} />
                        <YAxis />
                        <RechartsTooltip
                          formatter={(value: any) => [`${value} cases`, 'Click to view']}
                        />
                        <Line
                          type="monotone"
                          dataKey="cases"
                          stroke="#3b82f6"
                          strokeWidth={2}
                          name="Cases"
                          dot={{ r: 6, cursor: 'pointer' }}
                          activeDot={{ r: 8, fill: '#1d4ed8' }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                    <p className="text-xs text-center text-muted-foreground mt-2">
                      Click on a data point to view cases
                    </p>
                  </>
                )}
              </CardContent>
            </Card>
          </div>
          )}

          {/* Slot 3: After Charts */}
          <DashboardWidgets config={widgetsConfig} slot={3} />

          {/* Drill-Down Section */}
          {drillDownType && drillDownValue && (
            <Card className="mb-8 border-2 border-blue-200 shadow-lg animate-in slide-in-from-top-2 duration-300">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    {drillDownType === 'status' ? (
                      <div
                        className="w-4 h-4 rounded-full"
                        style={{ backgroundColor: statusColors[drillDownValue] || '#9ca3af' }}
                      />
                    ) : (
                      <CalendarIcon className="h-5 w-5 text-blue-600" />
                    )}
                    <div>
                      <CardTitle className="text-lg">{getDrillDownTitle()}</CardTitle>
                      <CardDescription>
                        {drillDownCases.length} case{drillDownCases.length !== 1 ? 's' : ''} found
                      </CardDescription>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={closeDrillDown}
                    className="hover:bg-red-50 hover:text-red-600"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {drillDownCases.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    No cases found for this selection
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[400px] overflow-y-auto pr-2">
                    {drillDownCases.map((case_: any) => (
                      <div
                        key={case_.id}
                        className="flex items-center justify-between p-4 border rounded-lg hover:bg-blue-50 transition-colors cursor-pointer group"
                        onClick={() => openPatientModal(case_)}
                      >
                        <div className="flex items-center space-x-4">
                          <div className="p-2 bg-blue-100 rounded-full group-hover:bg-blue-200 transition-colors">
                            <User className="h-4 w-4 text-blue-600" />
                          </div>
                          <div>
                            <h4 className="font-medium text-blue-600 group-hover:text-blue-800 group-hover:underline">
                              {case_.patientName}
                            </h4>
                            <div className="flex items-center gap-2 text-xs text-gray-500">
                              {case_.clientName && (
                                <>
                                  <span>{case_.clientName}</span>
                                  <span>•</span>
                                </>
                              )}
                              <span>Created {case_.createdAt}</span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center space-x-3">
                          <Badge className={getStatusColor(case_.status)}>
                            {case_.status}
                          </Badge>
                          <div className="text-right">
                            <p className="text-xs text-gray-500">{case_.lastUpdate}</p>
                          </div>
                          <ChevronRight className="h-4 w-4 text-gray-400 group-hover:text-blue-600 transition-colors" />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Slot 4: After Drill-Down */}
          <DashboardWidgets config={widgetsConfig} slot={4} />

          {/* Slot 5: Bottom of Page */}
          <DashboardWidgets config={widgetsConfig} slot={5} />
        </main>
      </div>

      {/* Patient Detail Modal */}
      <Dialog open={patientModalOpen} onOpenChange={setPatientModalOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
          <DialogHeader className="flex-shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center">
                  <User className="h-5 w-5 text-blue-600" />
                </div>
                <div>
                  <DialogTitle className="text-xl">
                    {selectedPatient?.patientName || 'Patient Details'}
                  </DialogTitle>
                  {selectedPatient?.clientName && (
                    <p className="text-sm text-gray-500">{selectedPatient.clientName}</p>
                  )}
                </div>
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto mt-4">
            {patientLoading ? (
              <div className="flex flex-col items-center justify-center py-12">
                <BrandLoader label="Loading Patient Details" />
                <p className="mt-1 text-xs text-gray-500">Please wait...</p>
              </div>
            ) : patientData ? (
              <Tabs value={activePatientTab} onValueChange={setActivePatientTab}>
                <TabsList className="mb-4">
                  <TabsTrigger value="info">
                    <User className="h-4 w-4 mr-2" />
                    Patient Info
                  </TabsTrigger>
                  {patientData.relatedBoards?.map((board: any) => (
                    <TabsTrigger key={board.boardSlug} value={board.boardSlug}>
                      <FileText className="h-4 w-4 mr-2" />
                      {board.boardName}
                    </TabsTrigger>
                  ))}
                  <TabsTrigger value="updates">
                    <MessageSquare className="h-4 w-4 mr-2" />
                    Updates
                  </TabsTrigger>
                </TabsList>

                {/* Patient Info Tab */}
                <TabsContent value="info" className="mt-0">
                  <Card>
                    <CardContent className="pt-6">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {patientData.patient?.dateOfBirth && (
                          <div>
                            <p className="text-sm text-gray-500">Date of Birth</p>
                            <p className="font-medium">{patientData.patient.dateOfBirth}</p>
                          </div>
                        )}
                        {patientData.patient?.dateOfInjury && (
                          <div>
                            <p className="text-sm text-gray-500">Date of Injury</p>
                            <p className="font-medium">{patientData.patient.dateOfInjury}</p>
                          </div>
                        )}
                        {patientData.patient?.status && (
                          <div>
                            <p className="text-sm text-gray-500">Status</p>
                            <Badge className={getStatusColor(patientData.patient.status)}>
                              {patientData.patient.status}
                            </Badge>
                          </div>
                        )}
                        {patientData.patient?.attorneyName && (
                          <div>
                            <p className="text-sm text-gray-500">Attorney</p>
                            <p className="font-medium">{patientData.patient.attorneyName}</p>
                          </div>
                        )}
                        {patientData.patient?.phoneNumber && (
                          <div>
                            <p className="text-sm text-gray-500">Phone</p>
                            <p className="font-medium">{patientData.patient.phoneNumber}</p>
                          </div>
                        )}
                        {patientData.patient?.email && (
                          <div>
                            <p className="text-sm text-gray-500">Email</p>
                            <p className="font-medium">{patientData.patient.email}</p>
                          </div>
                        )}
                        {patientData.patient?.caseId && (
                          <div>
                            <p className="text-sm text-gray-500">Case ID</p>
                            <p className="font-medium">{patientData.patient.caseId}</p>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </TabsContent>

                {/* Related Boards Tabs */}
                {patientData.relatedBoards?.map((boardMeta: any) => {
                  const board = loadedBoards[boardMeta.boardSlug];
                  const isLoading = loadingBoard === boardMeta.boardSlug;

                  return (
                    <TabsContent key={boardMeta.boardSlug} value={boardMeta.boardSlug} className="mt-0">
                      <Card>
                        <CardHeader className="pb-3">
                          <CardTitle className="text-lg">{boardMeta.boardName}</CardTitle>
                        </CardHeader>
                        <CardContent>
                          {isLoading || !board ? (
                            <div className="flex items-center justify-center py-8">
                              <Loader className="h-6 w-6 text-blue-600" />
                              <span className="ml-2 text-gray-600">Loading {boardMeta.boardName}...</span>
                            </div>
                          ) : board.items?.length === 0 ? (
                            <div className="text-center py-8 text-gray-500">
                              No records found
                            </div>
                          ) : (
                            <div className="overflow-x-auto">
                              <table className="w-full text-sm">
                                <thead className="bg-gray-50">
                                  <tr>
                                    <th className="px-3 py-2 text-left font-medium text-gray-500">Name</th>
                                    {board.columns?.slice(0, 4).map((col: any) => (
                                      <th key={col.id} className="px-3 py-2 text-left font-medium text-gray-500">
                                        {col.title}
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody className="divide-y">
                                  {board.items?.map((item: any) => (
                                    <tr key={item.id} className="hover:bg-gray-50">
                                      <td className="px-3 py-2 font-medium">{item.name}</td>
                                      {board.columns?.slice(0, 4).map((col: any) => {
                                        const cv = item.column_values?.find((c: any) => c.id === col.id);
                                        return (
                                          <td key={col.id} className="px-3 py-2 text-gray-600">
                                            {cv?.text || cv?.display_value || '-'}
                                          </td>
                                        );
                                      })}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    </TabsContent>
                  );
                })}

                {/* Updates Tab */}
                <TabsContent value="updates" className="mt-0">
                  <Card>
                    <CardContent className="pt-6">
                      {updatesLoading ? (
                        <div className="flex items-center justify-center py-8">
                          <Loader className="h-6 w-6 text-blue-600" />
                          <span className="ml-2 text-gray-600">Loading updates...</span>
                        </div>
                      ) : patientUpdates.length === 0 ? (
                        <div className="text-center py-8 text-gray-500">
                          <MessageSquare className="h-10 w-10 mx-auto mb-3 text-gray-300" />
                          <p>No public updates found</p>
                        </div>
                      ) : (
                        <div className="space-y-4 max-h-[400px] overflow-y-auto">
                          {patientUpdates.map((update: any) => (
                            <div key={update.id} className="border rounded-lg p-4">
                              <div className="flex items-start gap-3">
                                <div className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                                  <User className="h-4 w-4 text-blue-600" />
                                </div>
                                <div className="flex-1">
                                  <div className="flex items-center justify-between mb-1">
                                    <p className="font-medium text-sm">
                                      {update.creator?.name || 'Unknown'}
                                    </p>
                                    <p className="text-xs text-gray-500">
                                      {formatUpdateDate(update.created_at)}
                                    </p>
                                  </div>
                                  <p className="text-sm text-gray-700 whitespace-pre-wrap">
                                    {update.text_body}
                                  </p>
                                  {update.replies?.length > 0 && (
                                    <div className="mt-3 pl-4 border-l-2 border-gray-200 space-y-2">
                                      {update.replies.map((reply: any) => (
                                        <div key={reply.id} className="bg-gray-50 rounded p-2">
                                          <div className="flex items-center justify-between mb-1">
                                            <p className="font-medium text-xs">
                                              {reply.creator?.name || 'Unknown'}
                                            </p>
                                            <p className="text-xs text-gray-500">
                                              {formatUpdateDate(reply.created_at)}
                                            </p>
                                          </div>
                                          <p className="text-xs text-gray-600">
                                            {reply.text_body}
                                          </p>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </TabsContent>
              </Tabs>
            ) : (
              <div className="text-center py-8 text-gray-500">
                Failed to load patient details
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
