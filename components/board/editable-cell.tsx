'use client';

import { Pencil } from 'lucide-react';
import { TextEditor, DateEditor, SelectEditor, LongTextEditor } from './cell-editors';
import { RelationEditSelect } from '@/components/dashboard/relation-edit-select';

import { Loader } from '@/components/ui/loader';
interface BoardColumn {
  id: string;
  title: string;
  type: string;
  description?: string;
  settings_str?: string;
  [key: string]: any;
}

interface BoardItem {
  id: string;
  column_values: {
    id: string;
    text: string;
    value: string;
    type: string;
    [key: string]: any;
  }[];
  [key: string]: any;
}

interface MirrorSourceInfo {
  sourceType: string;
  options: string[];
}

interface EditableCellProps {
  item: BoardItem;
  column: BoardColumn;
  isEditable: boolean;
  displayValue: string;
  isEditing: boolean;
  isSaving: boolean;
  onStartEdit: () => void;
  onSave: (value: string) => void;
  onCancel: () => void;
  getColumnOptions: (column: BoardColumn) => string[];
  mirrorSourceInfo?: Record<string, MirrorSourceInfo>;
  boardId?: string;
  clientId?: string;
}

function getEffectiveType(column: BoardColumn, mirrorSourceInfo?: Record<string, MirrorSourceInfo>): string {
  if (column.type === 'mirror' && mirrorSourceInfo?.[column.id]) {
    return mirrorSourceInfo[column.id].sourceType;
  }
  return column.type;
}

function getEffectiveOptions(
  column: BoardColumn,
  getColumnOptions: (col: BoardColumn) => string[],
  mirrorSourceInfo?: Record<string, MirrorSourceInfo>
): string[] {
  if (column.type === 'mirror' && mirrorSourceInfo?.[column.id]?.options?.length) {
    return mirrorSourceInfo[column.id].options;
  }
  return getColumnOptions(column);
}

function getInputType(effectiveType: string): string {
  switch (effectiveType) {
    case 'email': return 'email';
    case 'phone': return 'tel';
    case 'numbers':
    case 'numeric': return 'number';
    default: return 'text';
  }
}

export function EditableCell({
  item,
  column,
  isEditable,
  displayValue,
  isEditing,
  isSaving,
  onStartEdit,
  onSave,
  onCancel,
  getColumnOptions,
  mirrorSourceInfo,
  boardId,
  clientId,
}: EditableCellProps) {
  const cv = item.column_values.find(cv => cv.id === column.id);
  const currentValue = cv?.text || '';

  // Connect-boards columns edit via a company-filtered contact dropdown. Preselect the
  // currently-linked contact by its Monday item id (parsed from the relation value).
  let currentLinkedId = '';
  if (column.type === 'board_relation') {
    const cvAny = cv as any;
    if (Array.isArray(cvAny?.linked_item_ids) && cvAny.linked_item_ids.length) {
      currentLinkedId = String(cvAny.linked_item_ids[0]);
    } else if (cvAny?.value) {
      try { currentLinkedId = String(JSON.parse(cvAny.value)?.linkedPulseIds?.[0]?.linkedPulseId || ''); } catch { /* ignore */ }
    }
  }
  const effectiveType = getEffectiveType(column, mirrorSourceInfo);
  const effectiveOptions = getEffectiveOptions(column, getColumnOptions, mirrorSourceInfo);

  // Checkbox columns edit as Yes/No (Monday stores checked as text "v").
  let checkboxChecked = false;
  if (effectiveType === 'checkbox') {
    if (cv?.value && cv.value !== 'null') {
      try {
        const parsed = JSON.parse(cv.value);
        checkboxChecked = parsed.checked === 'true' || parsed.checked === true;
      } catch { /* ignore */ }
    }
    if (!checkboxChecked && currentValue === 'v') checkboxChecked = true;
  }
  const editorValue = effectiveType === 'checkbox' ? (checkboxChecked ? 'Yes' : 'No') : currentValue;
  // Checkbox columns display as Yes/No (Monday returns raw "v" for checked).
  const displayText = effectiveType === 'checkbox' ? (checkboxChecked ? 'Yes' : 'No') : displayValue;

  // Saving state — show spinner (check BEFORE isEditing)
  if (isSaving) {
    return (
      <td className="px-4 py-3 text-sm text-gray-700" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2">
          <Loader className="h-3 w-3 text-blue-600" />
          <span className="text-gray-500">Saving...</span>
        </div>
      </td>
    );
  }

  // Editing state — show inline editor
  if (isEditing) {
    return (
      <td
        className="px-4 py-1 text-sm"
        onClick={(e) => e.stopPropagation()}
      >
        {column.type === 'board_relation' ? (
          <RelationEditSelect
            boardId={boardId || ''}
            clientId={clientId}
            columnId={column.id}
            label={column.title}
            value={currentLinkedId}
            autoOpen
            onChange={(id) => onSave(id)}
            onClose={onCancel}
          />
        ) : (
          renderEditor(effectiveType, editorValue, effectiveOptions, onSave, onCancel)
        )}
      </td>
    );
  }

  // Default state — show value with optional pencil hint
  if (isEditable) {
    return (
      <td
        className="px-4 py-3 text-sm text-gray-700 group/cell cursor-pointer hover:bg-blue-50/50 relative"
        onClick={(e) => {
          e.stopPropagation();
          onStartEdit();
        }}
      >
        <div className="flex items-center justify-between">
          <span className="truncate">{displayText}</span>
          <Pencil className="h-3 w-3 text-gray-700 opacity-0 group-hover/cell:opacity-100 transition-opacity flex-shrink-0 ml-1" />
        </div>
      </td>
    );
  }

  // Non-editable cell — normal rendering
  return (
    <td className="px-4 py-3 text-sm text-gray-700">
      {displayText}
    </td>
  );
}

function renderEditor(
  effectiveType: string,
  currentValue: string,
  options: string[],
  onSave: (value: string) => void,
  onCancel: () => void,
) {
  switch (effectiveType) {
    case 'long_text':
      return <LongTextEditor value={currentValue} onSave={onSave} onCancel={onCancel} />;

    case 'status':
    case 'color':
    case 'dropdown':
      if (options.length > 0) {
        return <SelectEditor value={currentValue} onSave={onSave} onCancel={onCancel} options={options} />;
      }
      return <TextEditor value={currentValue} onSave={onSave} onCancel={onCancel} />;

    case 'date':
      return <DateEditor value={currentValue} onSave={onSave} onCancel={onCancel} />;

    case 'checkbox':
      return <SelectEditor value={currentValue} onSave={onSave} onCancel={onCancel} options={['Yes', 'No']} />;

    default:
      return (
        <TextEditor
          value={currentValue}
          onSave={onSave}
          onCancel={onCancel}
          inputType={getInputType(effectiveType)}
        />
      );
  }
}
