'use client';

import * as React from 'react';
import { Paperclip, Eye, Download, Trash2, Upload, Lock, FileText, Archive } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';

export interface PFile { name: string; gated?: boolean }

/* Files in one cell: view, download, download all, and (when allowed) add and delete.
   Gated files show a lock until someone approves them. */
export function FileCell({ files, canManage, onChange }: { files: PFile[]; canManage: boolean; onChange: (f: PFile[]) => void }) {
  const input = React.useRef<HTMLInputElement>(null);
  const [del, setDel] = React.useState<string | null>(null);
  const open = files.filter(f => !f.gated);
  if (!files.length && !canManage) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <>
      <Popover>
        <PopoverTrigger asChild>
          <button onClick={e => e.stopPropagation()} className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 hover:bg-blue-100">
            {files.length ? <><Paperclip className="h-3 w-3" /> {files.length} file{files.length > 1 ? 's' : ''}</> : <><Upload className="h-3 w-3" /> Add</>}
            {files.some(f => f.gated) && <Lock className="h-3 w-3 text-amber-600" />}
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-72 p-2" onClick={e => e.stopPropagation()}>
          {files.length === 0 && <p className="px-2 py-1.5 text-xs text-muted-foreground">No files yet.</p>}
          {files.map(f => (
            <div key={f.name} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent">
              {f.gated ? (
                <>
                  <Lock className="h-4 w-4 shrink-0 text-amber-600" />
                  <span className="flex-1 truncate text-muted-foreground">Pending approval</span>
                </>
              ) : (
                <>
                  <FileText className="h-4 w-4 shrink-0 text-rose-600" />
                  <button className="flex-1 truncate text-left hover:underline" onClick={() => toast(`Opening ${f.name} in a new tab (preview)`)}>{f.name}</button>
                  <button className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground" title="View" aria-label={`View ${f.name}`} onClick={() => toast(`Opening ${f.name} in a new tab (preview)`)}><Eye className="h-3.5 w-3.5" /></button>
                  <button className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground" title="Download" aria-label={`Download ${f.name}`} onClick={() => toast.success(`Downloaded ${f.name} (preview)`)}><Download className="h-3.5 w-3.5" /></button>
                  {canManage && (
                    <button className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-rose-600" title="Delete" aria-label={`Delete ${f.name}`} onClick={() => setDel(f.name)}><Trash2 className="h-3.5 w-3.5" /></button>
                  )}
                </>
              )}
            </div>
          ))}
          <div className="mt-1 flex gap-1 border-t pt-1">
            {open.length > 1 && (
              <Button size="sm" variant="ghost" className="flex-1 justify-start" onClick={() => toast.success(`Downloading ${open.length} files as a ZIP (preview)`)}>
                <Archive className="h-3.5 w-3.5" /> Download all ({open.length})
              </Button>
            )}
            {canManage && (
              <Button size="sm" variant="ghost" className="flex-1 justify-start" onClick={() => input.current?.click()}>
                <Upload className="h-3.5 w-3.5" /> Add file
              </Button>
            )}
          </div>
          <input
            ref={input}
            type="file"
            className="hidden"
            onChange={e => {
              const f = e.target.files?.[0];
              if (!f) return;
              if (f.size > 25 * 1024 * 1024) { toast.error('File exceeds the 25MB limit'); return; }
              onChange([...files, { name: f.name }]);
              toast.success('File uploaded (preview)');
              e.target.value = '';
            }}
          />
        </PopoverContent>
      </Popover>
      <AlertDialog open={!!del} onOpenChange={o => !o && setDel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {del}?</AlertDialogTitle>
            <AlertDialogDescription>The file is removed from the Monday.com item for everyone. This is recorded in the activity log.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-rose-600 hover:bg-rose-700" onClick={() => { onChange(files.filter(f => f.name !== del)); toast.success('File deleted (preview)'); setDel(null); }}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
