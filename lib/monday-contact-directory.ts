import { adminDb } from '@/lib/firebase-admin';
import { decryptApiKey } from '@/lib/decrypt-api-key';
import { getPracticeWorkspaceId, resolveDirectoryBoard } from '@/lib/monday-directory-boards';

// Company-scoped Monday Contact Directory resolution, shared by the company-admin
// and admin "Add User" flows. Contacts are filtered to the given company (via the
// practice's Company Directory board relation), so only that company's people are
// offered — never every contact on a shared practice board.

export interface ContactOccurrence {
  clientId: string;
  clientName: string;
  boardId: string | null;
  mondayItemId: string;
  portalIdColumnId: string | null;
}

export interface DirectoryContact {
  mondayItemId: string;
  contactName: string;
  email: string;
  phone: string;
  role: string;
  company: string;
  contactType: string;
  portalId: string;
  clientId: string;
  clientName: string;
  boardId: string | null;
  portalIdColumnId: string | null;
  occurrences: ContactOccurrence[];
}

// Fetch ALL items from a board, following Monday's cursor pagination (500 per page).
async function fetchAllBoardItems(
  apiKey: string,
  boardId: string | number,
  columnValuesFragment: string,
  apiVersion: string
): Promise<{ columns: any[]; items: any[] }> {
  const items: any[] = [];
  const initialQuery = `
    query {
      boards(ids: [${boardId}]) {
        columns { id title type }
        items_page(limit: 500) {
          cursor
          items { id name column_values { ${columnValuesFragment} } }
        }
      }
    }
  `;
  const res = await fetch('https://api.monday.com/v2', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': apiKey, 'API-Version': apiVersion },
    body: JSON.stringify({ query: initialQuery }),
  });
  const data = await res.json();
  if (data.errors) throw new Error(data.errors[0]?.message || 'Monday items query failed');

  const board = data.data?.boards?.[0];
  const columns = board?.columns || [];
  const firstPage = board?.items_page;
  if (!firstPage) return { columns, items };
  items.push(...(firstPage.items || []));

  let cursor: string | null = firstPage.cursor || null;
  let guard = 0;
  while (cursor && guard < 50) {
    guard++;
    const nextQuery = `
      query {
        next_items_page(limit: 500, cursor: "${cursor}") {
          cursor
          items { id name column_values { ${columnValuesFragment} } }
        }
      }
    `;
    const nextRes = await fetch('https://api.monday.com/v2', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': apiKey, 'API-Version': apiVersion },
      body: JSON.stringify({ query: nextQuery }),
    });
    const nextData = await nextRes.json();
    if (nextData.errors) break;
    const np = nextData.data?.next_items_page;
    if (!np) break;
    items.push(...(np.items || []));
    cursor = np.cursor || null;
  }

  return { columns, items };
}

