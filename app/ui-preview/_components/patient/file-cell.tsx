'use client';

import * as React from 'react';
import { Paperclip, Eye, Download, Trash2, Upload, Lock, FileText, Archive } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Loader } from '@/components/ui/loader';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { liveFetch } from '../live-api';

/** A file in a cell. Live mode: fileId is the item_files id (bytes in S3, reached through short-lived signed URLs). */
export interface PFile { name: string; gated?: boolean; fileId?: string }
/** Live mode: the item and file column the cell belongs to. */
export interface LiveFileTarget { itemId: string; columnId: string }

const MAX_BYTES = 25 * 1024 * 1024;

/** Signed URL for a file the viewer may see (logged on the server as a PHI file view). */
export async function signedFileUrl(fileId: string, inline: boolean) {
  return (await liveFetch<{ url: string; name: string }>(`/files/${encodeURIComponent(fileId)}${inline ? '?inline=1' : ''}`)).url;
}

/** Opens a live file in a new tab (the tab is opened first so popup blockers allow it). */
export async function openLiveFile(fileId: string) {
  const w = window.open('about:blank', '_blank');
  try {
    const url = await signedFileUrl(fileId, true);
    if (w) { w.opener = null; w.location.href = url; } else window.open(url, '_blank', 'noopener');
  } catch (e) {
    w?.close();
    toast.error(e instanceof Error ? e.message : 'Could not open the file.');
  }
}

export async function downloadLiveFile(fileId: string) {
  try {
    const url = await signedFileUrl(fileId, false);
    const a = document.createElement('a');
    a.href = url; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
  } catch (e) {
    toast.error(e instanceof Error ? e.message : 'Could not download the file.');
  }
}

/** Upload: presigned PUT straight to S3, then the server checks the object and records it. */
export async function uploadLiveFile(target: LiveFileTarget, file: File): Promise<PFile | null> {
  const mimeType = file.type || 'application/octet-stream';
  try {
    const up = await liveFetch<{ fileId: string; url: string; headers: Record<string, string> }>('/files/upload', 'POST', { ...target, fileName: file.name, mimeType, size: file.size });
    const put = await fetch(up.url, { method: 'PUT', headers: up.headers, body: file });
    if (!put.ok) throw new Error('The upload to storage failed. Please try again.');
    const done = await liveFetch<{ file: { name: string; fileId: string } }>('/files/confirm', 'POST', { ...target, fileId: up.fileId, fileName: file.name, mimeType });
    return done.file;
  } catch (e) {
    toast.error(e instanceof Error ? e.message : 'Upload failed.');
    return null;
  }
}

/* Files in one cell: view, download, download all, and (when allowed) add and delete.
   Gated files show a lock until someone approves them. */
