'use client';

// Tiny shared store for the current user's navigation. The sidebar publishes the
// items it renders (already role- and permission-filtered); the command palette
// reads them, so the palette never offers a page the sidebar would hide.

import { useSyncExternalStore } from 'react';

export interface NavEntry {
  name: string;
  href: string;
  group?: string;
}

let entries: NavEntry[] = [];
const listeners = new Set<() => void>();

export function publishNav(next: NavEntry[]) {
  const same =
    next.length === entries.length &&
    next.every((e, i) => e.href === entries[i].href && e.name === entries[i].name && e.group === entries[i].group);
  if (same) return;
  entries = next;
  listeners.forEach(l => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useNavEntries(): NavEntry[] {
  return useSyncExternalStore(subscribe, () => entries, () => entries);
}

// Sidebar collapsed state survives page changes (each page mounts its own sidebar).
const COLLAPSE_KEY = 'cm.sidebar.collapsed';
export function readSidebarCollapsed(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(COLLAPSE_KEY) === '1';
  } catch {
    return false;
  }
}
export function writeSidebarCollapsed(v: boolean) {
  try {
    window.localStorage.setItem(COLLAPSE_KEY, v ? '1' : '0');
  } catch {
    /* storage unavailable */
  }
}
