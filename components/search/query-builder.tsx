'use client';

import React, { useState, useEffect } from 'react';
import { csrfHeaders } from '@/lib/csrf';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Search, Plus, Trash2, X, Filter, Save, FolderOpen, Star } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { toast } from 'sonner';
import { sumCommaValues } from '@/lib/utils/sum-columns';

import { Loader } from '@/components/ui/loader';
// Column type from Monday.com
interface BoardColumn {
  id: string;
  title: string;
  type: string;
}

// Single filter condition
export interface SearchFilter {
  id: string;
  columnId: string;
  columnName: string;
  columnType: string;
  operator: string;
  value: string;
  // Second value, used only by the "between" operator (the range's upper bound).
  value2?: string;
}

// Saved filter from database
export interface SavedFilter {
  id: string;
  name: string;
  boardSlug: string;
  filters: SearchFilter[];
  isDefault: boolean;
  createdAt?: string;
}

// Operators based on column type
const OPERATORS_BY_TYPE: Record<string, { value: string; label: string }[]> = {
  text: [
    { value: 'contains', label: 'Contains' },
    { value: 'equals', label: 'Equals' },
    { value: 'starts_with', label: 'Starts with' },
    { value: 'ends_with', label: 'Ends with' },
    { value: 'is_empty', label: 'Is empty' },
    { value: 'is_not_empty', label: 'Is not empty' },
  ],
  long_text: [
    { value: 'contains', label: 'Contains' },
    { value: 'is_empty', label: 'Is empty' },
    { value: 'is_not_empty', label: 'Is not empty' },
  ],
  status: [
    { value: 'equals', label: 'Equals' },
    { value: 'not_equals', label: 'Not equals' },
    { value: 'is_empty', label: 'Is empty' },
    { value: 'is_not_empty', label: 'Is not empty' },
  ],
  date: [
    { value: 'equals', label: 'Equals' },
    { value: 'before', label: 'Before' },
    { value: 'after', label: 'After' },
    { value: 'between', label: 'Between' },
    { value: 'next_7_days', label: 'Next 7 days' },
    { value: 'next_30_days', label: 'Next 30 days' },
    { value: 'last_7_days', label: 'Last 7 days' },
    { value: 'last_30_days', label: 'Last 30 days' },
    { value: 'is_empty', label: 'Is empty' },
    { value: 'is_not_empty', label: 'Is not empty' },
  ],
  numbers: [
    { value: 'equals', label: 'Equals' },
    { value: 'not_equals', label: 'Not equals' },
    { value: 'greater_than', label: 'Greater than' },
    { value: 'less_than', label: 'Less than' },
    { value: 'between', label: 'Between' },
    { value: 'is_empty', label: 'Is empty' },
    { value: 'is_not_empty', label: 'Is not empty' },
  ],
  email: [
    { value: 'contains', label: 'Contains' },
    { value: 'equals', label: 'Equals' },
    { value: 'is_empty', label: 'Is empty' },
    { value: 'is_not_empty', label: 'Is not empty' },
  ],
  phone: [
    { value: 'contains', label: 'Contains' },
    { value: 'equals', label: 'Equals' },
    { value: 'is_empty', label: 'Is empty' },
    { value: 'is_not_empty', label: 'Is not empty' },
  ],
  checkbox: [
    { value: 'equals', label: 'Equals' },
    { value: 'not_equals', label: 'Not equals' },
  ],
  // Default for unknown types
  default: [
    { value: 'contains', label: 'Contains' },
    { value: 'equals', label: 'Equals' },
    { value: 'is_empty', label: 'Is empty' },
    { value: 'is_not_empty', label: 'Is not empty' },
  ],
};

// Get operators for a column type
function getOperatorsForType(columnType: string): { value: string; label: string }[] {
  return OPERATORS_BY_TYPE[columnType] || OPERATORS_BY_TYPE.default;
}

