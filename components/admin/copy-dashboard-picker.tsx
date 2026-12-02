'use client';

import { useEffect, useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Search, Copy, User as UserIcon } from 'lucide-react';

import { Loader } from '@/components/ui/loader';
interface PickUser {
  id: string;
  name: string;
  email: string;
  role: string;
  clientName?: string;
  hasCustomDashboard?: boolean;
  userType: 'external' | 'internal' | 'company' | 'attorney';
}

interface CopyDashboardPickerProps {
  /** List endpoint for external users (returns { externalUsers: [] }). */
  externalUsersUrl: string;
  /** List endpoint for internal users (returns { internalUsers: [] }). */
  internalUsersUrl: string;
  /**
   * Optional list endpoint for external companies / company admins
   * (returns { companies: [] }). Company-admin dashboards live on the
   * externalCompanies doc, not on any externalUsers record — without this
   * they never appear in the picker. Omit on portals that have no companies.
   */
  companiesUrl?: string;
  /**
   * Optional list endpoint for attorneys (returns { attorneys: [] }).
   * Attorney dashboards live on the attorneys doc; omit on portals with no attorneys.
   */
  attorneysUrl?: string;
  /** Build the single-user GET url (returns { user, defaultConfig }). */
  buildUserConfigUrl: (id: string, userType: string) => string;
  /** The user being edited — excluded from the source list. */
  excludeUserId?: string;
  /**
   * Client name(s) the target user (being edited) belongs to. If a picked source
   * user's client isn't among these, a SOFT cross-client warning is shown — the copy
   * is still allowed ("Copy Anyway"), but the admin is told the copied boards belong to
   * a different client and likely won't load data.
   */
  targetClientNames?: string[];
  /**
   * Optional: returns extra request headers (e.g. Firebase Bearer token + CSRF) merged
   * into every fetch. Needed for the medical API which is token-authenticated; the admin
   * API works with the session cookie so this can be omitted there.
   */
  getAuthHeaders?: () => Promise<Record<string, string>> | Record<string, string>;
  /**
   * Called with the RESOLVED effective config (source's custom config if enabled,
   * else their role-based default), the source user's name, and the source user's
   * id + type. The id/type let the parent link the copy to its source so later edits
   * can be synced to everyone who shares this dashboard.
   */
  onCopied: (config: any, sourceName: string, source: { id: string; userType: string }) => void;
}

/**
 * Lets an admin copy another user's dashboard configuration onto the user being edited.
 * Lists external + internal users, resolves the picked user's EFFECTIVE dashboard
 * (custom if enabled, otherwise role-based default), and hands it to the parent as a
 * one-time editable copy. No backend changes — reuses existing list + single-user GETs.
 */