// Fetch + filter the Contact Directory contacts for ONE client (practice), scoped
// to the company. Returns null when the client can't be read (skipped in merge).
async function fetchClientContacts(
  clientId: string,
  fallbackClientName: string,
  companyCaseMoversPortalId: string,
  companyName: string
): Promise<{ clientId: string; clientName: string; boardId: string | null; portalIdColumnId: string | null; contacts: any[] } | null> {
  try {
    const clientDoc = await adminDb.collection('clients').doc(clientId).get();
    if (!clientDoc.exists) return null;

    const clientData = clientDoc.data();
    const clientName = clientData?.practiceName || clientData?.clientName || clientData?.name || fallbackClientName;
    const mondayConfig = clientData?.mondayConfig;
    if (!mondayConfig?.apiKey) return null;

    let apiKey: string;
    try {
      apiKey = decryptApiKey(mondayConfig.apiKey);
    } catch {
      return null;
    }

    const practiceWorkspaceId = await getPracticeWorkspaceId(apiKey, mondayConfig);
    const contactDirectoryBoard = await resolveDirectoryBoard(apiKey, 'contact', practiceWorkspaceId);
    if (!contactDirectoryBoard) {
      return { clientId, clientName, boardId: null, portalIdColumnId: null, contacts: [] };
    }

    // Find THIS company's item in this practice's Company Directory.
    let companyMondayItemId: string | null = null;
    let companyDirectoryResolved = false;
    if (companyCaseMoversPortalId || companyName) {
      const companyDirectoryBoard = await resolveDirectoryBoard(apiKey, 'company', practiceWorkspaceId);
      if (companyDirectoryBoard) {
        companyDirectoryResolved = true;
        try {
          const { columns: compColumns, items: compItems } = await fetchAllBoardItems(
            apiKey, companyDirectoryBoard.id, 'id text', '2024-01'
          );
          const compPortalIdCol = compColumns.find((col: any) => {
            const title = col.title.toLowerCase().replace(/[_\-\s]/g, '');
            return title.includes('casemoversportalid') || title.includes('portalid') || title.includes('caseportal');
          });
          if (compPortalIdCol && companyCaseMoversPortalId) {
            for (const item of compItems) {
              const portalCol = item.column_values.find((cv: any) => cv.id === compPortalIdCol.id);
              if ((portalCol?.text || '').trim() === companyCaseMoversPortalId.trim()) {
                companyMondayItemId = item.id;
                break;
              }
            }
          }
          if (!companyMondayItemId && companyName) {
            const target = companyName.trim().toLowerCase();
            const byName = compItems.find((it: any) => String(it.name || '').trim().toLowerCase() === target);
            if (byName) companyMondayItemId = byName.id;
          }
        } catch (e) {
          console.error(`[contact-directory] company-directory lookup failed for client ${clientId}:`, e);
        }
      }
    }

    let columns: any[] = [];
    let items: any[] = [];
    try {
      const result = await fetchAllBoardItems(
        apiKey,
        contactDirectoryBoard.id,
        'id text value type ... on BoardRelationValue { display_value linked_item_ids }',
        '2024-10'
      );
      columns = result.columns;
      items = result.items;
    } catch (e) {
      console.error(`[contact-directory] items error for client ${clientId}:`, e);
      return { clientId, clientName, boardId: contactDirectoryBoard.id, portalIdColumnId: null, contacts: [] };
    }

    const portalIdColumn = columns.find((col: any) => {
      const title = col.title.toLowerCase().replace(/[_\-\s]/g, '');
      return title.includes('casemoversportalid') || title.includes('portalid') || title.includes('caseportal') ||
        col.title.toLowerCase() === 'portal id' || col.title.toLowerCase() === 'casemover id';
    });
    const emailColumn = columns.find((col: any) => col.title.toLowerCase().includes('email') && col.type === 'email')
      || columns.find((col: any) => col.title.toLowerCase().includes('email'));
    const phoneColumn = columns.find((col: any) => col.title.toLowerCase().includes('phone') || col.title.toLowerCase().includes('mobile'));
    const roleColumn = columns.find((col: any) => col.title.toLowerCase().includes('role') || col.title.toLowerCase().includes('title') || col.title.toLowerCase().includes('position'));
    const companyColumn = columns.find((col: any) => col.title.toLowerCase().includes('company') || col.title.toLowerCase().includes('organization'));
    const typeColumn = columns.find((col: any) => {
      const title = col.title.toLowerCase().replace(/[_\-\s]/g, '');
      return title === 'type' || title === 'usertype' || title === 'contacttype' || title === 'category';
    });
    const companyRelationColumn = columns.find((col: any) => col.type === 'board_relation' && col.title.toLowerCase().includes('company'));

    const contacts = items.map((item: any) => {
      const getColumnValue = (columnId: string | undefined) => {
        if (!columnId) return '';
        const col = item.column_values.find((cv: any) => cv.id === columnId);
        if (col?.type === 'email' && col?.value) {
          try { return JSON.parse(col.value).email || col.text || ''; } catch { return col.text || ''; }
        }
        if (col?.type === 'phone' && col?.value) {
          try { return JSON.parse(col.value).phone || col.text || ''; } catch { return col.text || ''; }
        }
        return col?.text || '';
      };

      let linkedCompanyItemIds: string[] = [];
      if (companyRelationColumn) {
        const relCol = item.column_values.find((cv: any) => cv.id === companyRelationColumn.id);
        if (relCol?.linked_item_ids && Array.isArray(relCol.linked_item_ids)) {
          linkedCompanyItemIds = relCol.linked_item_ids.map((id: any) => String(id));
        }
        if (linkedCompanyItemIds.length === 0 && relCol?.value) {
          try {
            const parsed = JSON.parse(relCol.value);
            linkedCompanyItemIds = (parsed.linkedPulseIds || []).map((lp: any) => String(lp.linkedPulseId));
          } catch { /* ignore */ }
        }
      }

      return {
        mondayItemId: item.id,
        contactName: item.name,
        email: getColumnValue(emailColumn?.id),
        phone: getColumnValue(phoneColumn?.id),
        role: getColumnValue(roleColumn?.id),
        company: getColumnValue(companyColumn?.id),
        contactType: getColumnValue(typeColumn?.id),
        portalId: getColumnValue(portalIdColumn?.id),
        linkedCompanyItemIds,
        clientId,
        clientName,
        boardId: contactDirectoryBoard.id,
        portalIdColumnId: portalIdColumn?.id || null,
      };
    });

    // Only this company's contacts (matched via the company's Company-Directory item).
    let filteredContacts: any[];
    if (companyMondayItemId) {
      filteredContacts = contacts.filter((c: any) => c.linkedCompanyItemIds.includes(companyMondayItemId));
    } else if (companyDirectoryResolved) {
      filteredContacts = [];
    } else {
      filteredContacts = contacts;
    }

    return { clientId, clientName, boardId: contactDirectoryBoard.id, portalIdColumnId: portalIdColumn?.id || null, contacts: filteredContacts };
  } catch (err) {
    console.error(`[contact-directory] client ${clientId} fetch failed:`, err);
    return null;
  }
}