// Check if operator needs value input
function operatorNeedsValue(operator: string): boolean {
  return !['is_empty', 'is_not_empty', 'next_7_days', 'next_30_days', 'last_7_days', 'last_30_days'].includes(operator);
}

// Check if operator needs second value (for "between")
function operatorNeedsSecondValue(operator: string): boolean {
  return operator === 'between';
}

// A filter is "complete" (ready to apply/save) when it has the value(s) its operator needs:
// value-less operators are always complete; "between" needs BOTH bounds; others need one value.
function filterIsComplete(f: SearchFilter): boolean {
  if (!operatorNeedsValue(f.operator)) return true;
  if (f.value.trim() === '') return false;
  if (operatorNeedsSecondValue(f.operator)) return (f.value2 || '').trim() !== '';
  return true;
}

interface QueryBuilderProps {
  isOpen: boolean;
  onClose: () => void;
  columns: BoardColumn[];
  searchableColumnIds: string[];
  filters: SearchFilter[];
  onApplyFilters: (filters: SearchFilter[]) => void;
  boardSlug?: string; // Optional - enables save/load functionality
  onSavedFiltersChange?: (savedFilters: SavedFilter[]) => void;
  items?: any[]; // Optional - when provided, enables value dropdowns for equals/not_equals
  sumColumns?: string[]; // Optional - columns whose comma-separated values should be summed
  isLoading?: boolean; // Board still streaming — value options aren't complete yet
}