export function FileCell({ files, canManage, onChange, live }: { files: PFile[]; canManage: boolean; onChange: (f: PFile[]) => void; live?: LiveFileTarget }) {
  const input = React.useRef<HTMLInputElement>(null);
  const [del, setDel] = React.useState<PFile | null>(null);
  const [busy, setBusy] = React.useState(false);
  const open = files.filter(f => !f.gated);
  if (!files.length && !canManage) return <span className="text-xs text-muted-foreground">—</span>;

  const view = (f: PFile) => (live && f.fileId ? openLiveFile(f.fileId) : toast(`Opening ${f.name} in a new tab (preview)`));
  const download = (f: PFile) => (live && f.fileId ? downloadLiveFile(f.fileId) : toast.success(`Downloaded ${f.name} (preview)`));
  const downloadAll = async () => {
    if (!live) { toast.success(`Downloading ${open.length} files as a ZIP (preview)`); return; }
    for (const f of open) if (f.fileId) { await downloadLiveFile(f.fileId); await new Promise(r => setTimeout(r, 400)); }
  };
  const remove = async (f: PFile) => {
    setDel(null);
    if (!live) { onChange(files.filter(x => x.name !== f.name)); toast.success('File deleted (preview)'); return; }
    if (!f.fileId) return;
    setBusy(true);
    try {
      await liveFetch(`/files/${encodeURIComponent(f.fileId)}`, 'DELETE');
      onChange(files.filter(x => x.fileId !== f.fileId));
      toast.success(`Deleted ${f.name}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not delete the file.');
    } finally {
      setBusy(false);
    }
  };
  const add = async (f: File) => {
    if (f.size > MAX_BYTES) { toast.error('File exceeds the 25MB limit'); return; }
    if (!live) { onChange([...files, { name: f.name }]); toast.success('File uploaded (preview)'); return; }
    setBusy(true);
    const saved = await uploadLiveFile(live, f);
    setBusy(false);
    if (saved) { onChange([...files, saved]); toast.success(`Uploaded ${saved.name}`); }
  };

  return (
    <>
      <Popover>
        <PopoverTrigger asChild>
          <button onClick={e => e.stopPropagation()} className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 hover:bg-blue-100">
            {busy ? <Loader className="h-3 w-3" /> : files.length ? <Paperclip className="h-3 w-3" /> : <Upload className="h-3 w-3" />}
            {files.length ? <>{files.length} file{files.length > 1 ? 's' : ''}</> : 'Add'}
            {files.some(f => f.gated) && <Lock className="h-3 w-3 text-amber-600" />}
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-72 p-2" onClick={e => e.stopPropagation()}>
          {files.length === 0 && <p className="px-2 py-1.5 text-xs text-muted-foreground">No files yet.</p>}
          {files.map(f => (
            <div key={f.fileId ?? f.name} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent">
              {f.gated ? (
                <>
                  <Lock className="h-4 w-4 shrink-0 text-amber-600" />
                  <span className="flex-1 truncate text-muted-foreground">Pending approval</span>
                </>
              ) : (
                <>
                  <FileText className="h-4 w-4 shrink-0 text-rose-600" />
                  <button className="flex-1 truncate text-left hover:underline" onClick={() => view(f)} title={f.name}>{f.name}</button>
                  <button className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground" title="View" aria-label={`View ${f.name}`} onClick={() => view(f)}><Eye className="h-3.5 w-3.5" /></button>
                  <button className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground" title="Download" aria-label={`Download ${f.name}`} onClick={() => download(f)}><Download className="h-3.5 w-3.5" /></button>
                  {canManage && (
                    <button className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-rose-600" title="Delete" aria-label={`Delete ${f.name}`} disabled={busy} onClick={() => setDel(f)}><Trash2 className="h-3.5 w-3.5" /></button>
                  )}
                </>
              )}
            </div>
          ))}
          <div className="mt-1 flex gap-1 border-t pt-1">
            {open.length > 1 && (
              <Button size="sm" variant="ghost" className="flex-1 justify-start" onClick={downloadAll}>
                <Archive className="h-3.5 w-3.5" /> Download all ({open.length})
              </Button>
            )}
            {canManage && (
              <Button size="sm" variant="ghost" className="flex-1 justify-start" disabled={busy} onClick={() => input.current?.click()}>
                {busy ? <Loader className="h-3.5 w-3.5" /> : <Upload className="h-3.5 w-3.5" />} {busy ? 'Working…' : 'Add file'}
              </Button>
            )}
          </div>
          <input
            ref={input}
            type="file"
            className="hidden"
            accept={live ? '.pdf,.png,.jpg,.jpeg,.gif,.webp,.heic,.tif,.tiff,.txt,.csv,.doc,.docx,.xls,.xlsx,.zip,.dcm' : undefined}
            onChange={e => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) add(f);
            }}
          />
        </PopoverContent>
      </Popover>
      <AlertDialog open={!!del} onOpenChange={o => !o && setDel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {del?.name}?</AlertDialogTitle>
            <AlertDialogDescription>The file is removed from the {live ? '' : 'Monday.com '}item for everyone. This is recorded in the activity log.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-rose-600 hover:bg-rose-700" onClick={() => del && remove(del)}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
