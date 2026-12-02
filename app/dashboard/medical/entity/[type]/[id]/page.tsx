'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Sidebar } from '@/components/dashboard/sidebar';
import { Header } from '@/components/dashboard/header';
import { useMedicalAllUsers } from '@/hooks/use-medical-all-users';
import { EntityDetailsView, type DetailsEntity } from '@/components/admin/entity-details-view';
import { CompanyInviteUserDialog, type InviteEndpoints } from '@/components/admin/company-invite-user-dialog';

import { Loader } from '@/components/ui/loader';
type EntityType = 'company' | 'external' | 'internal' | 'attorney';

// Medical-practice equivalents of the admin invite endpoints. External/attorney
// invites are scoped to the practice's own client via the medical session.
const MEDICAL_ENDPOINTS: InviteEndpoints = {
  contactDirectory: (companyId: string) => `/api/medical/companies/${encodeURIComponent(companyId)}/contact-directory`,
  inviteExternal: '/api/medical/external-users/invite',
  inviteAttorney: '/api/medical/attorneys',
};

export default function MedicalEntityDetailsPage() {
  const router = useRouter();
  const params = useParams();
  const type = String(params.type || '') as EntityType;
  const id = String(params.id || '');

  const {
    externalUsers,
    internalUsers,
    companies,
    attorneys,
    fetchExternalUsers,
    fetchInternalUsers,
    fetchCompanies,
    fetchAttorneys,
  } = useMedicalAllUsers();

  const [fetching, setFetching] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setFetching(true);
      try {
        if (type === 'company') await Promise.all([fetchCompanies(), fetchExternalUsers(), fetchAttorneys()]);
        else if (type === 'external') await fetchExternalUsers();
        else if (type === 'internal') await fetchInternalUsers();
        else if (type === 'attorney') await fetchAttorneys();
      } finally {
        if (!cancelled) setFetching(false);
      }
    })();
    return () => { cancelled = true; };
  }, [type, fetchCompanies, fetchExternalUsers, fetchInternalUsers, fetchAttorneys]);

  const entity: DetailsEntity | null = useMemo(() => {
    if (type === 'company') {
      const company = companies.find((c: any) => c.id === id || c.companyId === id);
      if (!company) return null;
      // A company's members are its external users; internal users belong to the
      // practice, not the company.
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
    <div className="min-h-screen bg-gray-50 flex">
      <Sidebar userRole="medical" />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />
        <main className="flex-1 p-6">
          <button
            type="button"
            onClick={() => router.push('/dashboard/medical/users')}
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
              activityEndpoint="/api/medical/activity-logs/entity"
              actionsVariant="medical"
              onUserChanged={() => {
                // Refetch the source list backing this entity so row actions
                // (revoke / delete / resend / 2FA) reflect immediately.
                if (type === 'company') { fetchExternalUsers(); fetchAttorneys(); }
                else if (type === 'external') fetchExternalUsers();
                else if (type === 'internal') fetchInternalUsers();
                else if (type === 'attorney') fetchAttorneys();
              }}
              headerAction={entity.kind === 'company'
                ? <CompanyInviteUserDialog company={entity.company} endpoints={MEDICAL_ENDPOINTS} onInvited={() => { fetchExternalUsers(); fetchAttorneys(); }} />
                : undefined}
            />
          ) : (
            <div className="bg-white rounded-lg border shadow-sm p-10 text-center">
              <p className="text-gray-700 font-medium">This record could not be found.</p>
              <p className="text-sm text-gray-500 mt-1">It may have been removed, or the link is no longer valid.</p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