export function CopyDashboardPicker({
  externalUsersUrl,
  internalUsersUrl,
  companiesUrl,
  attorneysUrl,
  buildUserConfigUrl,
  excludeUserId,
  targetClientNames,
  getAuthHeaders,
  onCopied,
}: CopyDashboardPickerProps) {
  const [users, setUsers] = useState<PickUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<PickUser | null>(null);
  const [copying, setCopying] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const headers = getAuthHeaders ? await getAuthHeaders() : {};
        const [extRes, intRes, compRes, attRes] = await Promise.all([
          fetch(externalUsersUrl, { credentials: 'include', headers }).then((r) => (r.ok ? r.json() : { externalUsers: [] })).catch(() => ({ externalUsers: [] })),
          fetch(internalUsersUrl, { credentials: 'include', headers }).then((r) => (r.ok ? r.json() : { internalUsers: [] })).catch(() => ({ internalUsers: [] })),
          companiesUrl
            ? fetch(companiesUrl, { credentials: 'include', headers }).then((r) => (r.ok ? r.json() : { companies: [] })).catch(() => ({ companies: [] }))
            : Promise.resolve({ companies: [] }),
          attorneysUrl
            ? fetch(attorneysUrl, { credentials: 'include', headers }).then((r) => (r.ok ? r.json() : { attorneys: [] })).catch(() => ({ attorneys: [] }))
            : Promise.resolve({ attorneys: [] }),
        ]);
        const mapUser = (u: any, userType: 'external' | 'internal'): PickUser => ({
          id: u.id,
          name: u.name || u.email || 'Unknown',
          email: u.email || '',
          role: u.role || userType,
          clientName: u.clientName,
          hasCustomDashboard: !!u.hasCustomDashboard,
          userType,
        });
        // Companies come from externalCompanies (different shape: companyName/adminEmail)
        // and always resolve as the 'company_admin' role.
        const mapCompany = (c: any): PickUser => ({
          id: c.id,
          name: c.companyName || c.adminName || c.adminEmail || 'Unknown Company',
          email: c.adminEmail || '',
          role: 'company_admin',
          clientName: c.clientName,
          hasCustomDashboard: !!c.hasCustomDashboard,
          userType: 'company',
        });
        const ext = (extRes.externalUsers || []).map((u: any) => mapUser(u, 'external'));
        const int = (intRes.internalUsers || []).map((u: any) => mapUser(u, 'internal'));
        const comp = (compRes.companies || []).map((c: any) => mapCompany(c));
        const att = (attRes.attorneys || []).map((a: any): PickUser => ({
          id: a.id,
          name: a.name || a.email || 'Unknown Attorney',
          email: a.email || '',
          role: a.role || 'attorney',
          clientName: a.clientName || a.lawFirmName,
          hasCustomDashboard: !!a.hasCustomDashboard,
          userType: 'attorney',
        }));
        const all = [...ext, ...int, ...comp, ...att]
          .filter((u: PickUser) => u.id && u.id !== excludeUserId)
          .sort((a: PickUser, b: PickUser) => a.name.localeCompare(b.name));
        if (!cancelled) setUsers(all);
      } catch {
        if (!cancelled) setError('Failed to load users');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [externalUsersUrl, internalUsersUrl, companiesUrl, attorneysUrl, excludeUserId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.clientName || '').toLowerCase().includes(q) ||
        (u.role || '').toLowerCase().includes(q)
    );
  }, [users, search]);

  // Soft cross-client detection: the picked source belongs to a client the target
  // user isn't part of. Copy is still allowed, but we warn that the boards (tied to the
  // source client's Monday account) will likely show no data on the target.
  const targetClientSet = useMemo(
    () => new Set((targetClientNames || []).map((n) => n.trim().toLowerCase()).filter(Boolean)),
    [targetClientNames]
  );
  const crossClient = !!(
    selected &&
    selected.clientName &&
    targetClientSet.size > 0 &&
    !targetClientSet.has(selected.clientName.trim().toLowerCase())
  );

  const handleCopy = async () => {
    if (!selected) return;
    setCopying(true);
    setError(null);
    try {
      const headers = getAuthHeaders ? await getAuthHeaders() : {};
      const res = await fetch(buildUserConfigUrl(selected.id, selected.userType), { credentials: 'include', headers });
      if (!res.ok) throw new Error('Failed to load that user');
      const data = await res.json();
      let custom = data?.user?.customDashboardConfig;
      if (custom?.templateId) {
        // A company linked to a shared template: copy the template's dashboard, not the link.
        const tRes = await fetch(buildUserConfigUrl(String(custom.templateId), 'template'), { credentials: 'include', headers });
        custom = tRes.ok ? (await tRes.json())?.user?.customDashboardConfig : null;
      }
      const cfg = custom?.enabled ? custom : data?.defaultConfig || null;
      const boardCount = cfg?.boards?.length || 0;
      const widgetCount = cfg?.widgetsConfig?.widgets?.length || 0;
      if (!cfg || (boardCount === 0 && widgetCount === 0)) {
        setError(`${selected.name} has no dashboard configuration to copy.`);
        setCopying(false);
        return;
      }
      onCopied(cfg, selected.name, { id: selected.id, userType: selected.userType });
    } catch (e: any) {
      setError(e.message || 'Failed to copy configuration');
    } finally {
      setCopying(false);
    }
  };

  return (
    <div className="mt-4 border rounded-lg p-4 bg-gray-50/60">
      <p className="text-sm text-gray-600 mb-3">
        Pick a user to copy their dashboard from. Their configuration will be loaded into the
        custom editor below so you can review and adjust before saving.
      </p>

      <div className="relative mb-3">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
        <Input
          placeholder="Search by name, email, company, or role…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-10"
        />
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-8 text-gray-500">
          <Loader className="h-5 w-5 mr-2" /> Loading users…
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-8 text-sm text-gray-500">No users found</div>
      ) : (
        <div className="max-h-64 overflow-y-auto border rounded-md bg-white divide-y">
          {filtered.map((u) => {
            const isSel = selected?.id === u.id && selected?.userType === u.userType;
            return (
              <button
                key={`${u.userType}-${u.id}`}
                type="button"
                onClick={() => setSelected(u)}
                className={`w-full text-left px-3 py-2.5 flex items-center gap-3 hover:bg-blue-50 transition-colors ${isSel ? 'bg-blue-50 ring-1 ring-blue-300' : ''}`}
              >
                <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
                  <UserIcon className="h-4 w-4 text-gray-500" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium truncate">{u.name}</span>
                    <Badge variant="outline" className="text-[10px] capitalize shrink-0">{(u.role || '').replace(/_/g, ' ')}</Badge>
                    {u.hasCustomDashboard ? (
                      <Badge className="text-[10px] bg-purple-100 text-purple-700 shrink-0">Custom</Badge>
                    ) : (
                      <Badge variant="secondary" className="text-[10px] shrink-0">Default</Badge>
                    )}
                  </div>
                  <div className="text-xs text-gray-500 truncate">
                    {u.email}{u.clientName ? ` • ${u.clientName}` : ''}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {error && <p className="text-sm text-red-600 mt-3">{error}</p>}

      {crossClient && (
        <div className="mt-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
          ⚠️ <strong>{selected?.name}</strong> is linked to <strong>{selected?.clientName}</strong>, a different client.
          Its dashboard boards belong to that client’s Monday account, so after copying they will most likely show
          <strong> no data</strong> for this user.
        </div>
      )}

      <div className="flex items-center justify-between mt-4">
        <span className="text-xs text-gray-500">
          {selected ? `Selected: ${selected.name}` : 'No user selected'}
        </span>
        <Button
          onClick={handleCopy}
          disabled={!selected || copying}
          size="sm"
          variant={crossClient ? 'outline' : 'default'}
          className={crossClient ? 'border-amber-400 text-amber-800 hover:bg-amber-100' : ''}
        >
          {copying ? <Loader className="h-4 w-4 mr-2" /> : <Copy className="h-4 w-4 mr-2" />}
          {crossClient ? 'Copy Anyway' : 'Copy Configuration'}
        </Button>
      </div>
    </div>
  );
}
