'use client';

import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { csrfHeaders } from '@/lib/csrf';
import { applyFieldFormat } from '@/lib/format-field';
import type { FieldFormatConfig } from '@/lib/types/dashboard';
import { TextEditor, DateEditor, SelectEditor, LongTextEditor } from '@/components/board/cell-editors';
import { RelationEditSelect } from '@/components/dashboard/relation-edit-select';
import {
  User,
  Calendar,
  Phone,
  Mail,
  MapPin,
  Briefcase,
  Building2,
  FileText,
  Clock,
  Activity,
  Hash,
  AlertCircle,
  Pencil
} from 'lucide-react';

import { Loader } from '@/components/ui/loader';
// Column metadata for the patient's own board (used for inline editing on Overview).
interface PrimaryBoardColumn {
  id: string;
  title: string;
  type: string;
  settings_str?: string;
}

// Everything the Overview needs to inline-edit the patient's own-board fields.
// When absent, the Overview stays fully read-only (backward compatible).
interface OverviewEditContext {
  patientId: string;
  boardId: string;
  boardSlug: string | null;
  clientId?: string;
  editableColumns: string[];
  columns: PrimaryBoardColumn[];
  editValues?: Record<string, { type: string; text: string; value: string; linked_item_ids?: string[] }>;
}

interface PatientData {
  id: string;
  name: string;
  created_at?: string;
  _columnTitles?: Record<string, string>;
  _overviewValues?: Record<string, string>; // "boardId:columnId" -> value resolved across related boards
  [key: string]: any;
}

interface OverviewSection {
  id: string;
  title: string;
  icon: string;
  color: string;
  columns: string[]; // format: "boardId:columnId"
  order: number;
}

interface OverviewConfig {
  enabled: boolean;
  sections: OverviewSection[];
  columnTitles?: Record<string, string>; // columnId -> display name
  columnLabelsByKey?: Record<string, string>; // "boardId:columnId" -> admin rename (cross-board)
  columnFormatsByKey?: Record<string, FieldFormatConfig>; // "boardId:columnId" -> admin display format
}

interface PatientOverviewProps {
  patient: PatientData;
  overviewConfig?: OverviewConfig | null;
  editContext?: OverviewEditContext | null;
  onSaved?: () => void;
}

// Parse status/dropdown option labels from a column's settings_str (for inline editors).
const getColumnOptions = (settingsStr?: string): string[] => {
  if (!settingsStr) return [];
  try {
    const settings = JSON.parse(settingsStr);
    if (settings.labels) {
      return Object.values(settings.labels).map((label: any) =>
        typeof label === 'string' ? label : label?.name || String(label)
      );
    }
  } catch { /* ignore */ }
  return [];
};

// Map a Monday column type to the HTML input type used by the text editor.
const getInputType = (type: string): string => {
  switch (type) {
    case 'email': return 'email';
    case 'phone': return 'tel';
    case 'numbers':
    case 'numeric': return 'number';
    default: return 'text';
  }
};

