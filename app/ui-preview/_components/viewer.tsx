'use client';

import * as React from 'react';
import { ROLE_PERSON, type PreviewRole } from '../_mock/data';

/* The signed-in person when the new UI runs against the AWS database (PREVIEW_DATA=postgres).
   null = mock/demo mode: pages use the sample data and the "Viewing as" role switcher. */
export interface LiveViewer {
  kind: 'admin' | 'practice' | 'internal' | 'external' | 'attorney';
  id: string;
  name: string;
  email: string;
  role: string;
  clientId: string | null;
  companyId: string | null;
  /** Boards this person can open, in sidebar order (live mode). */
  boards?: { slug: string; name: string }[];
}

const Ctx = React.createContext<LiveViewer | null>(null);

export function ViewerProvider({ viewer, children }: { viewer: LiveViewer | null; children: React.ReactNode }) {
  return <Ctx.Provider value={viewer}>{children}</Ctx.Provider>;
}

export const useViewer = () => React.useContext(Ctx);

export async function signOut() {
  await fetch('/api/preview-data/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
  window.location.assign('/ui-preview/auth/signin');
}

/** Who to show as "you": the signed-in person in live mode, the sample person otherwise. */
export function usePerson(role: string): { name: string; email: string } {
  const v = useViewer();
  return v ? { name: v.name, email: v.email } : ROLE_PERSON[role as PreviewRole];
}
