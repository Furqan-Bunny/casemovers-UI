'use client';

import { dashboardsForPractice, type SetupDashboard } from './setup';

/* Preview only: keeps dashboard edits for this browser tab so the list page and the
   full-page builder see the same data. Cleared when the tab closes. */
const key = (practiceId: string) => `cm.preview.dashboards.${practiceId}`;

export function readDashboards(practiceId: string): SetupDashboard[] {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.sessionStorage.getItem(key(practiceId));
      if (raw) return JSON.parse(raw) as SetupDashboard[];
    } catch {
      /* fall through to the sample data */
    }
  }
  return dashboardsForPractice(practiceId);
}

export function writeDashboards(practiceId: string, list: SetupDashboard[]) {
  try {
    window.sessionStorage.setItem(key(practiceId), JSON.stringify(list));
  } catch {
    /* storage full or blocked: edits just won't survive navigation */
  }
}

/** Turns the builder's form data into the list entry the dashboards page shows. */
export function dashboardFromForm(base: SetupDashboard | null, data: any, practiceId: string, editor: string): SetupDashboard {
  return {
    ...(base || { id: `new-${Date.now()}`, active: true, usedBy: 0, practiceId, details: [] }),
    name: data.name,
    description: data.description,
    userRole: data.userRole,
    subRole: data.subRole || null,
    customSubRole: data.customSubRole || null,
    boardIds: data.selectedBoards,
    widgets: data.widgetsConfig?.widgets?.length || 0,
    updated: '2026-12-02',
    updatedBy: editor,
    details: data.selectedBoards.map((id: string) => ({
      boardId: id,
      visible: (data.boardConfigs[id] || []).length,
      editable: (data.editableColumns[id] || []).length,
      filtered: !!data.boardFilters[id] && data.boardFilters[id].filterType !== 'none',
    })),
  } as SetupDashboard;
}

/* Law firm template: the builder data plus its change history. */
const TEMPLATE_KEY = 'cm.preview.lawFirmTemplate';
export type TemplateState = { data: any; history: { at: string; by: string; change: string }[] };

export function readTemplate(fallback: () => TemplateState): TemplateState {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.sessionStorage.getItem(TEMPLATE_KEY);
      if (raw) return JSON.parse(raw) as TemplateState;
    } catch {
      /* use the sample template */
    }
  }
  return fallback();
}

export function writeTemplate(state: TemplateState) {
  try {
    window.sessionStorage.setItem(TEMPLATE_KEY, JSON.stringify(state));
  } catch {
    /* edits just won't survive navigation */
  }
}

/* Custom reports per practice. */
const reportsKey = (practiceId: string) => `cm.preview.reports.${practiceId}`;

export function readReports<T>(practiceId: string, fallback: () => T[]): T[] {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.sessionStorage.getItem(reportsKey(practiceId));
      if (raw) return JSON.parse(raw) as T[];
    } catch {
      /* use the sample reports */
    }
  }
  return fallback();
}

export function writeReports<T>(practiceId: string, list: T[]) {
  try {
    window.sessionStorage.setItem(reportsKey(practiceId), JSON.stringify(list));
  } catch {
    /* edits just won't survive navigation */
  }
}
