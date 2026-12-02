'use client';

import * as React from 'react';
import { useState, useRef, useEffect, useCallback } from 'react';
import { useMondayUsers } from '@/hooks/use-monday-users';
import { cn } from '@/lib/utils';

interface MentionTextareaProps {
  clientId?: string | null;
  value?: string;
  onChange?: (e: { target: { value: string } }) => void;
  onKeyDown?: (e: React.KeyboardEvent) => void;
  className?: string;
  placeholder?: string;
  disabled?: boolean;
  rows?: number;
}

interface MentionUser {
  id: string;
  name: string;
  email?: string;
  photo?: string;
}

// Canonical mention markup used in the stored value (and parsed by the backend)
const MENTION_RE = /@\[([^\]]+)\]\((\d+)\)/g;

const MentionTextarea = React.forwardRef<HTMLDivElement, MentionTextareaProps>(
  ({ clientId, value, onChange, onKeyDown, className, placeholder, disabled, rows }, ref) => {
    const { users, clientName, loading, fetchUsers } = useMondayUsers(clientId);
    const [showDropdown, setShowDropdown] = useState(false);
    const [filter, setFilter] = useState('');
    const [selectedIndex, setSelectedIndex] = useState(0);
    const [isEmpty, setIsEmpty] = useState(!value);

    const editorRef = useRef<HTMLDivElement | null>(null);
    const dropdownRef = useRef<HTMLDivElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    // The active "@query" being typed: which text node + offset of the '@'
    const activeQuery = useRef<{ node: Text; atOffset: number; query: string } | null>(null);

    const setRefs = useCallback(
      (node: HTMLDivElement | null) => {
        editorRef.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) (ref as React.MutableRefObject<HTMLDivElement | null>).current = node;
      },
      [ref]
    );

    const filteredUsers = React.useMemo(() => {
      if (!filter) return users.slice(0, 6);
      const lower = filter.toLowerCase();
      return users
        .filter(u => u.name.toLowerCase().includes(lower) || (u.email || '').toLowerCase().includes(lower))
        .slice(0, 6);
    }, [users, filter]);

    // --- DOM <-> canonical value helpers ---
    const buildChip = useCallback((user: MentionUser): HTMLSpanElement => {
      const span = document.createElement('span');
      span.contentEditable = 'false';
      span.dataset.mentionId = user.id;
      span.dataset.mentionName = user.name;
      span.className = 'mention-chip';
      span.textContent = `@${user.name}`;
      // Inline styles so it looks like a pill without relying on global CSS
      span.style.cssText =
        'display:inline-block;background:#e0f2f1;color:#1f6e66;border-radius:9999px;padding:0 6px;margin:0 1px;font-weight:500;white-space:nowrap;';
      return span;
    }, []);

    const serialize = useCallback((): string => {
      const el = editorRef.current;
      if (!el) return '';
      let out = '';
      const walk = (node: ChildNode) => {
        if (node.nodeType === Node.TEXT_NODE) {
          out += (node.textContent || '').replace(/ /g, ' ');
        } else if (node.nodeType === Node.ELEMENT_NODE) {
          const elem = node as HTMLElement;
          if (elem.dataset.mentionId) {
            out += `@[${elem.dataset.mentionName}](${elem.dataset.mentionId})`;
          } else if (elem.tagName === 'BR') {
            out += '\n';
          } else {
            if (elem.tagName === 'DIV' && out.length > 0 && !out.endsWith('\n')) out += '\n';
            elem.childNodes.forEach(walk);
          }
        }
      };
      el.childNodes.forEach(walk);
      return out;
    }, []);

    // Render a canonical "@[Name](id)" string into the editor DOM (used on init / external reset)
    const renderValue = useCallback((val: string) => {
      const el = editorRef.current;
      if (!el) return;
      el.innerHTML = '';
      let last = 0;
      let m: RegExpExecArray | null;
      MENTION_RE.lastIndex = 0;
      while ((m = MENTION_RE.exec(val)) !== null) {
        if (m.index > last) el.appendChild(document.createTextNode(val.slice(last, m.index)));
        el.appendChild(buildChip({ id: m[2], name: m[1] }));
        last = MENTION_RE.lastIndex;
      }
      if (last < val.length) el.appendChild(document.createTextNode(val.slice(last)));
    }, [buildChip]);

    const emitChange = useCallback(() => {
      const val = serialize();
      setIsEmpty(val.trim().length === 0);
      onChange?.({ target: { value: val } });
    }, [serialize, onChange]);

    // Sync external value → DOM only when it genuinely differs (e.g. reset to '' after submit).
    // Our own edits set value === serialize(), so this won't re-render mid-typing (no caret jump).
    useEffect(() => {
      const current = serialize();
      if ((value ?? '') !== current) {
        renderValue(value ?? '');
        setIsEmpty(!(value ?? '').trim());
      }
    }, [value, serialize, renderValue]);

    // Detect the "@query" at the caret
    const detectMention = useCallback(() => {
      const sel = window.getSelection();
      if (!sel || !sel.isCollapsed || sel.rangeCount === 0) { activeQuery.current = null; setShowDropdown(false); return; }
      const range = sel.getRangeAt(0);
      const node = range.startContainer;
      if (node.nodeType !== Node.TEXT_NODE || !editorRef.current?.contains(node)) {
        activeQuery.current = null; setShowDropdown(false); return;
      }
      const textNode = node as Text;
      const offset = range.startOffset;
      const before = (textNode.textContent || '').substring(0, offset);
      const atIndex = before.lastIndexOf('@');
      if (atIndex === -1) { activeQuery.current = null; setShowDropdown(false); return; }
      const charBefore = atIndex > 0 ? before[atIndex - 1] : ' ';
      if (!(charBefore === ' ' || charBefore === ' ' || charBefore === '\n' || atIndex === 0)) {
        activeQuery.current = null; setShowDropdown(false); return;
      }
      const query = before.substring(atIndex + 1);
      if (query.includes(' ')) { activeQuery.current = null; setShowDropdown(false); return; }
      activeQuery.current = { node: textNode, atOffset: atIndex, query };
      setFilter(query);
      setSelectedIndex(0);
      setShowDropdown(true);
      fetchUsers();
    }, [fetchUsers]);

    const insertMention = useCallback((user: MentionUser) => {
      const ctx = activeQuery.current;
      const el = editorRef.current;
      if (!ctx || !el) return;
      const { node, atOffset, query } = ctx;
      const full = node.textContent || '';
      const beforeText = full.substring(0, atOffset);
      const afterText = full.substring(atOffset + 1 + query.length);

      node.textContent = beforeText;
      const chip = buildChip(user);
      const spaceNode = document.createTextNode(' ' + afterText);
      const parent = node.parentNode;
      if (!parent) return;
      parent.insertBefore(spaceNode, node.nextSibling);
      parent.insertBefore(chip, spaceNode);

      // Caret right after the inserted nbsp
      const sel = window.getSelection();
      if (sel) {
        const r = document.createRange();
        r.setStart(spaceNode, 1);
        r.collapse(true);
        sel.removeAllRanges();
        sel.addRange(r);
      }

      setShowDropdown(false);
      setFilter('');
      activeQuery.current = null;
      emitChange();
      el.focus();
    }, [buildChip, emitChange]);

    const handleInput = useCallback(() => {
      emitChange();
      detectMention();
    }, [emitChange, detectMention]);

    const handleKeyUp = useCallback(() => {
      // Re-evaluate mention context on caret moves (arrows/click handled separately)
      if (!showDropdown) detectMention();
    }, [showDropdown, detectMention]);

    const handleKeyDown = useCallback(
      (e: React.KeyboardEvent) => {
        if (showDropdown && filteredUsers.length > 0) {
          if (e.key === 'ArrowDown') { e.preventDefault(); setSelectedIndex(i => (i + 1) % filteredUsers.length); return; }
          if (e.key === 'ArrowUp') { e.preventDefault(); setSelectedIndex(i => (i - 1 + filteredUsers.length) % filteredUsers.length); return; }
          if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); insertMention(filteredUsers[selectedIndex]); return; }
          if (e.key === 'Escape') { e.preventDefault(); setShowDropdown(false); return; }
        }
        onKeyDown?.(e);
      },
      [showDropdown, filteredUsers, selectedIndex, insertMention, onKeyDown]
    );

    // Close dropdown on outside click
    useEffect(() => {
      if (!showDropdown) return;
      const handleClick = (e: MouseEvent) => {
        if (containerRef.current && !containerRef.current.contains(e.target as Node)) setShowDropdown(false);
      };
      document.addEventListener('mousedown', handleClick);
      return () => document.removeEventListener('mousedown', handleClick);
    }, [showDropdown]);

    useEffect(() => {
      if (!showDropdown || !dropdownRef.current) return;
      const item = dropdownRef.current.children[selectedIndex] as HTMLElement;
      if (item) item.scrollIntoView({ block: 'nearest' });
    }, [selectedIndex, showDropdown]);

    return (
      <div ref={containerRef} className="relative w-full">
        <div
          ref={setRefs}
          contentEditable={!disabled}
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          onInput={handleInput}
          onKeyUp={handleKeyUp}
          onKeyDown={handleKeyDown}
          onMouseUp={() => detectMention()}
          style={rows ? { minHeight: `${rows * 1.6 + 0.75}em` } : undefined}
          className={cn(
            'w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
            'whitespace-pre-wrap break-words overflow-y-auto',
            disabled && 'cursor-not-allowed opacity-50',
            className
          )}
        />
        {isEmpty && placeholder && (
          <div className="pointer-events-none absolute left-3 top-2 text-sm text-muted-foreground">
            {placeholder}
          </div>
        )}
        {showDropdown && (
          <div
            ref={dropdownRef}
            className="absolute left-0 right-0 z-50 mt-1 max-h-[220px] overflow-y-auto rounded-md border bg-white shadow-lg"
          >
            {clientName && (
              <div className="border-b px-3 py-1.5 text-xs font-semibold text-gray-500 bg-gray-50">
                {clientName} — Monday.com Users
              </div>
            )}
            {loading ? (
              <div className="px-3 py-2 text-sm text-gray-500">Loading users...</div>
            ) : filteredUsers.length === 0 ? (
              <div className="px-3 py-2 text-sm text-gray-500">No users found</div>
            ) : (
              filteredUsers.map((user, idx) => (
                <button
                  key={user.id}
                  type="button"
                  className={cn(
                    'flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-gray-100',
                    idx === selectedIndex && 'bg-gray-100'
                  )}
                  onMouseDown={(e) => { e.preventDefault(); insertMention(user); }}
                  onMouseEnter={() => setSelectedIndex(idx)}
                >
                  {user.photo ? (
                    <img src={user.photo} alt="" className="h-6 w-6 rounded-full" />
                  ) : (
                    <div className="flex h-6 w-6 items-center justify-center rounded-full bg-gray-300 text-xs font-medium text-white">
                      {user.name.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{user.name}</div>
                    <div className="truncate text-xs text-gray-500">{user.email}</div>
                  </div>
                </button>
              ))
            )}
          </div>
        )}
      </div>
    );
  }
);

MentionTextarea.displayName = 'MentionTextarea';

export { MentionTextarea };
export type { MentionTextareaProps };
