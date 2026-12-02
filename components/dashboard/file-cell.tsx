'use client';

import { useRef, useState } from 'react';
import { Eye, Plus, Trash2, Download, DownloadCloud, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { csrfHeaders } from '@/lib/csrf';
import { downloadFilesAsZip } from '@/lib/bulk-download';

import { Loader } from '@/components/ui/loader';
interface FileEntry {
  assetId: string | number;
  name: string;
  /**
   * Set when this file lives on a LINKED board and is surfaced here through a mirror
   * column (e.g. "Appt Note"). `mirrorItemId` is the source item that owns the asset;
   * `mirrorColumnId` is the mirror column on THIS item used to authorize the download.
   */
  mirrorItemId?: string;
  mirrorColumnId?: string;
  /**
   * Set by the server when this file column is withheld by a visibility gate (e.g. "Bill"
   * before "Bill Approved" = "Approved"). Rendered as a non-interactive "Pending approval"
   * placeholder — the real files are never sent and the download routes block them.
   */
  gatedPlaceholder?: boolean;
}

// Build the view/download URL for a file. Mirror files (from a linked board) carry
// extra params so the server can authorize them via this item + the mirror linkage.
function fileUrl(itemId: string, file: FileEntry): string {
  const params = new URLSearchParams({ itemId });
  if (file.mirrorItemId && file.mirrorColumnId) {
    params.set('mirrorItemId', String(file.mirrorItemId));
    params.set('mirrorColumnId', String(file.mirrorColumnId));
  }
  return `/api/stakeholder/files/${file.assetId}?${params.toString()}`;
}

interface FileCellProps {
  itemId: string;
  columnId: string;
  files: FileEntry[];
  /** Whether the admin allowed this user to add/delete files on this column. */
  canManage: boolean;
  /** Called after a successful upload/delete so the parent can reload the board. */
  onChanged?: () => void;
}

const ACCEPT = '.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv,.png,.jpg,.jpeg,.gif';
const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25MB

/**
 * Renders a Monday.com file column cell: existing files as download links,
 * plus (when allowed) an "Add file" button and per-file delete.
 * Files go straight to / from Monday.com — nothing is stored in our DB.
 */
export function FileCell({ itemId, columnId, files, canManage, onChanged }: FileCellProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadingAll, setDownloadingAll] = useState(false);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // reset so the same file can be re-selected later
    if (!file) return;
    if (file.size > MAX_FILE_SIZE) {
      toast.error('File exceeds the 25MB limit');
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('itemId', itemId);
      fd.append('columnId', columnId);
      const res = await fetch('/api/stakeholder/files/upload', {
        method: 'POST',
        headers: csrfHeaders(), // no Content-Type — browser sets the multipart boundary
        credentials: 'include',
        body: fd,
      });
      if (!res.ok) {
        const d = await res.json().catch(() => null);
        throw new Error(d?.error || 'Upload failed');
      }
      toast.success('File uploaded');
      onChanged?.();
    } catch (err: any) {
      toast.error(err.message || 'Failed to upload file');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (assetId: string | number) => {
    if (!confirm('Delete this file? This permanently removes it from Monday.com.')) return;
    setDeletingId(String(assetId));
    try {
      const res = await fetch(
        `/api/stakeholder/files/${assetId}?itemId=${encodeURIComponent(itemId)}&columnId=${encodeURIComponent(columnId)}`,
        {
          method: 'DELETE',
          headers: csrfHeaders(),
          credentials: 'include',
        }
      );
      if (!res.ok) {
        const d = await res.json().catch(() => null);
        throw new Error(d?.error || 'Delete failed');
      }
      toast.success('File deleted');
      onChanged?.();
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete file');
    } finally {
      setDeletingId(null);
    }
  };

  // Download a single file straight to disk (forces a save with the real filename,
  // instead of opening it inline in a new tab like the view link).
  const handleDownloadOne = async (file: FileEntry) => {
    setDownloadingId(String(file.assetId));
    try {
      const res = await fetch(fileUrl(itemId, file), { credentials: 'include' });
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name || 'file';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      toast.error(err.message || 'Failed to download file');
    } finally {
      setDownloadingId(null);
    }
  };

  // Download every file in this cell as a single ZIP (reuses the bulk-download route).
  // Mirror files live on other boards and aren't supported by the ZIP route, so when
  // any file is a mirror file we fall back to downloading each one individually.
  const handleDownloadAll = async () => {
    if (files.length === 0) return;
    setDownloadingAll(true);
    try {
      const hasMirror = files.some((f) => f.mirrorItemId && f.mirrorColumnId);
      if (hasMirror) {
        for (const f of files) {
          await handleDownloadOne(f);
        }
      } else {
        await downloadFilesAsZip(
          files.map((f) => ({ assetId: String(f.assetId), itemId: String(itemId) }))
        );
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to download files');
    } finally {
      setDownloadingAll(false);
    }
  };

  if (files.length === 0 && !canManage) {
    return <span className="text-gray-400">-</span>;
  }

  return (
    <div className="flex flex-col gap-1">
      {files.map((file, idx) =>
        file.gatedPlaceholder ? (
          <div
            key={`gated-${idx}`}
            className="flex items-center gap-1 min-w-0 text-amber-600"
            title="This file is awaiting approval before it can be viewed or downloaded"
          >
            <Lock className="h-3 w-3 shrink-0" />
            <span className="text-xs italic truncate">Pending approval</span>
          </div>
        ) : (
        <div key={`${file.assetId}-${idx}`} className="flex items-center gap-1 min-w-0">
          <a
            href={fileUrl(itemId, file)}
            target="_blank"
            rel="noopener noreferrer"
            title={file.name}
            className="text-purple-600 hover:text-purple-800 underline text-sm flex items-center gap-1 min-w-0"
          >
            <Eye className="h-3 w-3 shrink-0" />
            <span className="truncate">{file.name}</span>
          </a>
          <button
            type="button"
            onClick={() => handleDownloadOne(file)}
            disabled={downloadingId === String(file.assetId)}
            className="text-gray-400 hover:text-purple-600 p-0.5 disabled:opacity-50 shrink-0"
            title="Download file"
          >
            {downloadingId === String(file.assetId) ? (
              <Loader className="h-3 w-3" />
            ) : (
              <Download className="h-3 w-3" />
            )}
          </button>
          {canManage && (
            <button
              type="button"
              onClick={() => handleDelete(file.assetId)}
              disabled={deletingId === String(file.assetId)}
              className="text-gray-400 hover:text-red-600 p-0.5 disabled:opacity-50 shrink-0"
              title="Delete file"
            >
              {deletingId === String(file.assetId) ? (
                <Loader className="h-3 w-3" />
              ) : (
                <Trash2 className="h-3 w-3" />
              )}
            </button>
          )}
        </div>
      ))}

      {files.length > 1 && (
        <button
          type="button"
          onClick={handleDownloadAll}
          disabled={downloadingAll}
          className="text-xs text-purple-600 hover:text-purple-800 flex items-center gap-1 mt-0.5 disabled:opacity-50"
          title="Download all files as a ZIP"
        >
          {downloadingAll ? <Loader className="h-3 w-3" /> : <DownloadCloud className="h-3 w-3" />}
          {downloadingAll ? 'Preparing…' : `Download all (${files.length})`}
        </button>
      )}

      {canManage && (
        <>
          <input ref={inputRef} type="file" accept={ACCEPT} className="hidden" onChange={handleUpload} />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1 mt-0.5 disabled:opacity-50"
          >
            {uploading ? <Loader className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
            {uploading ? 'Uploading…' : 'Add file'}
          </button>
        </>
      )}
    </div>
  );
}