export function QueryBuilder({
  isOpen,
  onClose,
  columns,
  searchableColumnIds,
  filters,
  onApplyFilters,
  boardSlug,
  onSavedFiltersChange,
  items,
  sumColumns: sumCols,
  isLoading,
}: QueryBuilderProps) {
  const [localFilters, setLocalFilters] = useState<SearchFilter[]>(filters);
  const [savedFilters, setSavedFilters] = useState<SavedFilter[]>([]);
  const [isLoadingSaved, setIsLoadingSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [savedMenuOpen, setSavedMenuOpen] = useState(false);
  const [saveFilterName, setSaveFilterName] = useState('');
  const [saveAsDefault, setSaveAsDefault] = useState(false);

  // Get searchable columns only
  const searchableColumns = columns.filter(col => searchableColumnIds.includes(col.id));

  // Extract unique values for a column from items (for dropdown selection)
  const getUniqueValuesForColumn = (columnId: string, columnType: string): string[] => {
    if (!items || items.length === 0) return [];
    const values = new Set<string>();
    for (const item of items) {
      const cv = item.column_values?.find((v: any) => v.id === columnId);
      if (!cv) continue;
      if (columnType === 'checkbox') {
        if (cv.value && cv.value !== 'null') {
          try {
            const parsed = JSON.parse(cv.value);
            values.add(parsed.checked === 'true' || parsed.checked === true ? 'Yes' : 'No');
          } catch { values.add('No'); }
        } else {
          values.add('No');
        }
        continue;
      }
      let text = cv.display_value || cv.text || '';
      if (text && text !== 'null' && text.trim() !== '') {
        text = sumCommaValues(text, columnId, sumCols || []);
        values.add(text);
      }
    }
    return Array.from(values).sort((a, b) => a.localeCompare(b));
  };

  // Fetch saved filters when modal opens
  useEffect(() => {
    if (isOpen && boardSlug) {
      fetchSavedFilters();
    }
  }, [isOpen, boardSlug]);

  const fetchSavedFilters = async () => {
    if (!boardSlug) return;

    setIsLoadingSaved(true);
    try {
      const response = await fetch(`/api/stakeholder/saved-filters?boardSlug=${boardSlug}`, {
        credentials: 'include'
      });
      if (response.ok) {
        const data = await response.json();
        setSavedFilters(data.filters || []);
        onSavedFiltersChange?.(data.filters || []);
      }
    } catch (error) {
      console.error('Error fetching saved filters:', error);
    } finally {
      setIsLoadingSaved(false);
    }
  };

  // Save current filter
  const handleSaveFilter = async () => {
    if (!boardSlug || !saveFilterName.trim()) {
      toast.error('Please enter a filter name');
      return;
    }

    // Check if filter with same name already exists
    const existingFilter = savedFilters.find(
      f => f.name.toLowerCase() === saveFilterName.trim().toLowerCase()
    );
    if (existingFilter) {
      toast.warning(`A filter named "${existingFilter.name}" already exists`);
      return;
    }

    const validFilters = localFilters.filter(f => {
      return filterIsComplete(f);
    });

    if (validFilters.length === 0) {
      toast.error('Please add at least one filter');
      return;
    }

    setIsSaving(true);
    try {
      const response = await fetch('/api/stakeholder/saved-filters', {
        method: 'POST',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          name: saveFilterName.trim(),
          boardSlug,
          filters: validFilters,
          isDefault: saveAsDefault
        })
      });

      if (response.ok) {
        toast.success('Filter saved successfully');
        setShowSaveDialog(false);
        setSaveFilterName('');
        setSaveAsDefault(false);
        fetchSavedFilters();
      } else {
        const data = await response.json();
        toast.error(data.error || 'Failed to save filter');
      }
    } catch (error) {
      toast.error('Failed to save filter');
    } finally {
      setIsSaving(false);
    }
  };

  // Load saved filter — apply immediately so the board updates without needing "Apply Filters".
  const handleLoadFilter = (saved: SavedFilter) => {
    setLocalFilters(saved.filters);
    const validFilters = saved.filters.filter(f => {
      return filterIsComplete(f);
    });
    onApplyFilters(validFilters);
    restoreBodyPointerEvents();
    toast.success(`Loaded filter: ${saved.name}`);
  };

  // Safety net: Radix modal menus can leave `document.body` stuck at
  // `pointer-events: none` if the menu tree unmounts mid-close (e.g. deleting the
  // last saved filter empties the list and unmounts the still-closing nested menu),
  // which freezes the whole portal until a page refresh. The dropdowns are now
  // `modal={false}` so this shouldn't happen, but restore it explicitly just in case.
  const restoreBodyPointerEvents = () => {
    if (typeof document !== 'undefined' && document.body.style.pointerEvents === 'none') {
      document.body.style.pointerEvents = '';
    }
  };

  // Delete saved filter
  const handleDeleteFilter = async (id: string) => {
    try {
      const response = await fetch(`/api/stakeholder/saved-filters?id=${id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: csrfHeaders()
      });

      if (response.ok) {
        toast.success('Filter deleted');
        restoreBodyPointerEvents();
        fetchSavedFilters();
      } else {
        toast.error('Failed to delete filter');
      }
    } catch (error) {
      toast.error('Failed to delete filter');
    }
  };

  // Set filter as default
  const handleSetDefault = async (id: string) => {
    try {
      const response = await fetch('/api/stakeholder/saved-filters', {
        method: 'PATCH',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({ id, isDefault: true })
      });

      if (response.ok) {
        toast.success('Default filter updated');
        restoreBodyPointerEvents();
        fetchSavedFilters();
      } else {
        toast.error('Failed to set default');
      }
    } catch (error) {
      toast.error('Failed to set default');
    }
  };

  // Add new filter
  const addFilter = () => {
    if (searchableColumns.length === 0) return;

    const firstColumn = searchableColumns[0];
    const operators = getOperatorsForType(firstColumn.type);

    const newFilter: SearchFilter = {
      id: `filter_${Date.now()}`,
      columnId: firstColumn.id,
      columnName: firstColumn.title,
      columnType: firstColumn.type,
      operator: operators[0]?.value || 'contains',
      value: '',
    };

    setLocalFilters([...localFilters, newFilter]);
  };

  // Remove filter — apply immediately so the board updates without needing "Apply Filters".
  // (Matches the active-filter chip's remove behavior; adding/editing still commits on Apply.)
  const removeFilter = (filterId: string) => {
    const next = localFilters.filter(f => f.id !== filterId);
    setLocalFilters(next);
    const validFilters = next.filter(f => {
      return filterIsComplete(f);
    });
    onApplyFilters(validFilters);
  };

  // Update filter
  const updateFilter = (filterId: string, updates: Partial<SearchFilter>) => {
    setLocalFilters(localFilters.map(f => {
      if (f.id !== filterId) return f;

      const updated = { ...f, ...updates };

      // If column changed, update related fields and reset operator/value
      if (updates.columnId && updates.columnId !== f.columnId) {
        const column = searchableColumns.find(c => c.id === updates.columnId);
        if (column) {
          const operators = getOperatorsForType(column.type);
          updated.columnName = column.title;
          updated.columnType = column.type;
          updated.operator = operators[0]?.value || 'contains';
          updated.value = '';
          updated.value2 = '';
        }
      }

      // If operator changed to one that doesn't need value, clear value(s).
      if (updates.operator && !operatorNeedsValue(updates.operator)) {
        updated.value = '';
        updated.value2 = '';
      }
      // If operator changed away from "between", drop the now-unused second bound.
      if (updates.operator && !operatorNeedsSecondValue(updates.operator)) {
        updated.value2 = '';
      }

      return updated;
    }));
  };

  // Apply filters
  const handleApply = () => {
    // Filter out incomplete filters (those that need value but don't have it)
    const validFilters = localFilters.filter(f => {
      return filterIsComplete(f);
    });
    onApplyFilters(validFilters);
    onClose();
  };

  // Clear all filters — apply immediately so the board shows all data right away.
  const handleClearAll = () => {
    setLocalFilters([]);
    onApplyFilters([]);
  };

  // Reset to original filters when modal opens
  React.useEffect(() => {
    if (isOpen) {
      setLocalFilters(filters);
    }
  }, [isOpen, filters]);

  return (
    <>
      {isOpen && (
        <div className="border rounded-lg bg-white shadow-sm flex flex-col max-h-[70vh]">
          <div className="flex items-center justify-between p-4 border-b">
            <div className="flex items-center gap-2 font-semibold text-base">
              <Search className="h-5 w-5 text-orange-600" />
              Advanced Search
            </div>

            <div className="flex items-center gap-2">
              {/* Saved Filters Dropdown */}
              {boardSlug && (
                  <DropdownMenu open={savedMenuOpen} onOpenChange={setSavedMenuOpen} modal={false}>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" size="sm" disabled={isLoadingSaved}>
                        {isLoadingSaved ? (
                          <Loader className="h-4 w-4" />
                        ) : (
                          <>
                            <FolderOpen className="h-4 w-4 mr-2" />
                            Saved Filters
                            {savedFilters.length > 0 && (
                              <Badge variant="secondary" className="ml-2 h-5 px-1.5">
                                {savedFilters.length}
                              </Badge>
                            )}
                          </>
                        )}
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-64">
                      {savedFilters.length === 0 ? (
                        <div className="text-center py-4 text-sm text-gray-500">
                          No saved filters yet
                        </div>
                      ) : (
                        savedFilters.map(saved => (
                          // Inline row actions (no nested/sub menu): the ★/🗑 buttons are
                          // revealed on hover. Nested menus fought over focus and vanished
                          // when the mouse moved onto them, so we avoid them entirely.
                          <div
                            key={saved.id}
                            className="flex items-center justify-between gap-1 group rounded-sm px-2 py-1.5 text-sm hover:bg-gray-100"
                          >
                            <button
                              className="flex items-center gap-2 flex-1 min-w-0 text-left"
                              onClick={() => { handleLoadFilter(saved); setSavedMenuOpen(false); }}
                            >
                              {saved.isDefault && (
                                <Star className="h-3 w-3 text-yellow-500 fill-yellow-500 shrink-0" />
                              )}
                              <span className="truncate">{saved.name}</span>
                              <Badge variant="outline" className="text-xs shrink-0">
                                {saved.filters.length}
                              </Badge>
                            </button>
                            <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
                              {!saved.isDefault && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-6 w-6 p-0 hover:bg-gray-200"
                                  title="Set as default"
                                  onClick={(e) => { e.stopPropagation(); handleSetDefault(saved.id); }}
                                >
                                  <Star className="h-3.5 w-3.5" />
                                </Button>
                              )}
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-6 w-6 p-0 text-red-600 hover:text-red-700 hover:bg-gray-200"
                                title="Delete"
                                onClick={(e) => { e.stopPropagation(); handleDeleteFilter(saved.id); }}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                        ))
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
              )}
              <Button
                variant="ghost"
                size="sm"
                className="h-7 w-7 p-0"
                onClick={onClose}
                aria-label="Close advanced search"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            {searchableColumns.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <Filter className="h-12 w-12 mx-auto mb-3 text-gray-300" />
                <p>No searchable columns configured.</p>
                <p className="text-sm">Contact your administrator to enable search.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {localFilters.length === 0 ? (
                  <div className="text-center py-8 text-gray-500 border-2 border-dashed border-gray-200 rounded-lg">
                    <Search className="h-8 w-8 mx-auto mb-2 text-gray-300" />
                    <p>No filters added yet.</p>
                    <p className="text-sm">Click "Add Filter" to start searching.</p>
                  </div>
                ) : (
                  localFilters.map((filter, index) => (
                    <div
                      key={filter.id}
                      className="flex items-start gap-3 p-4 bg-gray-50 rounded-lg border"
                    >
                      <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-3">
                        {/* Column Select */}
                        <div>
                          <Label className="text-xs text-gray-500 mb-1 block">Column</Label>
                          <Select
                            value={filter.columnId}
                            onValueChange={(value) => updateFilter(filter.id, { columnId: value })}
                          >
                            <SelectTrigger className="h-9">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {searchableColumns.map(col => (
                                <SelectItem key={col.id} value={col.id}>
                                  {col.title}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        {/* Operator Select */}
                        <div>
                          <Label className="text-xs text-gray-500 mb-1 block">Operator</Label>
                          <Select
                            value={filter.operator}
                            onValueChange={(value) => updateFilter(filter.id, { operator: value })}
                          >
                            <SelectTrigger className="h-9">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {getOperatorsForType(filter.columnType).map(op => (
                                <SelectItem key={op.value} value={op.value}>
                                  {op.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        {/* Value Input */}
                        <div>
                          <Label className="text-xs text-gray-500 mb-1 block">Value</Label>
                          {operatorNeedsValue(filter.operator) ? (
                            filter.columnType === 'date' ? (
                              operatorNeedsSecondValue(filter.operator) ? (
                                // "Between" — start + end date fields.
                                <div className="flex items-center gap-2">
                                  <Input
                                    type="date"
                                    className="h-9"
                                    value={filter.value}
                                    onChange={(e) => updateFilter(filter.id, { value: e.target.value })}
                                  />
                                  <span className="text-xs text-gray-400">to</span>
                                  <Input
                                    type="date"
                                    className="h-9"
                                    value={filter.value2 || ''}
                                    onChange={(e) => updateFilter(filter.id, { value2: e.target.value })}
                                  />
                                </div>
                              ) : (
                                <Input
                                  type="date"
                                  className="h-9"
                                  value={filter.value}
                                  onChange={(e) => updateFilter(filter.id, { value: e.target.value })}
                                />
                              )
                            ) : filter.columnType === 'numbers' ? (
                              operatorNeedsSecondValue(filter.operator) ? (
                                // "Between" — min + max number fields.
                                <div className="flex items-center gap-2">
                                  <Input
                                    type="number"
                                    className="h-9"
                                    placeholder="Min"
                                    value={filter.value}
                                    onChange={(e) => updateFilter(filter.id, { value: e.target.value })}
                                  />
                                  <span className="text-xs text-gray-400">to</span>
                                  <Input
                                    type="number"
                                    className="h-9"
                                    placeholder="Max"
                                    value={filter.value2 || ''}
                                    onChange={(e) => updateFilter(filter.id, { value2: e.target.value })}
                                  />
                                </div>
                              ) : (
                                <Input
                                  type="number"
                                  className="h-9"
                                  placeholder="Enter number..."
                                  value={filter.value}
                                  onChange={(e) => updateFilter(filter.id, { value: e.target.value })}
                                />
                              )
                            ) : (() => {
                              const uniqueVals = getUniqueValuesForColumn(filter.columnId, filter.columnType);
                              // While the board is still streaming, the value list is
                              // built only from the rows loaded so far — show a dropdown
                              // with a "loading more" note so the user knows more options
                              // are coming (instead of a misleadingly-short list).
                              if (uniqueVals.length > 0 || isLoading) {
                                return (
                                  <Select
                                    value={filter.value}
                                    onValueChange={(value) => updateFilter(filter.id, { value })}
                                  >
                                    <SelectTrigger className="h-9">
                                      <SelectValue placeholder={isLoading && uniqueVals.length === 0 ? 'Loading values…' : 'Select value...'} />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {uniqueVals.map(val => (
                                        <SelectItem key={val} value={val}>
                                          {val}
                                        </SelectItem>
                                      ))}
                                      {isLoading && (
                                        <div className="px-2 py-1.5 text-xs text-gray-500 flex items-center gap-1.5 border-t mt-1">
                                          <Loader className="h-3 w-3" /> Loading more options…
                                        </div>
                                      )}
                                    </SelectContent>
                                  </Select>
                                );
                              }
                              return (
                                <Input
                                  type="text"
                                  className="h-9"
                                  placeholder="Enter value..."
                                  value={filter.value}
                                  onChange={(e) => updateFilter(filter.id, { value: e.target.value })}
                                />
                              );
                            })()
                          ) : (
                            <div className="h-9 flex items-center text-sm text-gray-400 italic">
                              No value needed
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Remove Button */}
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-red-500 hover:text-red-700 hover:bg-red-50 mt-5"
                        onClick={() => removeFilter(filter.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))
                )}

                {/* Add Filter Button */}
                <Button
                  variant="outline"
                  className="w-full border-dashed"
                  onClick={addFilter}
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Add Filter
                </Button>
              </div>
            )}
          </div>

          <div className="border-t p-4">
            <div className="flex items-center justify-between w-full">
              <div className="flex gap-2">
                <Button
                  variant="ghost"
                  onClick={handleClearAll}
                  disabled={localFilters.length === 0}
                >
                  Clear All
                </Button>
                {boardSlug && localFilters.length > 0 && (
                  <Button
                    variant="outline"
                    onClick={() => setShowSaveDialog(true)}
                  >
                    <Save className="h-4 w-4 mr-2" />
                    Save Filter
                  </Button>
                )}
              </div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={onClose}>
                  Cancel
                </Button>
                <Button
                  onClick={handleApply}
                  className="bg-orange-600 hover:bg-orange-700"
                >
                  <Search className="h-4 w-4 mr-2" />
                  Apply Filters
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Save Filter Dialog */}
      <Dialog open={showSaveDialog} onOpenChange={setShowSaveDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Save className="h-5 w-5 text-orange-600" />
              Save Filter
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label htmlFor="filter-name">Filter Name</Label>
              <Input
                id="filter-name"
                placeholder="e.g., Active Cases This Month"
                value={saveFilterName}
                onChange={(e) => setSaveFilterName(e.target.value)}
                className="mt-1"
              />
            </div>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="save-default"
                checked={saveAsDefault}
                onChange={(e) => setSaveAsDefault(e.target.checked)}
                className="rounded border-gray-300"
              />
              <Label htmlFor="save-default" className="text-sm font-normal cursor-pointer">
                Set as default filter (auto-apply on page load)
              </Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowSaveDialog(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleSaveFilter}
              disabled={isSaving || !saveFilterName.trim()}
              className="bg-orange-600 hover:bg-orange-700"
            >
              {isSaving ? (
                <>
                  <Loader className="h-4 w-4 mr-2" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4 mr-2" />
                  Save Filter
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// Filter chip component to show active filters
interface ActiveFiltersProps {
  filters: SearchFilter[];
  onRemoveFilter: (filterId: string) => void;
  onClearAll: () => void;
  onEditFilters: () => void;
  savedFilterName?: string;
}

export function ActiveFilters({ filters, onRemoveFilter, onClearAll, onEditFilters, savedFilterName }: ActiveFiltersProps) {
  if (filters.length === 0) return null;

  const getOperatorLabel = (operator: string): string => {
    const allOperators = Object.values(OPERATORS_BY_TYPE).flat();
    const found = allOperators.find(op => op.value === operator);
    return found?.label || operator;
  };

  return (
    <div className="flex items-center gap-2 flex-wrap p-3 bg-orange-50 rounded-lg border border-orange-200">
      <span className="text-sm font-medium text-orange-700">
        {savedFilterName ? `${savedFilterName}:` : 'Active Filters:'}
      </span>
      {filters.map(filter => (
        <Badge
          key={filter.id}
          variant="secondary"
          className="bg-white border border-orange-200 text-orange-700 flex items-center gap-1 pr-1"
        >
          <span className="font-medium">{filter.columnName}</span>
          <span className="text-orange-500">{getOperatorLabel(filter.operator)}</span>
          {operatorNeedsValue(filter.operator) && (
            operatorNeedsSecondValue(filter.operator) ? (
              <span className="font-semibold">&quot;{filter.value}&quot; – &quot;{filter.value2 || ''}&quot;</span>
            ) : (
              <span className="font-semibold">&quot;{filter.value}&quot;</span>
            )
          )}
          <button
            onClick={() => onRemoveFilter(filter.id)}
            className="ml-1 p-0.5 hover:bg-orange-100 rounded"
          >
            <X className="h-3 w-3" />
          </button>
        </Badge>
      ))}
      <Button
        variant="ghost"
        size="sm"
        className="text-orange-600 hover:text-orange-700 h-6 px-2"
        onClick={onEditFilters}
      >
        Edit
      </Button>
      <Button
        variant="ghost"
        size="sm"
        className="text-gray-500 hover:text-gray-700 h-6 px-2"
        onClick={onClearAll}
      >
        Clear all
      </Button>
    </div>
  );
}

// Utility function to apply filters to items
export function applyFiltersToItems(items: any[], filters: SearchFilter[]): any[] {
  if (filters.length === 0) return items;

  return items.filter(item => {
    // Item must match ALL filters (AND logic)
    return filters.every(filter => {
      const columnValue = item.column_values?.find((cv: any) => cv.id === filter.columnId);

      // Get the text value from column
      let textValue = '';
      if (columnValue) {
        // Checkbox columns: text is "v" (checked) or "" (unchecked) - convert to Yes/No
        if (columnValue.type === 'checkbox') {
          textValue = columnValue.text === 'v' ? 'Yes' : 'No';
        } else if (columnValue.text) {
          textValue = columnValue.text;
        } else if (columnValue.display_value) {
          textValue = columnValue.display_value;
        } else if (columnValue.value) {
          try {
            const parsed = JSON.parse(columnValue.value);
            if (typeof parsed === 'string') {
              textValue = parsed;
            } else if (parsed.label) {
              textValue = parsed.label; // For status columns
            } else if (parsed.text) {
              textValue = parsed.text;
            } else if (parsed.date) {
              textValue = parsed.date; // For date columns
            } else if (parsed.checked !== undefined) {
              textValue = parsed.checked === 'true' || parsed.checked === true ? 'Yes' : 'No';
            }
          } catch {
            textValue = columnValue.value;
          }
        }
      }

      const lowerTextValue = textValue.toLowerCase();
      const lowerFilterValue = filter.value.toLowerCase();

      switch (filter.operator) {
        case 'contains':
          return lowerTextValue.includes(lowerFilterValue);

        case 'equals':
          return lowerTextValue === lowerFilterValue;

        case 'not_equals':
          return lowerTextValue !== lowerFilterValue;

        case 'starts_with':
          return lowerTextValue.startsWith(lowerFilterValue);

        case 'ends_with':
          return lowerTextValue.endsWith(lowerFilterValue);

        case 'is_empty':
          return !textValue || textValue.trim() === '';

        case 'is_not_empty':
          return textValue && textValue.trim() !== '';

        case 'greater_than':
          return parseFloat(textValue) > parseFloat(filter.value);

        case 'less_than':
          return parseFloat(textValue) < parseFloat(filter.value);

        case 'before': {
          if (!textValue) return false;
          const itemDate = new Date(textValue);
          const filterDate = new Date(filter.value);
          return itemDate < filterDate;
        }

        case 'after': {
          if (!textValue) return false;
          const itemDate = new Date(textValue);
          const filterDate = new Date(filter.value);
          return itemDate > filterDate;
        }

        case 'next_7_days': {
          if (!textValue) return false;
          const itemDate = new Date(textValue);
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          const next7 = new Date(today);
          next7.setDate(next7.getDate() + 7);
          return itemDate >= today && itemDate <= next7;
        }

        case 'next_30_days': {
          if (!textValue) return false;
          const itemDate = new Date(textValue);
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          const next30 = new Date(today);
          next30.setDate(next30.getDate() + 30);
          return itemDate >= today && itemDate <= next30;
        }

        case 'last_7_days': {
          if (!textValue) return false;
          const itemDate = new Date(textValue);
          const today = new Date();
          today.setHours(23, 59, 59, 999);
          const last7 = new Date(today);
          last7.setDate(last7.getDate() - 7);
          return itemDate >= last7 && itemDate <= today;
        }

        case 'last_30_days': {
          if (!textValue) return false;
          const itemDate = new Date(textValue);
          const today = new Date();
          today.setHours(23, 59, 59, 999);
          const last30 = new Date(today);
          last30.setDate(last30.getDate() - 30);
          return itemDate >= last30 && itemDate <= today;
        }

        case 'between': {
          if (!textValue) return false;
          const lo = filter.value;
          const hi = filter.value2 || '';
          if (!lo || !hi) return false;
          if (filter.columnType === 'date') {
            const itemDate = new Date(textValue);
            const start = new Date(lo);
            const end = new Date(hi);
            // Inclusive of the whole end day so a same-day appt isn't excluded.
            end.setHours(23, 59, 59, 999);
            return itemDate >= start && itemDate <= end;
          }
          // Numbers (and any other numeric-ish column): inclusive numeric range.
          const num = parseFloat(textValue);
          const loNum = parseFloat(lo);
          const hiNum = parseFloat(hi);
          if (isNaN(num) || isNaN(loNum) || isNaN(hiNum)) return false;
          return num >= loNum && num <= hiNum;
        }

        default:
          return true;
      }
    });
  });
}

// Hook to fetch and apply default filter
export function useDefaultFilter(boardSlug: string | undefined) {
  const [defaultFilter, setDefaultFilter] = useState<SavedFilter | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!boardSlug) return;

    const fetchDefault = async () => {
      setIsLoading(true);
      try {
        const response = await fetch(`/api/stakeholder/saved-filters?boardSlug=${boardSlug}`, {
          credentials: 'include'
        });
        if (response.ok) {
          const data = await response.json();
          const defaultOne = data.filters?.find((f: SavedFilter) => f.isDefault);
          setDefaultFilter(defaultOne || null);
        }
      } catch (error) {
        console.error('Error fetching default filter:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchDefault();
  }, [boardSlug]);

  return { defaultFilter, isLoading };
}
