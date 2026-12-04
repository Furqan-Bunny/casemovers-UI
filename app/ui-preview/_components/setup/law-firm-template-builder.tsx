'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { DashboardFormModal } from '@/components/admin/dashboard-form-modal';
import { P } from '../../_mock/nav';
import { BUILDER_BOARDS, TEMPLATE_COMPANIES, TEMPLATE_HISTORY, toFormData } from '../../_mock/setup';
import { readTemplate, writeTemplate, type TemplateState } from '../../_mock/dashboard-store';
import { useLiveAction } from '../live-api';
import type { LiveTemplate } from '@/lib/v2/repo/templates';

/** Live mode: saves dashboard_templates 'lawFirm' through /api/preview-data/templates/lawFirm. */
function LiveTemplateBuilder({ live }: { live: LiveTemplate }) {
  const router = useRouter();
  const run = useLiveAction();
  const back = P('admin', '/law-firm-template');
  const [saving, setSaving] = React.useState(false);
  const onSave = async (next: any) => {
    setSaving(true);
    const r = await run<{ linkedCompanies: number }>('/templates/lawFirm', 'PUT', { form: next }, x => `Template saved. ${x.linkedCompanies} linked firm${x.linkedCompanies === 1 ? '' : 's'} see the change on their next page load.`);
    setSaving(false);
    if (r) router.push(back);
  };
  return (
    <DashboardFormModal
      variant="page"
      backLabel="Law firm template"
      isEdit
      initialData={live.data}
      clientBoards={live.boards as any}
      clientId={live.clientId ?? undefined}
      apiBasePath="/api/preview-data/columns"
      savingDashboard={saving}
      onSave={onSave}
      onCancel={() => router.push(back)}
    />
  );
}

/** Full-page builder for the law firm template. */
export function LawFirmTemplateBuilder({ live }: { live?: LiveTemplate }) {
  if (live) return <LiveTemplateBuilder live={live} />;
  return <MockTemplateBuilder />;
}

function MockTemplateBuilder() {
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
