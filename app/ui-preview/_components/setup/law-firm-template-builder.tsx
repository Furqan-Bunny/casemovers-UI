'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { DashboardFormModal } from '@/components/admin/dashboard-form-modal';
import { P } from '../../_mock/nav';
import { BUILDER_BOARDS, TEMPLATE_COMPANIES, TEMPLATE_HISTORY, toFormData } from '../../_mock/setup';
import { readTemplate, writeTemplate, type TemplateState } from '../../_mock/dashboard-store';

/** Full-page builder for the law firm template. */
export function LawFirmTemplateBuilder() {
  const router = useRouter();
  const back = P('admin', '/law-firm-template');
  const [state, setState] = React.useState<TemplateState | null>(null);
  const [saving, setSaving] = React.useState(false);
  React.useEffect(() => setState(readTemplate(() => ({ data: toFormData(null, BUILDER_BOARDS, true), history: TEMPLATE_HISTORY }))), []);
  if (!state) return null;

  const linked = TEMPLATE_COMPANIES.filter(c => c.mode === 'Linked to template').length;
  const onSave = (next: any) => {
    setSaving(true);
    setTimeout(() => {
      writeTemplate({ data: next, history: [{ at: new Date().toISOString(), by: 'Morgan Hale', change: 'Edited the template' }, ...state.history] });
      toast.success('Template saved', { description: `${linked} linked firms see the change on their next page load.` });
      router.push(back);
    }, 500);
  };

  return (
    <DashboardFormModal
      variant="page"
      backLabel="Law firm template"
      isEdit
      initialData={state.data}
      clientBoards={BUILDER_BOARDS as any}
      clientId="c1"
      apiBasePath="/api/admin"
      savingDashboard={saving}
      onSave={onSave}
      onCancel={() => router.push(back)}
    />
  );
}
