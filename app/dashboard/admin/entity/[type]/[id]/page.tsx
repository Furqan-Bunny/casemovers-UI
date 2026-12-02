'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { useAdminAllUsers } from '@/hooks/use-admin-all-users';
import { EntityDetailsView, type DetailsEntity } from '@/components/admin/entity-details-view';
import { CompanyInviteUserDialog } from '@/components/admin/company-invite-user-dialog';
import { CompanyAdminPanel } from '@/components/admin/company-admin-panel';

import { Loader } from '@/components/ui/loader';
type EntityType = 'company' | 'external' | 'internal' | 'attorney';

export default function AdminEntityDetailsPage() {
  const router = useRouter();
  const params = useParams();
  const type = String(params.type || '') as EntityType;
  const id = String(params.id || '');

  const {
    externalUsers,
    internalUsers,
    companies,
    attorneys,
    fetchAllExternalUsers,
    fetchAllInternalUsers,
    fetchAllExternalCompanies,
    fetchAllAttorneys,
  } = useAdminAllUsers();

  const [fetching, setFetching] = useState(true);

  // Load exactly the data each entity type needs (same sources the users
  // directory uses, so the rendered details match the modal precisely).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setFetching(true);
      try {
        if (type === 'company') {
          await Promise.all([fetchAllExternalCompanies(), fetchAllExternalUsers(), fetchAllAttorneys()]);
        } else if (type === 'external') {
          await fetchAllExternalUsers();
        } else if (type === 'internal') {
          await fetchAllInternalUsers();
        } else if (type === 'attorney') {
          await fetchAllAttorneys();
        }
      } finally {
        if (!cancelled) setFetching(false);
      }
    })();
    return () => { cancelled = true; };
  }, [type, fetchAllExternalCompanies, fetchAllExternalUsers, fetchAllInternalUsers, fetchAllAttorneys]);

  const entity: DetailsEntity | null = useMemo(() => {
    if (type === 'company') {
      const company = companies.find((c: any) => c.id === id || c.companyId === id);
      if (!company) return null;
      // A company's members are its external users (matched by companyId). Internal
      // users belong to medical practices and have no company link, so they are not
      // treated as company members here.
      const externalMembers = externalUsers.filter((u: any) => u.companyId && u.companyId === company.companyId);
      // Attorneys live in their own collection but belong to a law-firm company — match by the
      // company link (lawFirmId, or companyId for older records) so they appear under its Users tab.
      const attorneyMembers = attorneys.filter((a: any) =>
        (a.lawFirmId && a.lawFirmId === company.companyId) || (a.companyId && a.companyId === company.companyId));
      return { kind: 'company', company, externalMembers, internalMembers: [], attorneyMembers };
    }
    if (type === 'external') {
      const user = externalUsers.find((u: any) => u.id === id);
      return user ? { kind: 'user', user, userType: 'external' } : null;
    }
    if (type === 'internal') {
      const user = internalUsers.find((u: any) => u.id === id);
      return user ? { kind: 'user', user, userType: 'internal' } : null;
    }
    if (type === 'attorney') {
      const user = attorneys.find((u: any) => u.id === id);
      return user ? { kind: 'user', user, userType: 'attorney' } : null;
    }
    return null;
  }, [type, id, companies, externalUsers, internalUsers, attorneys]);

  return (
    <div className="p-6">
      <button
        type="button"
        onClick={() => router.push('/dashboard/admin/users')}
        className="inline-flex items-center gap-1.5 text-sm text-gray-600 hover:text-indigo-600 mb-4"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Users
      </button>

      {fetching ? (
        <div className="flex items-center justify-center py-20 text-gray-500">
          <Loader className="h-6 w-6 mr-2" /> Loading details…
        </div>
      ) : entity ? (
        <EntityDetailsView
          entity={entity}
          onUserChanged={() => {
            // Refetch the source list backing this entity so row actions
            // (revoke / delete / resend / 2FA) reflect immediately.
            if (type === 'company') { fetchAllExternalUsers(); fetchAllAttorneys(); }
            else if (type === 'external') fetchAllExternalUsers();
            else if (type === 'internal') fetchAllInternalUsers();
            else if (type === 'attorney') fetchAllAttorneys();
          }}
          headerAction={entity.kind === 'company'
            ? <CompanyInviteUserDialog company={entity.company} onInvited={() => { fetchAllExternalUsers(); fetchAllAttorneys(); }} />
            : undefined}
          companyPanel={entity.kind === 'company'
            ? <CompanyAdminPanel
                company={entity.company}
                members={entity.externalMembers}
                onChanged={() => { fetchAllExternalCompanies(); fetchAllExternalUsers(); }}
              />
            : undefined}
        />
      ) : (
        <div className="bg-white rounded-lg border shadow-sm p-10 text-center">
          <p className="text-gray-700 font-medium">This record could not be found.</p>
          <p className="text-sm text-gray-500 mt-1">It may have been removed, or the link is no longer valid.</p>
        </div>
      )}
    </div>
  );
}
