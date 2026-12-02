'use client';

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { csrfHeaders } from '@/lib/csrf';
import { MentionTextarea } from '@/components/ui/mention-textarea';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Calendar,
  CalendarDays,
  FileText,
  Clock,
  DollarSign,
  Activity,
  AlertCircle,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Building2,
  Phone,
  Mail,
  MapPin,
  MessageSquare,
  X,
  Stethoscope,
  HeartPulse,
  Scan,
  Pill,
  Syringe,
  ClipboardList,
  LayoutList,
  SlidersHorizontal,
  ExternalLink,
  Send
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
} from 'recharts';
import {
  CaseEvent,
  EventType,
  EVENT_TYPE_CONFIG,
} from './types';

import { Loader, BrandLoader } from '@/components/ui/loader';
interface CaseEventsTimelineProps {
  patientId: string;
  clientId?: string | null;
  events?: CaseEvent[];
  onConfigDisabled?: () => void; // Called when timeline is disabled via config
  crossClientMatches?: any[]; // Cross-client patient matches for merged data
  primaryClientName?: string; // Primary client name for badge display
  isActive?: boolean; // Whether this tab is currently active (for silent refresh)
}

// Category configuration with colors and icons
const CATEGORY_CONFIG: Record<string, { label: string; color: string; bgColor: string; icon: any }> = {
  imaging: { label: 'IMAGING', color: '#dc2626', bgColor: '#fef2f2', icon: Scan },
  specialist: { label: 'SPECIALIST', color: '#2563eb', bgColor: '#eff6ff', icon: Stethoscope },
  physical_therapy: { label: 'PHYSICAL THERAPY', color: '#16a34a', bgColor: '#f0fdf4', icon: HeartPulse },
  appointment: { label: 'APPOINTMENT', color: '#7c3aed', bgColor: '#f5f3ff', icon: Calendar },
  surgery: { label: 'SURGERY', color: '#dc2626', bgColor: '#fef2f2', icon: Syringe },
  medication: { label: 'MEDICATION', color: '#ea580c', bgColor: '#fff7ed', icon: Pill },
  document: { label: 'DOCUMENT', color: '#0891b2', bgColor: '#ecfeff', icon: FileText },
  billing: { label: 'BILLING', color: '#ca8a04', bgColor: '#fefce8', icon: DollarSign },
  note: { label: 'NOTE', color: '#64748b', bgColor: '#f8fafc', icon: MessageSquare },
  status_change: { label: 'STATUS CHANGE', color: '#be185d', bgColor: '#fdf2f8', icon: Activity },
  milestone: { label: 'MILESTONE', color: '#059669', bgColor: '#ecfdf5', icon: ClipboardList },
};