// One inline-editable Overview field: shows the value + a pencil on hover; on click it
// swaps in the matching cell editor and saves via the shared item-update endpoint.
function EditableOverviewField({
  displayValue,
  colMeta,
  editContext,
  onSaved,
}: {
  displayValue: string;
  colMeta: PrimaryBoardColumn;
  editContext: OverviewEditContext;
  onSaved?: () => void;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const raw = editContext.editValues?.[colMeta.id];
  const type = colMeta.type;

  // Current value fed to the editor (raw Monday text is more accurate than the display string).
  let editorValue = raw?.text ?? (displayValue === '-' ? '' : displayValue);
  let currentLinkedId = '';
  if (type === 'board_relation') {
    if (Array.isArray(raw?.linked_item_ids) && raw!.linked_item_ids!.length) {
      currentLinkedId = String(raw!.linked_item_ids![0]);
    }
  }
  let checkboxChecked = false;
  if (type === 'checkbox') {
    if (raw?.value && raw.value !== 'null') {
      try { checkboxChecked = JSON.parse(raw.value)?.checked === 'true'; } catch { /* ignore */ }
    }
    if (!checkboxChecked && (raw?.text === 'v' || displayValue === 'Yes')) checkboxChecked = true;
    editorValue = checkboxChecked ? 'Yes' : 'No';
  }
  const displayText = type === 'checkbox' ? (checkboxChecked ? 'Yes' : 'No') : displayValue;

  const save = async (newValue: string) => {
    setIsEditing(false);
    setIsSaving(true);
    try {
      const res = await fetch(`/api/stakeholder/items/${editContext.patientId}`, {
        method: 'PUT',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          boardSlug: editContext.boardSlug,
          clientId: editContext.clientId,
          columnValues: { [colMeta.id]: newValue },
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(`${colMeta.title} updated`);
        onSaved?.();
      } else {
        toast.error(data.error || 'Failed to update');
      }
    } catch {
      toast.error('Failed to update');
    } finally {
      setIsSaving(false);
    }
  };

  if (isSaving) {
    return (
      <span className="flex items-center gap-2 text-sm text-gray-500">
        <Loader className="h-3 w-3 text-blue-600" /> Saving...
      </span>
    );
  }

  if (isEditing) {
    const options = getColumnOptions(colMeta.settings_str);
    if (type === 'board_relation') {
      return (
        <RelationEditSelect
          boardId={editContext.boardId}
          clientId={editContext.clientId}
          columnId={colMeta.id}
          label={colMeta.title}
          value={currentLinkedId}
          autoOpen
          onChange={(id) => save(id)}
          onClose={() => setIsEditing(false)}
        />
      );
    }
    if (type === 'long_text') {
      return <LongTextEditor value={editorValue} onSave={save} onCancel={() => setIsEditing(false)} />;
    }
    if (type === 'date') {
      return <DateEditor value={editorValue} onSave={save} onCancel={() => setIsEditing(false)} />;
    }
    if (type === 'checkbox') {
      return <SelectEditor value={editorValue} onSave={save} onCancel={() => setIsEditing(false)} options={['Yes', 'No']} />;
    }
    if ((type === 'status' || type === 'color' || type === 'dropdown') && options.length > 0) {
      return <SelectEditor value={editorValue} onSave={save} onCancel={() => setIsEditing(false)} options={options} />;
    }
    return <TextEditor value={editorValue} onSave={save} onCancel={() => setIsEditing(false)} inputType={getInputType(type)} />;
  }

  return (
    <button
      type="button"
      onClick={() => setIsEditing(true)}
      className="group/edit flex items-center gap-1 text-left text-sm font-medium text-gray-900 break-words hover:text-blue-700"
      title={`Edit ${colMeta.title}`}
    >
      <span className="break-words">{displayText}</span>
      <Pencil className="h-3 w-3 text-gray-400 opacity-0 group-hover/edit:opacity-100 transition-opacity flex-shrink-0" />
    </button>
  );
}

// Helper to format date strings
const formatDate = (dateStr: string | undefined) => {
  if (!dateStr || dateStr === '-') return null;
  try {
    // Handle various date formats
    let date: Date;

    // Check if it's ISO format with time
    if (dateStr.includes('T')) {
      date = new Date(dateStr);
    } else if (dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) {
      // YYYY-MM-DD format
      date = new Date(dateStr + 'T00:00:00');
    } else {
      date = new Date(dateStr);
    }

    if (isNaN(date.getTime())) return dateStr;

    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  } catch {
    return dateStr;
  }
};

// Labels/sections that indicate a monetary amount → render as currency.
const MONEY_LABEL_RE = /charge|cost|\bbill|fee|payment|amount|balance|\bprice\b|funding|policy\s*limit|\$/i;

// Format a value as USD currency ($ + thousands separators) when the field is money-like
// (by label or section title) AND the value is a parseable number. Non-numeric values
// (e.g. "LOP", "-") and non-money fields are returned unchanged.
const formatMoneyMaybe = (label: string | undefined, sectionTitle: string | undefined, value: string): string => {
  if (!value || value === '-') return value;
  const looksLikeMoney = MONEY_LABEL_RE.test(label || '') || MONEY_LABEL_RE.test(sectionTitle || '');
  if (!looksLikeMoney) return value;
  const cleaned = String(value).replace(/[$,\s]/g, '');
  if (cleaned === '' || isNaN(Number(cleaned))) return value;
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(cleaned));
};

// Helper to get status color
const getStatusColor = (status: string) => {
  const statusLower = status?.toLowerCase() || '';
  if (statusLower.includes('active') || statusLower.includes('treatment')) {
    return 'bg-green-100 text-green-800 border-green-200';
  }
  if (statusLower.includes('pending') || statusLower.includes('intake') || statusLower.includes('scheduling')) {
    return 'bg-yellow-100 text-yellow-800 border-yellow-200';
  }
  if (statusLower.includes('closed') || statusLower.includes('discharged') || statusLower.includes('complete')) {
    return 'bg-gray-100 text-gray-800 border-gray-200';
  }
  if (statusLower.includes('hold') || statusLower.includes('stuck') || statusLower.includes('unresponsive')) {
    return 'bg-red-100 text-red-800 border-red-200';
  }
  return 'bg-blue-100 text-blue-800 border-blue-200';
};

// Extract field value from patient data with multiple possible keys
const getFieldValue = (patient: PatientData, keys: string[]): string | undefined => {
  for (const key of keys) {
    // Direct key match
    if (patient[key] && patient[key] !== 'null' && patient[key] !== '') {
      return patient[key];
    }
    // Case-insensitive search through all keys
    const foundKey = Object.keys(patient).find(k => {
      if (k.startsWith('_')) return false; // Skip internal keys
      const kLower = k.toLowerCase();
      return keys.some(searchKey =>
        kLower === searchKey.toLowerCase() ||
        kLower.includes(searchKey.toLowerCase()) ||
        kLower.replace(/_/g, '').includes(searchKey.toLowerCase().replace(/_/g, ''))
      );
    });
    if (foundKey && patient[foundKey] && patient[foundKey] !== 'null' && patient[foundKey] !== '') {
      return patient[foundKey];
    }
  }
  return undefined;
};

// Get display title for a key
const getDisplayTitle = (key: string): string => {
  // Remove underscores and capitalize
  return key
    .replace(/_/g, ' ')
    .replace(/([A-Z])/g, ' $1')
    .split(' ')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ')
    .trim();
};

// Icon map for dynamic overview sections
const ICON_MAP: Record<string, any> = {
  'user': User,
  'file-text': FileText,
  'briefcase': Briefcase,
  'building2': Building2,
  'activity': Activity,
  'clock': Clock,
  'hash': Hash,
  'mail': MapPin,
};

// Color map for dynamic overview sections
const COLOR_MAP: Record<string, { bg: string; text: string }> = {
  'blue': { bg: 'bg-blue-100', text: 'text-blue-600' },
  'purple': { bg: 'bg-purple-100', text: 'text-purple-600' },
  'amber': { bg: 'bg-amber-100', text: 'text-amber-600' },
  'teal': { bg: 'bg-teal-100', text: 'text-teal-600' },
  'green': { bg: 'bg-green-100', text: 'text-green-600' },
  'red': { bg: 'bg-red-100', text: 'text-red-600' },
  'orange': { bg: 'bg-orange-100', text: 'text-orange-600' },
  'indigo': { bg: 'bg-indigo-100', text: 'text-indigo-600' },
};

export function PatientOverview({ patient, overviewConfig, editContext, onSaved }: PatientOverviewProps) {
  // Lookups for inline editing (patient's own board only).
  const editableColSet = new Set(editContext?.editableColumns || []);
  const primaryColMetaById: Record<string, PrimaryBoardColumn> = {};
  (editContext?.columns || []).forEach((c) => { primaryColMetaById[c.id] = c; });
  // Extract patient information with flexible key matching
  const patientInfo = {
    name: patient.name,
    dob: getFieldValue(patient, ['dob', 'date_of_birth', 'dateofbirth', 'birth_date', 'birthday', 'patient_dob']),
    phone: getFieldValue(patient, ['phone', 'phone_number', 'mobile', 'cell', 'telephone', 'contact', 'patient_phone']),
    email: getFieldValue(patient, ['email', 'email_address', 'e_mail', 'patient_email']),
    address: getFieldValue(patient, ['address', 'street_address', 'location', 'patient_address', 'full_address']),
  };

  const caseInfo = {
    caseId: getFieldValue(patient, ['case_id', 'caseid', 'case_number', 'file_number', 'matter_id', 'claim_number']),
    doi: getFieldValue(patient, ['doi', 'date_of_injury', 'dateofinjury', 'injury_date', 'accident_date', 'dol', 'date_of_loss', 'date_of_accident']),
    status: getFieldValue(patient, ['status', 'case_status', 'patient_status', 'current_status']),
    referralType: getFieldValue(patient, ['referral_type', 'referraltype', 'referral', 'type_of_referral', 'case_type']),
    createdDate: patient.created_at,
  };

  const attorneyInfo = {
    name: getFieldValue(patient, ['attorney', 'attorney_name', 'lawyer', 'counsel', 'attorney_contact']),
    firm: getFieldValue(patient, ['law_firm', 'lawfirm', 'firm', 'firm_name', 'attorney_firm', 'law_office']),
    email: getFieldValue(patient, ['attorney_email', 'lawyer_email', 'counsel_email']),
    phone: getFieldValue(patient, ['attorney_phone', 'lawyer_phone', 'counsel_phone']),
  };

  const practiceInfo = {
    name: getFieldValue(patient, ['practice', 'medical_practice', 'clinic', 'facility', 'provider', 'office', 'treating_provider']),
    location: getFieldValue(patient, ['practice_location', 'clinic_location', 'facility_address', 'provider_address']),
  };


  // Info item component
  const InfoItem = ({
    icon: Icon,
    label,
    value,
    className = ''
  }: {
    icon: any;
    label: string;
    value: string | undefined | null;
    className?: string;
  }) => {
    if (!value) return null;
    return (
      <div className={`flex items-start gap-3 ${className}`}>
        <div className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center flex-shrink-0">
          <Icon className="h-4 w-4 text-gray-600" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-gray-500 uppercase tracking-wide">{label}</p>
          <p className="text-sm font-medium text-gray-900 break-words">{value}</p>
        </div>
      </div>
    );
  };

  // Helper: resolve a column key (boardId:columnId) to its value from patient data
  // Always returns a result - shows "-" if no data found
  const getColumnValue = (columnKey: string): { label: string; value: string; columnId: string; boardId: string | null } => {
    // Column key format: "boardId:columnId"
    const parts = columnKey.split(':');
    const columnId = parts.length > 1 ? parts[1] : parts[0];
    const boardId = parts.length > 1 ? parts[0] : null;

    // Title used to LOOK UP the value in patient data — always the REAL / board-level title,
    // NEVER the Overview rename. Patient values are keyed by the real column title, so using the
    // rename here would miss the value (CAS-670: renamed field showed blank).
    const lookupTitle = patient._columnTitles?.[columnId] || overviewConfig?.columnTitles?.[columnId];
    // Title used to DISPLAY the field — end-users see ONLY the rename (the label the admin chose),
    // matching the board tables / patient tabs. Falls back to the real title when unrenamed.
    // Label-only; must not affect the value lookup above.
    const displayLabel = overviewConfig?.columnLabelsByKey?.[columnKey] || lookupTitle || getDisplayTitle(columnId);

    // Cross-board value resolved server-side (keyed by full "boardId:columnId"). The
    // patient object only holds its own board's values, so columns from related boards
    // (e.g. Total Charges from Appointments / Pure Pharmacy) come through here.
    const crossBoardValue = patient._overviewValues?.[columnKey];
    if (crossBoardValue != null && crossBoardValue !== '' && crossBoardValue !== 'null') {
      return { label: displayLabel, value: crossBoardValue, columnId, boardId };
    }

    // A field belonging to a DIFFERENT board than the patient's own board is a cross-board
    // field: its ONLY valid source is _overviewValues above (resolved per full "boardId:columnId").
    // If that is empty the field is genuinely empty — return "-". We must NOT fall through to the
    // board-agnostic patient-scalar lookups below, because Monday column IDs / titles can collide
    // across boards, which would bleed another board's value in (e.g. an empty "Nashville MRI Total
    // Charges" showing the "OneTree Charges" value). Only gate when we can CONFIRM it's cross-board
    // (own board id known and different) so own-board fields keep their scalar fallback.
    const ownBoardId = editContext?.boardId ? String(editContext.boardId) : null;
    const isCrossBoard = boardId != null && ownBoardId != null && boardId !== ownBoardId;
    if (isCrossBoard) {
      return { label: displayLabel, value: '-', columnId, boardId };
    }

    if (lookupTitle) {
      // Convert the real title to the key format used in patient data
      const key = lookupTitle.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
      if (patient[key] && patient[key] !== 'null' && patient[key] !== '') {
        return { label: displayLabel, value: patient[key], columnId, boardId };
      }
    }

    // Fallback: try columnId directly as key
    if (patient[columnId] && patient[columnId] !== 'null' && patient[columnId] !== '') {
      return { label: displayLabel, value: patient[columnId], columnId, boardId };
    }

    // Also try case-insensitive search matching columnId
    const foundKey = Object.keys(patient).find(k => {
      if (k.startsWith('_')) return false;
      return k.toLowerCase() === columnId.toLowerCase();
    });
    if (foundKey && patient[foundKey] && patient[foundKey] !== 'null' && patient[foundKey] !== '') {
      return { label: displayLabel, value: patient[foundKey], columnId, boardId };
    }

    // Always return a result - use display label from config, dash as value
    return { label: displayLabel, value: '-', columnId, boardId };
  };

  // Format an overview field value: admin-configured per-field format (by "boardId:columnId")
  // wins; otherwise fall back to the money-by-label heuristic so existing behavior is preserved.
  const formatOverviewValue = (
    field: { label: string; value: string; columnId: string; boardId: string | null },
    sectionTitle: string
  ): string => {
    const key = field.boardId ? `${field.boardId}:${field.columnId}` : field.columnId;
    const cfg = overviewConfig?.columnFormatsByKey?.[key];
    if (cfg) return applyFieldFormat(field.value, cfg);
    return formatMoneyMaybe(field.label, sectionTitle, field.value);
  };

  // DYNAMIC RENDERING: If overviewConfig is provided and enabled, render dynamically
  if (overviewConfig?.enabled && overviewConfig.sections?.length > 0) {
    const sortedSections = [...overviewConfig.sections].sort((a, b) => a.order - b.order);

    // Extract status field if any section contains a status-like column
    const status = getFieldValue(patient, ['status', 'case_status', 'patient_status', 'current_status']);

    return (
      <div className="space-y-6">
        {/* Status Banner */}
        {status && (
          <div className="flex items-center justify-between p-4 bg-gradient-to-r from-gray-50 to-white rounded-lg border">
            <div className="flex items-center gap-3">
              <Activity className="h-5 w-5 text-gray-400" />
              <span className="text-sm text-gray-600">Current Status</span>
            </div>
            <Badge className={`${getStatusColor(status)} px-3 py-1 text-sm font-medium`}>
              {status}
            </Badge>
          </div>
        )}

        {/* Dynamic Sections Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {sortedSections.map(section => {
            // Resolve all column values for this section
            const resolvedFields = section.columns
              .map(colKey => getColumnValue(colKey));

            if (resolvedFields.length === 0) return null;

            const IconComponent = ICON_MAP[section.icon] || FileText;
            const colorConfig = COLOR_MAP[section.color] || COLOR_MAP['blue'];

            return (
              <Card key={section.id}>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base font-semibold flex items-center gap-2">
                    <div className={`w-8 h-8 rounded-lg ${colorConfig.bg} flex items-center justify-center`}>
                      <IconComponent className={`h-4 w-4 ${colorConfig.text}`} />
                    </div>
                    {section.title}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {resolvedFields.map((field, idx) => {
                      // Inline-editable only for the patient's OWN board columns marked editable.
                      // A field with no board prefix is assumed to belong to the patient's board.
                      const isPrimary = editContext
                        && (field.boardId == null || String(field.boardId) === String(editContext.boardId));
                      const colMeta = primaryColMetaById[field.columnId];
                      const canEdit = !!editContext && isPrimary && editableColSet.has(field.columnId) && !!colMeta;
                      return (
                        <div key={idx} className="flex items-start gap-3">
                          <div className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center flex-shrink-0">
                            <FileText className="h-4 w-4 text-gray-600" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs text-gray-500 uppercase tracking-wide">{field.label}</p>
                            {canEdit ? (
                              <EditableOverviewField
                                displayValue={formatOverviewValue(field, section.title)}
                                colMeta={colMeta}
                                editContext={editContext!}
                                onSaved={onSaved}
                              />
                            ) : (
                              <p className="text-sm font-medium text-gray-900 break-words">{formatOverviewValue(field, section.title)}</p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    );
  }

  // No config or config not enabled - show nothing (HIPAA compliant)
  return null;
}