/**
 * Resolve the merged, company-scoped Contact Directory for a company across all its
 * linked practices. Returns picker-ready contacts (one entry per person, with every
 * practice occurrence) plus board info for backward compatibility.
 */
const MONDAY_HEADERS_JSON = (apiKey: string) => ({
  'Content-Type': 'application/json',
  'Authorization': apiKey,
  'API-Version': '2024-01',
});

/**
 * Create a NEW contact item in a client's Monday Contact Directory board, linked to
 * the given external company. Used when a user is invited "manually" (not picked from
 * the directory) so they get a proper Contact Directory entry — with email, the new
 * CaseMoversPortalID, and the company relation set. If a contact with the same email
 * already exists on the board it is updated instead (reused: true), so re-inviting
 * someone doesn't duplicate their contact. Best-effort: returns { ok:false }
 * with a reason instead of throwing, so a Monday hiccup never blocks the invite.
 */
export async function createCompanyContactItem(opts: {
  clientId: string;
  name: string;
  email: string;
  caseMoversPortalId: string;
  companyCaseMoversPortalId: string;
  companyName: string;
}): Promise<{ ok: boolean; itemId?: string; boardId?: string; clientId: string; reason?: string; reused?: boolean }> {
  const { clientId, name, email, caseMoversPortalId, companyCaseMoversPortalId, companyName } = opts;
  try {
    const clientDoc = await adminDb.collection('clients').doc(clientId).get();
    if (!clientDoc.exists) return { ok: false, clientId, reason: 'client_not_found' };
    const mondayConfig = clientDoc.data()?.mondayConfig;
    if (!mondayConfig?.apiKey) return { ok: false, clientId, reason: 'no_api_key' };
    let apiKey: string;
    try { apiKey = decryptApiKey(mondayConfig.apiKey); } catch { return { ok: false, clientId, reason: 'decrypt_failed' }; }

    const workspaceId = await getPracticeWorkspaceId(apiKey, mondayConfig);
    const contactBoard = await resolveDirectoryBoard(apiKey, 'contact', workspaceId);
    if (!contactBoard) return { ok: false, clientId, reason: 'no_contact_board' };

    // Contact board columns — find email / portal-id / company-relation columns.
    const colRes = await fetch('https://api.monday.com/v2', {
      method: 'POST', headers: MONDAY_HEADERS_JSON(apiKey),
      body: JSON.stringify({ query: `query { boards(ids: [${contactBoard.id}]) { columns { id title type } } }` }),
    });
    const colData = await colRes.json();
    const columns: any[] = colData?.data?.boards?.[0]?.columns || [];
    const emailColumn = columns.find((c) => c.type === 'email' && c.title.toLowerCase().includes('email'))
      || columns.find((c) => c.title.toLowerCase().includes('email'));
    const portalIdColumn = columns.find((c) => {
      const t = c.title.toLowerCase().replace(/[_\-\s]/g, '');
      return t.includes('casemoversportalid') || t.includes('portalid') || t.includes('caseportal');
    });
    const companyRelationColumn = columns.find((c) => c.type === 'board_relation' && c.title.toLowerCase().includes('company'));

    // Resolve the company's item in this practice's Company Directory (to set the relation).
    let companyItemId: string | null = null;
    if (companyRelationColumn) {
      const companyBoard = await resolveDirectoryBoard(apiKey, 'company', workspaceId);
      if (companyBoard) {
        const { columns: compCols, items: compItems } = await fetchAllBoardItems(apiKey, companyBoard.id, 'id text', '2024-01');
        const compPortalCol = compCols.find((col: any) => {
          const t = col.title.toLowerCase().replace(/[_\-\s]/g, '');
          return t.includes('casemoversportalid') || t.includes('portalid') || t.includes('caseportal');
        });
        if (compPortalCol && companyCaseMoversPortalId) {
          for (const it of compItems) {
            const pc = it.column_values.find((cv: any) => cv.id === compPortalCol.id);
            if ((pc?.text || '').trim() === companyCaseMoversPortalId.trim()) { companyItemId = it.id; break; }
          }
        }
        if (!companyItemId && companyName) {
          const target = companyName.trim().toLowerCase();
          const byName = compItems.find((it: any) => String(it.name || '').trim().toLowerCase() === target);
          if (byName) companyItemId = byName.id;
        }
      }
    }

    // Reuse an existing contact with this email instead of creating a duplicate — e.g. a
    // re-invited user whose old contact (maybe with a stale portal ID) is still on the board.
    // A lookup failure falls through to creating a new item, as before.
    if (emailColumn) {
      let matches: any[] = [];
      try {
        const target = email.trim().toLowerCase();
        const { items: contactItems } = await fetchAllBoardItems(
          apiKey, contactBoard.id, 'id text value ... on BoardRelationValue { linked_item_ids }', '2024-10'
        );
        matches = contactItems.filter((it: any) => {
          const cv = it.column_values.find((c: any) => c.id === emailColumn.id);
          let v = cv?.text || '';
          if (cv?.value) {
            try {
              const p = JSON.parse(cv.value);
              if (p && typeof p.email === 'string') v = p.email;
            } catch { /* keep text */ }
          }
          return String(v).trim().toLowerCase() === target;
        });
      } catch (e) {
        console.error(`[contact-create] existing-contact lookup failed for client ${clientId}:`, e);
      }

      if (matches.length > 0) {
        const linkedIds = (it: any): string[] => {
          const cv = companyRelationColumn ? it.column_values.find((c: any) => c.id === companyRelationColumn.id) : null;
          return Array.isArray(cv?.linked_item_ids) ? cv.linked_item_ids.map((x: any) => String(x)) : [];
        };
        const existing = (companyItemId && matches.find((it: any) => linkedIds(it).includes(companyItemId!))) || matches[0];
        const boardId = String(contactBoard.id);

        // Never take over a portal ID that still belongs to a live user.
        const currentPortalId = portalIdColumn
          ? String(existing.column_values.find((c: any) => c.id === portalIdColumn.id)?.text || '').trim()
          : '';
        if (currentPortalId && currentPortalId !== caseMoversPortalId) {
          const [checked] = await clearStaleContactPortalIds([{ portalId: currentPortalId }]);
          if (checked.portalId) {
            return { ok: false, itemId: String(existing.id), boardId, clientId, reason: 'portal_id_in_use' };
          }
        }

        const updates: Record<string, any> = {};
        if (portalIdColumn) updates[portalIdColumn.id] = caseMoversPortalId;
        if (companyRelationColumn && companyItemId) {
          const current = linkedIds(existing);
          if (!current.includes(companyItemId)) updates[companyRelationColumn.id] = { item_ids: [...current, companyItemId].map(Number) };
        }
        if (Object.keys(updates).length > 0) {
          const updMut = `mutation { change_multiple_column_values(board_id: ${boardId}, item_id: ${existing.id}, column_values: ${JSON.stringify(JSON.stringify(updates))}) { id } }`;
          const updRes = await fetch('https://api.monday.com/v2', {
            method: 'POST', headers: MONDAY_HEADERS_JSON(apiKey), body: JSON.stringify({ query: updMut }),
          });
          const updData = await updRes.json();
          if (updData.errors) {
            console.error(`[contact-create] update of existing contact failed for client ${clientId}:`, updData.errors);
            return { ok: false, itemId: String(existing.id), boardId, clientId, reason: 'update_failed' };
          }
        }
        return { ok: true, itemId: String(existing.id), boardId, clientId, reused: true };
      }
    }

    // Build the new item's column values.
    const columnValues: Record<string, any> = {};
    if (emailColumn) columnValues[emailColumn.id] = { email, text: email };
    if (portalIdColumn) columnValues[portalIdColumn.id] = caseMoversPortalId;
    if (companyRelationColumn && companyItemId) columnValues[companyRelationColumn.id] = { item_ids: [Number(companyItemId)] };

    // Monday wants column_values + item_name as (escaped) string literals in the mutation.
    const nameLit = JSON.stringify(name);
    const cvLit = JSON.stringify(JSON.stringify(columnValues));
    const mut = `mutation { create_item(board_id: ${contactBoard.id}, item_name: ${nameLit}, column_values: ${cvLit}) { id } }`;
    const createRes = await fetch('https://api.monday.com/v2', {
      method: 'POST', headers: MONDAY_HEADERS_JSON(apiKey), body: JSON.stringify({ query: mut }),
    });
    const createData = await createRes.json();
    if (createData.errors) {
      console.error(`[contact-create] create_item failed for client ${clientId}:`, createData.errors);
      return { ok: false, clientId, reason: 'create_failed' };
    }
    const itemId = createData?.data?.create_item?.id || undefined;
    return { ok: true, itemId, boardId: String(contactBoard.id), clientId };
  } catch (err) {
    console.error(`[contact-create] error for client ${clientId}:`, err);
    return { ok: false, clientId, reason: 'error' };
  }
}

