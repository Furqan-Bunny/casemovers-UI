'use client';

import { toast } from 'sonner';
import { csrfHeaders } from '@/lib/csrf';

interface BoardData {
  items: any[];
  columns: any[];
}

interface BulkFile {
  assetId: string;
  itemId: string;
  /** Set for mirror files (asset lives on a linked board — see file-cell / bulk route). */
  mirrorItemId?: string;
  mirrorColumnId?: string;
}

/**
 * Extract file references from selected rows of a board.
 */
export function extractFilesFromSelectedRows(
  board: BoardData,
  selectedIds: Set<string>
): BulkFile[] {
  const files: BulkFile[] = [];

  board.items
    .filter(item => selectedIds.has(item.id))
    .forEach(item => {
      // Detect files from the CELL VALUE type ('file'), not the column metadata type.
      // Mirror / cross-client columns render files even though their column `type` isn't
      // 'file', so keying off column metadata missed them (button + extraction both failed).
      (item.column_values || []).forEach((cv: any) => {
        if (cv?.type === 'file' && cv.value && cv.value !== 'null') {
          try {
            const parsed = JSON.parse(cv.value);
            if (parsed.files?.length) {
              files.push(
                ...parsed.files.map((f: any) => ({
                  assetId: String(f.assetId),
                  itemId: String(item.id),
                }))
              );
            }
          } catch {
            // skip unparseable
          }
        }
      });
    });

  return files;
}

/**
 * POST files list to bulk endpoint, download the resulting ZIP.
 * `silent` suppresses the success/skip toast.
 */
export async function downloadFilesAsZip(
  files: BulkFile[],
  filename = 'files.zip',
  silent = false
): Promise<void> {
  if (files.length === 0) {
    toast.error('No files found in selected rows');
    return;
  }

  try {
    const response = await fetch('/api/stakeholder/files/bulk', {
      method: 'POST',
      headers: csrfHeaders({ 'Content-Type': 'application/json' }),
      credentials: 'include',
      body: JSON.stringify({ files }),
    });

    if (!response.ok) {
      if (response.status === 401) {
        toast.error('Session expired. Please log in again.');
        return;
      }
      const errorData = await response.json().catch(() => null);
      throw new Error(errorData?.error || 'Download failed');
    }

    const skipped = response.headers.get('X-Skipped-Files');
    const blob = await response.blob();

    // Trigger browser download
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    if (silent) return;
    if (skipped && parseInt(skipped) > 0) {
      toast.warning(`ZIP downloaded. ${skipped} file(s) were skipped due to access restrictions.`);
    } else {
      toast.success('ZIP downloaded successfully');
    }
  } catch (err: any) {
    console.error('Bulk download error:', err);
    toast.error(err.message || 'Failed to download files');
  }
}