export function CaseEventsTimeline({ patientId, clientId, events: propEvents, onConfigDisabled, crossClientMatches, primaryClientName, isActive }: CaseEventsTimelineProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const scrollbarTrackRef = useRef<HTMLDivElement>(null);

  // Data state
  const [events, setEvents] = useState<CaseEvent[]>(propEvents || []);
  const [loading, setLoading] = useState(!propEvents);
  const [error, setError] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<CaseEvent | null>(null);
  const [configDisabled, setConfigDisabled] = useState(false);

  // View mode state
  const [viewMode, setViewMode] = useState<'timeline' | 'calendar'>('timeline');
  const [calendarMonth, setCalendarMonth] = useState<Date>(new Date());

  // Filter state
  const [showFilters, setShowFilters] = useState(false);
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');
  const [filterCategories, setFilterCategories] = useState<string[]>([]);
  const [filterStatuses, setFilterStatuses] = useState<string[]>([]);

  // Admin-configured "saved" board filter (e.g. "Patient Seen is checked").
  // Applied by default, but the viewer can toggle it off to see everything.
  const [applySavedFilter, setApplySavedFilter] = useState(true);
  const [savedFilterMeta, setSavedFilterMeta] = useState<{ available: boolean; summaries: { boardName: string; text: string }[] }>({ available: false, summaries: [] });

  // Updates state for detail panel
  const [itemUpdates, setItemUpdates] = useState<any[]>([]);
  const [updatesLoading, setUpdatesLoading] = useState(false);
  const [newUpdateText, setNewUpdateText] = useState('');
  const [postingUpdate, setPostingUpdate] = useState(false);
  const [expandedReplies, setExpandedReplies] = useState<Set<string>>(new Set());

  // Scroll position state
  const [scrollProgress, setScrollProgress] = useState(0);
  const [scrollThumbWidth, setScrollThumbWidth] = useState(30);
  const [isDragging, setIsDragging] = useState(false);

  // Color palette for source/client name badges — every distinct source gets its OWN colour.
  const clientBadgeColors: { bg: string; text: string; border: string }[] = [
    { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200' },
    { bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200' },
    { bg: 'bg-teal-50', text: 'text-teal-700', border: 'border-teal-200' },
    { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' },
    { bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200' },
    { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
    { bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200' },
    { bg: 'bg-cyan-50', text: 'text-cyan-700', border: 'border-cyan-200' },
    { bg: 'bg-orange-50', text: 'text-orange-700', border: 'border-orange-200' },
    { bg: 'bg-fuchsia-50', text: 'text-fuchsia-700', border: 'border-fuchsia-200' },
    { bg: 'bg-lime-50', text: 'text-lime-700', border: 'border-lime-200' },
    { bg: 'bg-sky-50', text: 'text-sky-700', border: 'border-sky-200' },
  ];

  // One stable, unique colour per distinct source. Known clients (primary + cross-client) come
  // first so their colours stay stable; any other source seen in the events (e.g. a tab-group
  // board like "Appointments-Nashville MRI") is appended in first-seen order. Because each
  // distinct name takes the next palette slot, no two sources share a colour until the palette
  // wraps (12 colours) — this removes the Nashville-MRI/Sport-Ortho collision.
  const orderedSourceNames = useMemo(() => {
    const names: string[] = [];
    const push = (n?: string) => {
      const v = (n || '').trim();
      if (v && !names.includes(v)) names.push(v);
    };
    push(primaryClientName);
    (crossClientMatches || []).forEach((m: any) => push(m.clientName));
    for (const e of events) {
      push((e as any).metadata?.sourceLabel || (e as any)._clientName || (e as any).metadata?.boardName);
    }
    return names;
  }, [events, primaryClientName, crossClientMatches]);

  const getClientBadgeColor = (name: string) => {
    const idx = orderedSourceNames.indexOf((name || '').trim());
    const colorIdx = idx >= 0 ? idx % clientBadgeColors.length : 0;
    return clientBadgeColors[colorIdx];
  };

  // Track if initial load is done (for silent refresh logic)
  const hasLoadedRef = useRef(false);

  // Fetch events from API
  const fetchEvents = async (silent = false) => {
    if (propEvents) return;

    try {
      if (!silent) setLoading(true);
      setError(null);

      const params = new URLSearchParams();
      if (clientId) params.set('clientId', clientId);
      if (silent) params.set('forceRefresh', 'true'); // bypass server cache on silent refresh
      const url = `/api/stakeholder/patients/${patientId}/events${params.toString() ? `?${params.toString()}` : ''}`;

      const response = await fetch(url, {
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to fetch events');
      }

      const data = await response.json();

      // Check if timeline is disabled via config
      if (data.configEnabled === false) {
        setConfigDisabled(true);
        if (onConfigDisabled) {
          onConfigDisabled();
        }
        return;
      }

      // Capture admin-configured board filter summary (for the saved-filter toggle)
      if (data.boardFilters) {
        setSavedFilterMeta({
          available: !!data.boardFilters.available,
          summaries: data.boardFilters.summaries || [],
        });
      }

      let allEvents: CaseEvent[] = (data.events || []).map((e: any) => ({
        ...e,
        _clientName: primaryClientName || undefined,
      }));

      // Fetch cross-client events and merge
      if (crossClientMatches && crossClientMatches.length > 0) {
        const crossFetches = crossClientMatches.map(async (match: any) => {
          try {
            const crossParams = new URLSearchParams({ clientId: match.clientId });
            if (silent) crossParams.set('forceRefresh', 'true');
            const crossUrl = `/api/stakeholder/patients/${match.patientItemId}/events?${crossParams.toString()}`;
            const res = await fetch(crossUrl, { credentials: 'include' });
            if (!res.ok) return null;
            const crossData = await res.json();
            if (crossData.configEnabled === false) return null;
            return { events: crossData.events || [], clientName: match.clientName };
          } catch { return null; }
        });

        const crossResults = await Promise.allSettled(crossFetches);
        for (const cr of crossResults) {
          if (cr.status === 'fulfilled' && cr.value?.events) {
            allEvents = [
              ...allEvents,
              ...cr.value.events.map((e: any) => ({
                ...e,
                id: `cross_${e.id}_${cr.value.clientName}`,
                _clientName: cr.value.clientName,
                _isCrossClient: true
              }))
            ];
          }
        }
      }

      setEvents(allEvents);
      hasLoadedRef.current = true;
    } catch (err: any) {
      console.error('Error fetching events:', err);
      if (!silent) setError(err.message || 'Failed to load timeline events');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    // Don't fetch if clientId is null (waiting for resolution from parent)
    if (clientId === null) return;
    // Don't fetch if tab isn't active yet (forceMount optimization)
    if (isActive === false) return;
    // Don't re-fetch if already loaded (let silent refresh handle subsequent activations)
    if (hasLoadedRef.current) return;
    fetchEvents();
  }, [patientId, clientId, isActive]);

  // Silent refresh when tab becomes active again (after initial load)
  useEffect(() => {
    if (isActive && hasLoadedRef.current) {
      fetchEvents(true);
    }
  }, [isActive]);

  // Sort events by date
  const sortedEvents = useMemo(() => {
    return [...events].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [events]);

  // Get all unique categories from events
  const availableCategories = useMemo(() => {
    const catMap = new Map<string, string>();
    sortedEvents.forEach(event => {
      const categoryKey = event.metadata?.categoryKey || event.category || event.type;
      const categoryLabel = event.metadata?.categoryLabel ||
        (CATEGORY_CONFIG[categoryKey]?.label) ||
        categoryKey.replace(/_/g, ' ').toUpperCase();
      if (categoryKey && !catMap.has(categoryKey)) {
        catMap.set(categoryKey, categoryLabel);
      }
    });
    return Array.from(catMap.entries()).map(([key, label]) => ({ key, label }));
  }, [sortedEvents]);

  // Get all unique statuses from events
  const availableStatuses = useMemo(() => {
    const statusSet = new Map<string, string>();
    sortedEvents.forEach(event => {
      const statusText = event.metadata?.statusText || event.status;
      if (statusText) {
        const statusKey = statusText.toLowerCase();
        if (!statusSet.has(statusKey)) {
          statusSet.set(statusKey, statusText);
        }
      }
    });
    return Array.from(statusSet.entries()).map(([key, label]) => ({ key, label }));
  }, [sortedEvents]);

  // Filter events
  const filteredEvents = useMemo(() => {
    let filtered = sortedEvents;

    // Admin saved filter (e.g. "Patient Seen is checked") — on by default.
    // Events whose source item failed the filter are tagged passesTimelineFilter:false.
    if (applySavedFilter) {
      filtered = filtered.filter(e => (e.metadata as any)?.passesTimelineFilter !== false);
    }

    // Date from filter
    if (filterDateFrom) {
      const fromDate = new Date(filterDateFrom);
      fromDate.setHours(0, 0, 0, 0);
      filtered = filtered.filter(e => new Date(e.date) >= fromDate);
    }

    // Date to filter
    if (filterDateTo) {
      const toDate = new Date(filterDateTo);
      toDate.setHours(23, 59, 59, 999);
      filtered = filtered.filter(e => new Date(e.date) <= toDate);
    }

    // Category filter
    if (filterCategories.length > 0) {
      filtered = filtered.filter(e => {
        const eventCat = e.metadata?.categoryKey || e.category || e.type;
        return filterCategories.includes(eventCat);
      });
    }

    // Status filter
    if (filterStatuses.length > 0) {
      filtered = filtered.filter(e => {
        const statusText = (e.metadata?.statusText || e.status || '').toLowerCase();
        return filterStatuses.includes(statusText);
      });
    }

    return filtered;
  }, [sortedEvents, filterDateFrom, filterDateTo, filterCategories, filterStatuses, applySavedFilter]);

  const activeFilterCount = (filterDateFrom ? 1 : 0) + (filterDateTo ? 1 : 0) + filterCategories.length + filterStatuses.length;

  const clearAllFilters = () => {
    setFilterDateFrom('');
    setFilterDateTo('');
    setFilterCategories([]);
    setFilterStatuses([]);
  };

  const toggleCategory = (key: string) => {
    setFilterCategories(prev =>
      prev.includes(key) ? prev.filter(c => c !== key) : [...prev, key]
    );
  };

  const toggleStatus = (key: string) => {
    setFilterStatuses(prev =>
      prev.includes(key) ? prev.filter(s => s !== key) : [...prev, key]
    );
  };

  // Fetch updates for selected event's Monday item
  const fetchItemUpdates = useCallback(async (mondayItemId: string) => {
    if (!mondayItemId) return;
    try {
      setUpdatesLoading(true);
      const url = clientId
        ? `/api/stakeholder/patients/${patientId}/updates?clientId=${clientId}&itemId=${mondayItemId}`
        : `/api/stakeholder/patients/${patientId}/updates?itemId=${mondayItemId}`;
      const response = await fetch(url, { credentials: 'include' });
      if (!response.ok) return;
      const data = await response.json();
      if (data.configEnabled !== false) {
        setItemUpdates(data.updates || []);
      }
    } catch (err) {
      console.error('Error fetching item updates:', err);
    } finally {
      setUpdatesLoading(false);
    }
  }, [patientId, clientId]);

  // Post a new update on the selected event's Monday item
  const postUpdate = async () => {
    if (!newUpdateText.trim() || !selectedEvent?.metadata?.mondayItemId) return;
    try {
      setPostingUpdate(true);
      const url = clientId
        ? `/api/stakeholder/patients/${patientId}/updates?clientId=${clientId}`
        : `/api/stakeholder/patients/${patientId}/updates`;
      const response = await fetch(url, {
        method: 'POST',
        credentials: 'include',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          text: newUpdateText.trim(),
          itemId: selectedEvent.metadata.mondayItemId
        })
      });
      if (response.ok) {
        setNewUpdateText('');
        // Refresh updates
        fetchItemUpdates(selectedEvent.metadata.mondayItemId);
      }
    } catch (err) {
      console.error('Error posting update:', err);
    } finally {
      setPostingUpdate(false);
    }
  };

  // Fetch updates when a new event is selected
  useEffect(() => {
    if (selectedEvent?.metadata?.mondayItemId) {
      setItemUpdates([]);
      setNewUpdateText('');
      setExpandedReplies(new Set());
      fetchItemUpdates(selectedEvent.metadata.mondayItemId);
    }
  }, [selectedEvent?.id]);

  // Helper to extract display name from update text
  const extractUpdateInfo = (textBody: string) => {
    let author = '';
    let body = textBody;
    const headerMatch = textBody.match(/📝 Update from: (.+?) \((.+?)\)/);
    if (headerMatch) {
      author = headerMatch[1];
      body = textBody.replace(/📝 Update from: .+? \(.+?\)\s*/, '').trim();
    }
    // Remove @public tag from display
    body = body.replace(/@public\s*/gi, '').trim();
    return { author, body };
  };

  const formatUpdateDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  // Handle scroll progress for custom scrollbar
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const updateScrollProgress = () => {
      const { scrollLeft, scrollWidth, clientWidth } = container;
      const maxScroll = scrollWidth - clientWidth;

      if (maxScroll > 0) {
        const progress = (scrollLeft / maxScroll) * 100;
        setScrollProgress(progress);
        // Calculate thumb width as percentage of visible area
        const thumbWidth = Math.max(20, (clientWidth / scrollWidth) * 100);
        setScrollThumbWidth(thumbWidth);
      }
    };

    updateScrollProgress();
    container.addEventListener('scroll', updateScrollProgress);

    // Also update on resize
    const resizeObserver = new ResizeObserver(updateScrollProgress);
    resizeObserver.observe(container);

    return () => {
      container.removeEventListener('scroll', updateScrollProgress);
      resizeObserver.disconnect();
    };
  }, [filteredEvents]);

  // Calculate static stats (case-level metrics that don't change with filters)
  const stats = useMemo(() => {
    const now = new Date();

    // Find DOI from events or use first event date
    const doiEvent = sortedEvents.find(e => e.type === 'milestone' && e.title.toLowerCase().includes('injury'));
    const doiDate = doiEvent ? new Date(doiEvent.date) : (sortedEvents[0] ? new Date(sortedEvents[0].date) : now);
    const daysSinceDOI = Math.floor((now.getTime() - doiDate.getTime()) / (1000 * 60 * 60 * 24));

    // Find first appointment
    const firstAppt = sortedEvents.find(e => e.type === 'appointment' || e.category === 'specialist' || e.category === 'physical_therapy');
    const daysToFirstAppt = firstAppt && doiDate
      ? Math.floor((new Date(firstAppt.date).getTime() - doiDate.getTime()) / (1000 * 60 * 60 * 24))
      : 0;

    return { daysSinceDOI, daysToFirstAppt };
  }, [sortedEvents]);

  // Helper: check if an event counts as a "visit"
  const isVisitEvent = (e: CaseEvent) =>
    e.type === 'appointment' ||
    e.category === 'specialist' ||
    e.category === 'physical_therapy' ||
    e.category === 'imaging';

  // Dynamic stats — update based on selected card or active filters
  const dynamicStats = useMemo(() => {
    // If a card is selected, show that single event's stats
    if (selectedEvent) {
      return {
        totalVisits: isVisitEvent(selectedEvent) ? 1 : 0,
        accumulatedCharges: selectedEvent.cost || 0,
        isFiltered: true,
      };
    }

    // If filters are active, calculate from filtered events
    const hasActiveFilters = filterDateFrom || filterDateTo || filterCategories.length > 0 || filterStatuses.length > 0;
    const sourceEvents = hasActiveFilters ? filteredEvents : sortedEvents;

    return {
      totalVisits: sourceEvents.filter(isVisitEvent).length,
      accumulatedCharges: sourceEvents.reduce((sum, e) => sum + (e.cost || 0), 0),
      isFiltered: hasActiveFilters,
    };
  }, [selectedEvent, filteredEvents, sortedEvents, filterDateFrom, filterDateTo, filterCategories, filterStatuses]);

  // Calculate days between events
  const getDaysBetween = (event1: CaseEvent, event2: CaseEvent) => {
    const date1 = new Date(event1.date);
    const date2 = new Date(event2.date);
    return Math.abs(Math.floor((date2.getTime() - date1.getTime()) / (1000 * 60 * 60 * 24)));
  };

  // Scroll handlers
  const scrollLeft = () => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollBy({ left: -300, behavior: 'smooth' });
    }
  };

  const scrollRight = () => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollBy({ left: 300, behavior: 'smooth' });
    }
  };

  // Handle scrollbar track click
  const handleScrollbarClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!scrollContainerRef.current || !scrollbarTrackRef.current) return;

    const track = scrollbarTrackRef.current;
    const trackRect = track.getBoundingClientRect();
    const clickPosition = (e.clientX - trackRect.left) / trackRect.width;

    const container = scrollContainerRef.current;
    const maxScroll = container.scrollWidth - container.clientWidth;
    container.scrollTo({ left: clickPosition * maxScroll, behavior: 'smooth' });
  };

  // Handle scrollbar thumb drag
  const handleThumbMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  // Handle mouse move during drag
  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!scrollContainerRef.current || !scrollbarTrackRef.current) return;

      const track = scrollbarTrackRef.current;
      const trackRect = track.getBoundingClientRect();
      const clickPosition = Math.max(0, Math.min(1, (e.clientX - trackRect.left) / trackRect.width));

      const container = scrollContainerRef.current;
      const maxScroll = container.scrollWidth - container.clientWidth;
      container.scrollLeft = clickPosition * maxScroll;
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging]);

  // Dynamic color palette for custom categories not in CATEGORY_CONFIG
  const DYNAMIC_COLORS = [
    { color: '#e11d48', bgColor: '#fff1f2', icon: Activity },    // rose
    { color: '#0891b2', bgColor: '#ecfeff', icon: Stethoscope }, // cyan
    { color: '#7c3aed', bgColor: '#f5f3ff', icon: Calendar },    // violet
    { color: '#ea580c', bgColor: '#fff7ed', icon: HeartPulse },   // orange
    { color: '#0d9488', bgColor: '#f0fdfa', icon: ClipboardList },// teal
    { color: '#4f46e5', bgColor: '#eef2ff', icon: Activity },     // indigo
  ];

  // Cache for dynamic category configs
  const dynamicCategoryCache = useRef<Record<string, { label: string; color: string; bgColor: string; icon: any }>>({});

  // Get category config for event - supports dynamic categories from card mapping
  const getCategoryConfig = (event: CaseEvent) => {
    // Check for dynamic category from card mapping
    const categoryKey = event.metadata?.categoryKey;
    const categoryLabel = event.metadata?.categoryLabel;

    if (categoryKey && CATEGORY_CONFIG[categoryKey]) {
      // Matches a predefined category
      return categoryLabel
        ? { ...CATEGORY_CONFIG[categoryKey], label: categoryLabel.toUpperCase() }
        : CATEGORY_CONFIG[categoryKey];
    }

    if (categoryKey && categoryLabel) {
      // Dynamic category - assign consistent color based on key
      if (!dynamicCategoryCache.current[categoryKey]) {
        const colorIndex = Object.keys(dynamicCategoryCache.current).length % DYNAMIC_COLORS.length;
        dynamicCategoryCache.current[categoryKey] = {
          label: categoryLabel.toUpperCase(),
          ...DYNAMIC_COLORS[colorIndex]
        };
      }
      return dynamicCategoryCache.current[categoryKey];
    }

    // Fallback to existing category/type logic
    const category = event.category || event.type;
    return CATEGORY_CONFIG[category] || CATEGORY_CONFIG.appointment;
  };

  // Format currency
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  // Format date
  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  };

  // Initialize calendar month to the month of the most recent event
  useEffect(() => {
    if (sortedEvents.length > 0) {
      const lastEvent = sortedEvents[sortedEvents.length - 1];
      setCalendarMonth(new Date(lastEvent.date));
    }
  }, [sortedEvents.length]);

  // Calendar helpers
  const getCalendarDays = (month: Date) => {
    const year = month.getFullYear();
    const m = month.getMonth();
    const firstDay = new Date(year, m, 1);
    const lastDay = new Date(year, m + 1, 0);
    const startDayOfWeek = firstDay.getDay(); // 0=Sun

    const days: (Date | null)[] = [];
    // Padding for days before month starts
    for (let i = 0; i < startDayOfWeek; i++) {
      days.push(null);
    }
    // Actual days
    for (let d = 1; d <= lastDay.getDate(); d++) {
      days.push(new Date(year, m, d));
    }
    return days;
  };

  // Group events by date key (YYYY-MM-DD)
  const eventsByDate = useMemo(() => {
    const map: Record<string, CaseEvent[]> = {};
    filteredEvents.forEach(event => {
      const dateKey = new Date(event.date).toISOString().split('T')[0];
      if (!map[dateKey]) map[dateKey] = [];
      map[dateKey].push(event);
    });
    return map;
  }, [filteredEvents]);

  const formatMonthYear = (date: Date) => {
    return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  };

  const prevMonth = () => {
    setCalendarMonth(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const nextMonth = () => {
    setCalendarMonth(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  // Config disabled state - return null so parent can hide tab
  if (configDisabled) {
    return null;
  }

  // Loading state
  if (loading && events.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <BrandLoader label="Loading timeline" />
      </div>
    );
  }

  // Error state
  if (error && events.length === 0) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertDescription className="flex items-center justify-between">
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={fetchEvents}>
            <RefreshCw className="h-4 w-4 mr-1" />
            Retry
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="space-y-6">
      {/* Saved (admin-configured) filter toggle */}
      {savedFilterMeta.available && (
        <div className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg border ${
          applySavedFilter ? 'border-amber-200 bg-amber-50' : 'border-gray-200 bg-gray-50'
        }`}>
          <div className={`flex items-center gap-2 text-sm min-w-0 ${applySavedFilter ? 'text-amber-800' : 'text-gray-600'}`}>
            <SlidersHorizontal className="h-4 w-4 shrink-0" />
            <span className="truncate">
              {applySavedFilter ? (
                <>Filtered view — showing only items where{' '}
                  <span className="font-semibold">{savedFilterMeta.summaries.map(s => s.text).join('; ')}</span>
                </>
              ) : (
                <>Showing everything — saved filter{' '}
                  (<span className="font-semibold">{savedFilterMeta.summaries.map(s => s.text).join('; ')}</span>) is off
                </>
              )}
            </span>
          </div>
          <button
            onClick={() => setApplySavedFilter(v => !v)}
            className="shrink-0 text-xs font-semibold px-3 py-1.5 rounded-md border bg-white text-gray-700 hover:bg-gray-50"
          >
            {applySavedFilter ? 'Show all' : 'Apply filter'}
          </button>
        </div>
      )}

      {/* View Toggle + Filter Button */}
      <div className="flex items-center justify-between">
        {/* Filter Button */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all border ${
              showFilters || activeFilterCount > 0
                ? 'bg-blue-50 text-blue-700 border-blue-200'
                : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            Filters
            {activeFilterCount > 0 && (
              <span className="bg-blue-600 text-white text-xs rounded-full h-5 w-5 flex items-center justify-center">
                {activeFilterCount}
              </span>
            )}
          </button>
          {activeFilterCount > 0 && (
            <button
              onClick={clearAllFilters}
              className="text-sm text-gray-500 hover:text-gray-700 underline"
            >
              Clear all
            </button>
          )}
        </div>

        {/* View Toggle */}
        <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-1">
          <button
            onClick={() => setViewMode('timeline')}
            className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all ${
              viewMode === 'timeline'
                ? 'bg-white text-gray-900 shadow-sm'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <LayoutList className="h-4 w-4" />
            Timeline
          </button>
          <button
            onClick={() => setViewMode('calendar')}
            className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all ${
              viewMode === 'calendar'
                ? 'bg-white text-gray-900 shadow-sm'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <CalendarDays className="h-4 w-4" />
            Calendar
          </button>
        </div>
      </div>

      {/* Filter Panel */}
      {showFilters && (
        <Card className="border-0 shadow-sm">
          <CardContent className="p-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Date From */}
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1.5 tracking-wider">FROM DATE</label>
                <input
                  type="date"
                  value={filterDateFrom}
                  onChange={(e) => setFilterDateFrom(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>

              {/* Date To */}
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1.5 tracking-wider">TO DATE</label>
                <input
                  type="date"
                  value={filterDateTo}
                  onChange={(e) => setFilterDateTo(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
            </div>

            {/* Filter summary */}
            {activeFilterCount > 0 && (
              <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between">
                <p className="text-xs text-gray-500">
                  Showing <span className="font-semibold text-gray-700">{filteredEvents.length}</span> of <span className="font-semibold text-gray-700">{sortedEvents.length}</span> events
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Main Content - Timeline/Calendar and Detail Panel */}
      <div className="flex gap-6">
        {/* Timeline/Calendar Section */}
        <div className="flex-1 min-w-0">
          {viewMode === 'timeline' ? (
          /* Horizontal Timeline */
          <Card className="border-0 shadow-sm mb-6">
            <CardContent className="p-6">
              {filteredEvents.length === 0 ? (
                <div className="text-center py-12 text-gray-500">
                  <Calendar className="h-12 w-12 mx-auto mb-4 text-gray-300" />
                  <p>{activeFilterCount > 0 ? 'No events match the selected filters' : 'No timeline events found for this case'}</p>
                  <p className="text-sm mt-1">{activeFilterCount > 0 ? 'Try adjusting your filters' : 'Events will appear here as case activity occurs'}</p>
                </div>
              ) : (
                <>
                  {/* Timeline with scroll buttons */}
                  <div className="relative">
                    {/* Left scroll button */}
                    <button
                      onClick={scrollLeft}
                      className="absolute left-0 top-1/2 -translate-y-1/2 z-10 h-8 w-8 rounded-full bg-white shadow-md flex items-center justify-center hover:bg-gray-50 border"
                    >
                      <ChevronLeft className="h-5 w-5 text-gray-600" />
                    </button>

                    {/* Timeline container */}
                    <div
                      ref={scrollContainerRef}
                      className="overflow-x-auto scrollbar-hide mx-10 pb-4"
                      style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
                    >
                      <div className="flex items-start gap-0 min-w-max py-4">
                        {filteredEvents.map((event, index) => {
                          const config = getCategoryConfig(event);
                          const IconComponent = config.icon;
                          const isSelected = selectedEvent?.id === event.id;
                          const daysBetween = index > 0 ? getDaysBetween(filteredEvents[index - 1], event) : null;

                          return (
                            <div key={event.id} className="flex items-start">
                              {/* Days connector */}
                              {daysBetween !== null && (
                                <div className="flex items-center self-center mt-8">
                                  <div className="border-t-2 border-dashed border-gray-300 w-12"></div>
                                  <span className="text-xs text-gray-400 px-1 bg-white">{daysBetween}d</span>
                                  <div className="border-t-2 border-dashed border-gray-300 w-12"></div>
                                </div>
                              )}

                              {/* Event Card */}
                              <div
                                onClick={() => setSelectedEvent(event)}
                                className={`
                                  w-48 p-4 rounded-xl border-2 cursor-pointer transition-all
                                  ${isSelected
                                    ? 'border-blue-500 shadow-lg scale-105'
                                    : 'border-gray-200 hover:border-gray-300 hover:shadow-md'
                                  }
                                `}
                                style={{ backgroundColor: isSelected ? config.bgColor : 'white' }}
                              >
                                {/* Category Label */}
                                <p
                                  className="text-xs font-semibold tracking-wider mb-3"
                                  style={{ color: config.color }}
                                >
                                  {event.type === 'milestone' ? event.title.toUpperCase() : config.label}
                                </p>

                                {/* Icon */}
                                <div
                                  className="h-10 w-10 rounded-xl flex items-center justify-center mb-3"
                                  style={{ backgroundColor: config.bgColor }}
                                >
                                  <IconComponent className="h-5 w-5" style={{ color: config.color }} />
                                </div>

                                {/* Date */}
                                <p className="text-sm font-medium text-blue-600 mb-1">
                                  {formatDate(event.date)}
                                </p>

                                {/* Title - hide for milestones since title is shown as category label */}
                                {event.type !== 'milestone' && (
                                  <h4 className="font-semibold text-gray-900 text-sm mb-1 line-clamp-2">
                                    {event.title}
                                  </h4>
                                )}

                                {/* Facility */}
                                {event.facility && (
                                  <p className="text-xs text-gray-500 mb-1 line-clamp-1">
                                    {event.facility}
                                  </p>
                                )}

                                {/* Source tag — tab-group board source (e.g. Nashville MRI) wins over the client name */}
                                {(() => {
                                  const badgeName = (event as any).metadata?.sourceLabel || (event as any)._clientName;
                                  if (!badgeName) return null;
                                  const c = getClientBadgeColor(badgeName);
                                  return (
                                    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs ${c.bg} ${c.text} border ${c.border} mb-1`}>
                                      <Building2 className="h-2.5 w-2.5" />
                                      {badgeName}
                                    </span>
                                  );
                                })()}

                                {/* Status */}
                                {event.metadata?.statusText && (
                                  <p className={`text-xs font-medium mb-1 ${
                                    event.status === 'completed' ? 'text-green-600' :
                                    event.status === 'cancelled' ? 'text-red-600' :
                                    event.status === 'pending' ? 'text-yellow-600' :
                                    event.status === 'scheduled' ? 'text-blue-600' :
                                    'text-gray-600'
                                  }`}>
                                    {event.metadata.statusText}
                                  </p>
                                )}

                                {/* Cost */}
                                {event.cost != null && event.cost >= 0 && (
                                  <p className={`text-sm font-bold ${event.cost > 0 ? 'text-green-600' : 'text-gray-400'}`}>
                                    {formatCurrency(event.cost)}
                                  </p>
                                )}

                                {/* Admin-defined custom fields */}
                                {Array.isArray(event.metadata?.customFields) && event.metadata.customFields.map((cf: any, idx: number) => (
                                  <p key={idx} className="text-xs text-gray-600 mt-0.5 line-clamp-1">
                                    <span className="text-gray-400">{cf.label}: </span>
                                    {cf.kind === 'file'
                                      ? `${cf.files?.length || 0} file${(cf.files?.length || 0) === 1 ? '' : 's'}`
                                      : cf.value}
                                  </p>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Right scroll button */}
                    <button
                      onClick={scrollRight}
                      className="absolute right-0 top-1/2 -translate-y-1/2 z-10 h-8 w-8 rounded-full bg-white shadow-md flex items-center justify-center hover:bg-gray-50 border"
                    >
                      <ChevronRight className="h-5 w-5 text-gray-600" />
                    </button>
                  </div>

                  {/* Scrollbar indicator */}
                  <div className="mt-4 mx-10">
                    <div
                      ref={scrollbarTrackRef}
                      onClick={handleScrollbarClick}
                      className="h-2 bg-gray-200 rounded-full overflow-hidden relative cursor-pointer"
                    >
                      <div
                        onMouseDown={handleThumbMouseDown}
                        className={`h-full bg-gray-500 rounded-full absolute cursor-grab active:cursor-grabbing hover:bg-gray-600 ${isDragging ? 'bg-gray-600' : ''}`}
                        style={{
                          width: `${scrollThumbWidth}%`,
                          left: `${scrollProgress * (100 - scrollThumbWidth) / 100}%`,
                          transition: isDragging ? 'none' : 'left 0.15s ease-out'
                        }}
                      ></div>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
          ) : (
          /* Calendar View */
          <Card className="border-0 shadow-sm mb-6">
            <CardContent className="p-6">
              {filteredEvents.length === 0 ? (
                <div className="text-center py-12 text-gray-500">
                  <CalendarDays className="h-12 w-12 mx-auto mb-4 text-gray-300" />
                  <p>{activeFilterCount > 0 ? 'No events match the selected filters' : 'No events found for this case'}</p>
                  <p className="text-sm mt-1">{activeFilterCount > 0 ? 'Try adjusting your filters' : 'Events will appear here as case activity occurs'}</p>
                </div>
              ) : (
                <>
                  {/* Month Navigation */}
                  <div className="flex items-center justify-between mb-6">
                    <button
                      onClick={prevMonth}
                      className="h-8 w-8 rounded-full flex items-center justify-center hover:bg-gray-100 transition-colors"
                    >
                      <ChevronLeft className="h-5 w-5 text-gray-600" />
                    </button>
                    <h3 className="text-lg font-semibold text-gray-900">{formatMonthYear(calendarMonth)}</h3>
                    <button
                      onClick={nextMonth}
                      className="h-8 w-8 rounded-full flex items-center justify-center hover:bg-gray-100 transition-colors"
                    >
                      <ChevronRight className="h-5 w-5 text-gray-600" />
                    </button>
                  </div>

                  {/* Day Headers */}
                  <div className="grid grid-cols-7 mb-2">
                    {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
                      <div key={day} className="text-center text-xs font-semibold text-gray-500 py-2">
                        {day}
                      </div>
                    ))}
                  </div>

                  {/* Calendar Grid */}
                  <div className="grid grid-cols-7 gap-px bg-gray-200 rounded-lg overflow-hidden">
                    {getCalendarDays(calendarMonth).map((day, index) => {
                      if (!day) {
                        return <div key={`empty-${index}`} className="bg-gray-50 min-h-[100px]" />;
                      }

                      const dateKey = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
                      const dayEvents = eventsByDate[dateKey] || [];
                      const isToday = new Date().toDateString() === day.toDateString();
                      const hasSelectedEvent = dayEvents.some(e => e.id === selectedEvent?.id);

                      return (
                        <div
                          key={dateKey}
                          className={`bg-white min-h-[100px] p-1.5 transition-colors ${
                            hasSelectedEvent ? 'ring-2 ring-blue-500 ring-inset' : ''
                          }`}
                        >
                          {/* Day Number */}
                          <div className={`text-right mb-1`}>
                            <span className={`inline-flex items-center justify-center h-6 w-6 text-xs rounded-full ${
                              isToday
                                ? 'bg-blue-600 text-white font-bold'
                                : 'text-gray-700 font-medium'
                            }`}>
                              {day.getDate()}
                            </span>
                          </div>

                          {/* Event Indicators */}
                          <div className="space-y-0.5">
                            {dayEvents.slice(0, 3).map(event => {
                              const config = getCategoryConfig(event);
                              const isSelected = selectedEvent?.id === event.id;
                              return (
                                <div
                                  key={event.id}
                                  onClick={() => setSelectedEvent(event)}
                                  className={`text-xs px-1.5 py-0.5 rounded cursor-pointer truncate transition-all ${
                                    isSelected ? 'ring-1 ring-blue-500 shadow-sm' : 'hover:opacity-80'
                                  }`}
                                  style={{
                                    backgroundColor: config.bgColor,
                                    color: config.color,
                                    fontWeight: isSelected ? 600 : 500
                                  }}
                                  title={event.title}
                                >
                                  {event.title}
                                </div>
                              );
                            })}
                            {dayEvents.length > 3 && (
                              <p className="text-xs text-gray-400 text-center font-medium">
                                +{dayEvents.length - 3} more
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Legend */}
                  <div className="mt-4 flex flex-wrap gap-3">
                    {(() => {
                      // Collect unique categories from visible events
                      const seen = new Set<string>();
                      const legendItems: { label: string; color: string; bgColor: string }[] = [];
                      filteredEvents.forEach(event => {
                        const config = getCategoryConfig(event);
                        const key = config.label;
                        if (!seen.has(key)) {
                          seen.add(key);
                          legendItems.push({ label: config.label, color: config.color, bgColor: config.bgColor });
                        }
                      });
                      return legendItems.map(item => (
                        <div key={item.label} className="flex items-center gap-1.5">
                          <div className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                          <span className="text-xs text-gray-600">{item.label}</span>
                        </div>
                      ));
                    })()}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
          )}

          {/* Accumulated Charges Chart */}
          {(() => {
            const chargeEvents = filteredEvents.filter(e => (e.cost || 0) > 0);
            if (chargeEvents.length === 0) return null;

            let runningTotal = 0;
            const chartData = chargeEvents.map(event => {
              runningTotal += event.cost || 0;
              // Use the SAME category resolver as the timeline cards so every appointment type
              // gets its consistent color — not just the ones that happen to match a hardcoded
              // CATEGORY_CONFIG key (which left every type except Physical Therapy grey).
              const catCfg = getCategoryConfig(event);
              const categoryLabel = catCfg.label;
              const categoryColor = catCfg.color;
              // Use event title (like the cards show) with date
              const eventDate = new Date(event.date).toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', year: 'numeric' });
              const fullTitle = event.title;
              // Short label for x-axis: title truncated + date
              const shortTitle = fullTitle.length > 18 ? fullTitle.substring(0, 17) + '...' : fullTitle;
              return {
                name: shortTitle,
                fullName: fullTitle,
                date: eventDate,
                category: categoryLabel,
                categoryColor,
                charge: event.cost || 0,
                cumulative: runningTotal,
                // Keep the source event so clicking a chart point opens the same detail panel
                // as clicking its timeline card.
                event,
              };
            });

            // Custom tooltip component for the chart
            const CustomChartTooltip = ({ active, payload }: any) => {
              if (!active || !payload?.length) return null;
              const data = payload[0].payload;
              return (
                <div className="bg-white rounded-lg shadow-lg border border-gray-200 p-3 max-w-[220px]">
                  <p className="text-xs font-semibold text-gray-900 mb-1">{data.fullName}</p>
                  <div className="flex items-center gap-1.5 mb-2">
                    <span
                      className="inline-block h-2 w-2 rounded-full"
                      style={{ backgroundColor: data.categoryColor }}
                    />
                    <span className="text-xs text-gray-500">{data.category}</span>
                    <span className="text-xs text-gray-400 ml-auto">{data.date}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-gray-500">Charge:</span>
                    <span className="font-medium text-gray-800">{formatCurrency(data.charge)}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-gray-500">Running Total:</span>
                    <span className="font-bold text-green-600">{formatCurrency(data.cumulative)}</span>
                  </div>
                </div>
              );
            };

            return (
              <Card className="border-0 shadow-sm">
                <CardContent className="p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-medium text-gray-700">Accumulated Charges</h3>
                    <p className="text-2xl font-bold text-green-600">{formatCurrency(dynamicStats.accumulatedCharges)}</p>
                  </div>

                  {/* Charges by source — how much is from each client/provider */}
                  {(() => {
                    const bySource: Record<string, number> = {};
                    chargeEvents.forEach((event: any) => {
                      const src = event.metadata?.sourceLabel || event._clientName || event.metadata?.boardName || primaryClientName || 'Other';
                      bySource[src] = (bySource[src] || 0) + (event.cost || 0);
                    });
                    const entries = Object.entries(bySource).sort((a, b) => b[1] - a[1]);
                    if (entries.length === 0) return null;
                    const breakdownTotal = entries.reduce((s, [, v]) => s + v, 0);
                    return (
                      <div className="mb-4 rounded-lg border border-gray-100 bg-gray-50/50 p-3">
                        <p className="text-xs font-semibold text-gray-500 mb-2">Charges by Source</p>
                        <div className="space-y-1.5">
                          {entries.map(([src, total]) => {
                            const c = getClientBadgeColor(src);
                            const pct = breakdownTotal > 0 ? Math.round((total / breakdownTotal) * 100) : 0;
                            return (
                              <div key={src} className="flex items-center justify-between">
                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs border ${c.bg} ${c.text} ${c.border}`}>
                                  <Building2 className="h-3 w-3" />
                                  {src}
                                </span>
                                <span className="text-sm font-semibold text-gray-900">
                                  {formatCurrency(total)}
                                  <span className="text-gray-400 font-normal ml-1">({pct}%)</span>
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={chartData}
                        margin={{ top: 10, right: 10, left: 0, bottom: 60 }}
                        style={{ cursor: 'pointer' }}
                        onClick={(state: any) => {
                          // Clicking a point (Recharts sets the nearest as active) opens the same
                          // side detail panel as clicking that event's timeline card.
                          const p = state?.activePayload?.[0]?.payload;
                          if (p?.event) setSelectedEvent(p.event);
                        }}
                      >
                        <defs>
                          <linearGradient id="chargesGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.05} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                        <XAxis
                          dataKey="name"
                          tick={{ fontSize: 9, fill: '#374151' }}
                          axisLine={{ stroke: '#e5e7eb' }}
                          tickLine={false}
                          interval={0}
                          angle={-40}
                          textAnchor="end"
                          height={70}
                        />
                        <YAxis
                          tick={{ fontSize: 10, fill: '#6b7280' }}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(val: number) => `$${val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val}`}
                          width={50}
                        />
                        <RechartsTooltip content={<CustomChartTooltip />} />
                        <Area
                          type="monotone"
                          dataKey="cumulative"
                          stroke="#3b82f6"
                          strokeWidth={2.5}
                          fill="url(#chargesGradient)"
                          dot={{ r: 4, fill: '#fff', stroke: '#3b82f6', strokeWidth: 2 }}
                          activeDot={{ r: 6, fill: '#3b82f6', stroke: '#fff', strokeWidth: 2 }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                  {/* Chart legend - category badges */}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {(() => {
                      const seen = new Set<string>();
                      return chargeEvents.map(event => {
                        const catKey = event.metadata?.categoryKey || event.category || event.type;
                        if (seen.has(catKey)) return null;
                        seen.add(catKey);
                        // Same resolver as the cards/chart so each type is colored consistently.
                        const catCfg = getCategoryConfig(event);
                        const catLabel = catCfg.label;
                        const catColor = catCfg.color;
                        const catBgColor = catCfg.bgColor;
                        return (
                          <span
                            key={catKey}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium"
                            style={{ backgroundColor: catBgColor, color: catColor }}
                          >
                            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: catColor }} />
                            {catLabel}
                          </span>
                        );
                      }).filter(Boolean);
                    })()}
                  </div>
                </CardContent>
              </Card>
            );
          })()}
        </div>

        {/* Detail Panel */}
        {selectedEvent && (
          <div className="w-80 flex-shrink-0 overflow-hidden">
            <Card className="border-0 shadow-sm sticky top-4 overflow-hidden">
              <CardContent className="p-6 overflow-hidden">
                {/* Header */}
                <div className="flex items-start justify-between mb-6">
                  <div className="flex items-center gap-3">
                    <div
                      className="h-12 w-12 rounded-xl flex items-center justify-center"
                      style={{ backgroundColor: getCategoryConfig(selectedEvent).bgColor }}
                    >
                      {(() => {
                        const IconComp = getCategoryConfig(selectedEvent).icon;
                        return <IconComp className="h-6 w-6" style={{ color: getCategoryConfig(selectedEvent).color }} />;
                      })()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold text-gray-900 break-words">{selectedEvent.title}</h3>
                      <p className="text-sm text-gray-500">{formatDate(selectedEvent.date)}</p>
                      {(() => {
                        const badgeName = (selectedEvent as any).metadata?.sourceLabel || (selectedEvent as any)._clientName;
                        if (!badgeName) return null;
                        const c = getClientBadgeColor(badgeName);
                        return (
                          <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs ${c.bg} ${c.text} border ${c.border} mt-1`}>
                            <Building2 className="h-2.5 w-2.5" />
                            {badgeName}
                          </span>
                        );
                      })()}
                    </div>
                  </div>
                  <button
                    onClick={() => setSelectedEvent(null)}
                    className="text-gray-400 hover:text-gray-600"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                {/* Facility Section */}
                {(selectedEvent.facility || selectedEvent.provider) && (
                  <div className="mb-6">
                    <div className="flex items-center gap-2 mb-3">
                      <Building2 className="h-4 w-4 text-gray-400" />
                      <span className="text-xs font-semibold text-gray-500 tracking-wider">FACILITY</span>
                    </div>
                    <h4 className="font-semibold text-gray-900 mb-1">{selectedEvent.facility || 'Unknown Facility'}</h4>
                    {selectedEvent.provider && (
                      <p className="text-sm text-blue-600 mb-2">{selectedEvent.provider}</p>
                    )}
                    {selectedEvent.address && (
                      <p className="text-sm text-gray-600 flex items-start gap-2 mb-1">
                        <MapPin className="h-4 w-4 text-gray-400 mt-0.5 flex-shrink-0" />
                        {selectedEvent.address}
                      </p>
                    )}
                    {selectedEvent.phone && (
                      <p className="text-sm text-gray-600 flex items-center gap-2 mb-1">
                        <Phone className="h-4 w-4 text-gray-400" />
                        {selectedEvent.phone}
                      </p>
                    )}
                    {selectedEvent.email && (
                      <p className="text-sm text-gray-600 flex items-center gap-2">
                        <Mail className="h-4 w-4 text-gray-400" />
                        {selectedEvent.email}
                      </p>
                    )}
                  </div>
                )}

                {/* Documentation Section */}
                <div className="mb-6">
                  <div className="flex items-center gap-2 mb-3">
                    <FileText className="h-4 w-4 text-gray-400" />
                    <span className="text-xs font-semibold text-gray-500 tracking-wider">DOCUMENTATION</span>
                  </div>

                  {/* Bills */}
                  <div className="mb-3">
                    <div className="flex items-center justify-between mb-1.5">
                      <p className="text-xs text-gray-500">Bills</p>
                      <Badge className={selectedEvent.billsReceived ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'}>
                        {selectedEvent.billsReceived ? 'Received' : 'Pending'}
                      </Badge>
                    </div>
                    {selectedEvent.metadata?.billFiles && selectedEvent.metadata.billFiles.length > 0 && (
                      <div className="space-y-1">
                        {selectedEvent.metadata.billFiles.map((file: { name: string; url: string }, idx: number) => (
                          <a
                            key={idx}
                            href={file.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2 text-xs text-blue-600 hover:text-blue-800 bg-blue-50 rounded-md px-2.5 py-1.5 hover:bg-blue-100 transition-colors group"
                          >
                            <FileText className="h-3.5 w-3.5 flex-shrink-0" />
                            <span className="truncate flex-1">{file.name}</span>
                            <ExternalLink className="h-3 w-3 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Records */}
                  <div className="mb-3">
                    <div className="flex items-center justify-between mb-1.5">
                      <p className="text-xs text-gray-500">Records</p>
                      <Badge className={selectedEvent.metadata?.recordFiles?.length > 0 ? 'bg-green-100 text-green-700' : selectedEvent.recordsReceived ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'}>
                        {selectedEvent.metadata?.recordFiles?.length > 0 || selectedEvent.recordsReceived ? 'Received' : 'Pending'}
                      </Badge>
                    </div>
                    {selectedEvent.metadata?.recordFiles && selectedEvent.metadata.recordFiles.length > 0 && (
                      <div className="space-y-1">
                        {selectedEvent.metadata.recordFiles.map((file: { name: string; url: string }, idx: number) => (
                          <a
                            key={idx}
                            href={file.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2 text-xs text-blue-600 hover:text-blue-800 bg-blue-50 rounded-md px-2.5 py-1.5 hover:bg-blue-100 transition-colors group"
                          >
                            <FileText className="h-3.5 w-3.5 flex-shrink-0" />
                            <span className="truncate flex-1">{file.name}</span>
                            <ExternalLink className="h-3 w-3 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Cost */}
                  {selectedEvent.cost && selectedEvent.cost > 0 && (
                    <div className="bg-green-50 rounded-lg p-3">
                      <p className="text-lg font-bold text-green-600 flex items-center gap-2">
                        <DollarSign className="h-5 w-5" />
                        {formatCurrency(selectedEvent.cost)}
                      </p>
                    </div>
                  )}

                  {/* Admin-defined custom fields */}
                  {Array.isArray(selectedEvent.metadata?.customFields) && selectedEvent.metadata.customFields.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {selectedEvent.metadata.customFields.map((cf: any, idx: number) => (
                        <div key={idx}>
                          <p className="text-xs text-gray-500 mb-1">{cf.label}</p>
                          {cf.kind === 'file' ? (
                            <div className="space-y-1">
                              {(cf.files || []).map((file: { name: string; url: string }, fIdx: number) => (
                                <a
                                  key={fIdx}
                                  href={file.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex items-center gap-2 text-xs text-blue-600 hover:text-blue-800 bg-blue-50 rounded-md px-2.5 py-1.5 hover:bg-blue-100 transition-colors group"
                                >
                                  <FileText className="h-3.5 w-3.5 flex-shrink-0" />
                                  <span className="truncate flex-1">{file.name}</span>
                                  <ExternalLink className="h-3 w-3 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
                                </a>
                              ))}
                            </div>
                          ) : (
                            <p className="text-sm text-gray-900 font-medium">{cf.value}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Updates Section */}
                <div className="mb-4">
                  <div className="flex items-center gap-2 mb-3">
                    <MessageSquare className="h-4 w-4 text-gray-400" />
                    <span className="text-xs font-semibold text-gray-500 tracking-wider">UPDATES</span>
                    {itemUpdates.length > 0 && (
                      <Badge variant="outline" className="text-xs">{itemUpdates.length}</Badge>
                    )}
                  </div>

                  {/* Updates List */}
                  {updatesLoading ? (
                    <div className="flex items-center justify-center py-4">
                      <Loader className="h-4 w-4 text-gray-400" />
                      <span className="text-xs text-gray-400 ml-2">Loading updates...</span>
                    </div>
                  ) : itemUpdates.length > 0 ? (
                    <div className="space-y-3 max-h-60 overflow-y-auto">
                      {itemUpdates.map((update: any) => {
                        const { author, body } = extractUpdateInfo(update.text_body || '');
                        const replies = update.replies || [];
                        const isExpanded = expandedReplies.has(update.id);
                        return (
                          <div key={update.id} className="border border-gray-100 rounded-lg p-2.5">
                            <div className="flex items-start justify-between mb-1">
                              <p className="text-xs font-semibold text-gray-800">{author || update.creator?.name || 'Unknown'}</p>
                              <span className="text-xs text-gray-400 flex-shrink-0">{formatUpdateDate(update.created_at)}</span>
                            </div>
                            {body && <p className="text-xs text-gray-600 break-words">{body}</p>}

                            {/* Replies */}
                            {replies.length > 0 && (
                              <div className="mt-2">
                                <button
                                  onClick={() => {
                                    const next = new Set(expandedReplies);
                                    isExpanded ? next.delete(update.id) : next.add(update.id);
                                    setExpandedReplies(next);
                                  }}
                                  className="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1"
                                >
                                  {isExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                                  {replies.length} {replies.length === 1 ? 'reply' : 'replies'}
                                </button>
                                {isExpanded && (
                                  <div className="mt-2 space-y-2 pl-3 border-l-2 border-gray-100">
                                    {replies.map((reply: any) => {
                                      const replyInfo = extractUpdateInfo(reply.text_body || '');
                                      return (
                                        <div key={reply.id}>
                                          <div className="flex items-start justify-between">
                                            <p className="text-xs font-medium text-gray-700">{replyInfo.author || reply.creator?.name || 'Unknown'}</p>
                                            <span className="text-xs text-gray-400">{formatUpdateDate(reply.created_at)}</span>
                                          </div>
                                          {replyInfo.body && <p className="text-xs text-gray-500 break-words">{replyInfo.body}</p>}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-gray-400 py-2">No updates yet</p>
                  )}

                  {/* Add Update */}
                  {selectedEvent.metadata?.mondayItemId && (
                    <div className="mt-3">
                      <div className="flex gap-2">
                        <MentionTextarea
                          clientId={clientId}
                          value={newUpdateText}
                          onChange={(e) => setNewUpdateText(e.target.value)}
                          placeholder="Write an update... Use @ to mention users"
                          className="flex-1 text-xs border border-gray-200 rounded-lg px-3 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                          rows={2}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                              postUpdate();
                            }
                          }}
                        />
                      </div>
                      <div className="flex justify-end mt-1.5">
                        <Button
                          size="sm"
                          onClick={postUpdate}
                          disabled={!newUpdateText.trim() || postingUpdate}
                          className="h-7 text-xs px-3"
                        >
                          {postingUpdate ? (
                            <Loader className="h-3 w-3 mr-1" />
                          ) : (
                            <Send className="h-3 w-3 mr-1" />
                          )}
                          Post Update
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