// Collections whose records own a portal ID stamped on a Contact Directory item.
const CONTACT_PORTAL_ID_COLLECTIONS = ['externalUsers', 'attorneys', 'internalUsers'];

/**
 * Blank out portal IDs that no longer belong to a live portal user, so the contact can be
 * invited again. A user deleted before the delete flows cleared Monday (CAS-648) left its
 * ID behind, and the pickers then showed that person as "Already Invited" forever.
 * On a lookup error the IDs are kept (the contact stays blocked, as before).
 */
export async function clearStaleContactPortalIds<T extends { portalId?: string }>(contacts: T[]): Promise<T[]> {
  const ids = Array.from(new Set(
    contacts.map((c) => (c.portalId || '').trim()).filter(Boolean)
  ));
  if (ids.length === 0) return contacts;

  const liveIds = new Set<string>();
  try {
    for (let i = 0; i < ids.length; i += 30) {
      const chunk = ids.slice(i, i + 30);
      const snaps = await Promise.all(CONTACT_PORTAL_ID_COLLECTIONS.map((col) =>
        adminDb.collection(col).where('caseMoversPortalId', 'in', chunk).select('caseMoversPortalId').get()
      ));
      for (const snap of snaps) snap.docs.forEach((d) => liveIds.add(String(d.data().caseMoversPortalId)));
    }
  } catch (err) {
    console.error('[contact-directory] live portal ID lookup failed:', err);
    return contacts;
  }

  for (const c of contacts) {
    const id = (c.portalId || '').trim();
    if (id && !liveIds.has(id)) c.portalId = '';
  }
  return contacts;
}

