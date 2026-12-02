'use client';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { toast } from 'sonner';
import { CornerDownLeft, FileText } from 'lucide-react';
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { useNavEntries } from '@/lib/nav-registry';

// Ctrl/Cmd+K: jump to any page the sidebar offers this user. The list comes from
// the sidebar itself, so it carries the same role and permission filtering.
export function CommandPalette() {
  const router = useRouter();
  const entries = useNavEntries();
  const pathname = usePathname() || '';
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(o => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('cm:open-command-palette', onOpen);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('cm:open-command-palette', onOpen);
    };
  }, []);

  const groups = new Map<string, typeof entries>();
  entries.forEach(e => {
    const g = e.group || 'Pages';
    groups.set(g, [...(groups.get(g) || []), e]);
  });

  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandInput placeholder="Go to a page or board…" />
      <CommandList className="max-h-[420px]">
        <CommandEmpty>No page matches that name.</CommandEmpty>
        {Array.from(groups.entries()).map(([group, items]) => (
          <CommandGroup key={group} heading={group}>
            {items.map(item => (
              <CommandItem
                key={item.href}
                value={`${item.name} ${group}`}
                onSelect={() => {
                  setOpen(false);
                  if (pathname.startsWith('/ui-preview') && !item.href.startsWith('/ui-preview')) {
                    toast.info('This is the design preview with sample data', { description: 'Sign in to open real pages.' });
                    return;
                  }
                  router.push(item.href);
                }}
                className="group gap-2"
              >
                <FileText className="h-4 w-4 text-muted-foreground" />
                <span className="flex-1 truncate">{item.name}</span>
                <CornerDownLeft className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-data-[selected=true]:opacity-100" />
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
      <div className="flex items-center gap-3 border-t px-3 py-2 text-[11px] text-muted-foreground">
        <span><kbd className="rounded border px-1">↑</kbd> <kbd className="rounded border px-1">↓</kbd> to move</span>
        <span><kbd className="rounded border px-1">Enter</kbd> to open</span>
        <span><kbd className="rounded border px-1">Esc</kbd> to close</span>
      </div>
    </CommandDialog>
  );
}