export async function getCompanyContactDirectory(opts: {
  clients: { clientId: string; clientName: string }[];
  companyCaseMoversPortalId: string;
  companyName: string;
}): Promise<{ contacts: DirectoryContact[]; boardId: string | null; portalIdColumnId: string | null }> {
  const clients = (opts.clients || []).filter(c => c?.clientId);
  if (clients.length === 0) return { contacts: [], boardId: null, portalIdColumnId: null };

  const perClient = (await Promise.all(
    clients.map((c) => fetchClientContacts(c.clientId, c.clientName, opts.companyCaseMoversPortalId, opts.companyName))
  )).filter(Boolean) as NonNullable<Awaited<ReturnType<typeof fetchClientContacts>>>[];

  const rawContacts = await clearStaleContactPortalIds(perClient.flatMap((r) => r.contacts));

  // Collapse the same person (by email) across practices into one entry, keeping occurrences.
  const byEmail = new Map<string, any>();
  const contacts: any[] = [];
  for (const c of rawContacts) {
    const occ: ContactOccurrence = {
      clientId: c.clientId,
      clientName: c.clientName,
      boardId: c.boardId,
      mondayItemId: c.mondayItemId,
      portalIdColumnId: c.portalIdColumnId,
    };
    const key = String(c.email || '').trim().toLowerCase();
    if (!key) {
      contacts.push({ ...c, occurrences: [occ] });
      continue;
    }
    const existing = byEmail.get(key);
    if (existing) {
      existing.occurrences.push(occ);
      if ((!existing.portalId || !existing.portalId.trim()) && c.portalId) existing.portalId = c.portalId;
      if (!existing.phone && c.phone) existing.phone = c.phone;
      if (!existing.role && c.role) existing.role = c.role;
    } else {
      const entry = { ...c, occurrences: [occ] };
      byEmail.set(key, entry);
      contacts.push(entry);
    }
  }

  return {
    contacts: contacts as DirectoryContact[],
    boardId: perClient[0]?.boardId || null,
    portalIdColumnId: perClient[0]?.portalIdColumnId || null,
  };
}
