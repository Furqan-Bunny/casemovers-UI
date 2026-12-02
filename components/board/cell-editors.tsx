'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Check, X } from 'lucide-react';

interface EditorProps {
  value: string;
  onSave: (value: string) => void;
  onCancel: () => void;
  options?: string[];
  inputType?: string;
  placeholder?: string;
}

export function TextEditor({ value, onSave, onCancel, inputType = 'text', placeholder }: EditorProps) {
  const [localValue, setLocalValue] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);
  const saved = useRef(false);
  // Keep latest onSave in ref to avoid stale closures
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const doSave = useCallback(() => {
    if (saved.current) return;
    saved.current = true;
    onSaveRef.current(localValue);
  }, [localValue]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      doSave();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      saved.current = true; // prevent blur from saving after cancel
      onCancel();
    }
  };

  return (
    <Input
      ref={inputRef}
      type={inputType}
      value={localValue}
      onChange={(e) => setLocalValue(e.target.value)}
      onKeyDown={handleKeyDown}
      onBlur={doSave}
      placeholder={placeholder}
      className="h-8 text-sm px-2 py-1 w-full min-w-[100px]"
    />
  );
}

export function DateEditor({ value, onSave, onCancel }: EditorProps) {
  const [localValue, setLocalValue] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);
  const saved = useRef(false);
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const doSave = useCallback(() => {
    if (saved.current) return;
    saved.current = true;
    onSaveRef.current(localValue);
  }, [localValue]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      doSave();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      saved.current = true;
      onCancel();
    }
  };

  return (
    <Input
      ref={inputRef}
      type="date"
      value={localValue}
      onChange={(e) => setLocalValue(e.target.value)}
      onKeyDown={handleKeyDown}
      onBlur={doSave}
      className="h-8 text-sm px-2 py-1 w-full min-w-[120px]"
    />
  );
}

export function SelectEditor({ value, onSave, onCancel, options = [] }: EditorProps) {
  const [open, setOpen] = useState(true);

  const handleSelect = (newValue: string) => {
    onSave(newValue);
  };

  return (
    <Select
      value={value}
      onValueChange={handleSelect}
      open={open}
      onOpenChange={(isOpen) => {
        setOpen(isOpen);
        if (!isOpen) onCancel();
      }}
    >
      <SelectTrigger className="h-8 text-sm px-2 py-1 w-full min-w-[120px]">
        <SelectValue placeholder="Select..." />
      </SelectTrigger>
      <SelectContent className="max-h-[300px]">
        {options.map((option) => (
          <SelectItem key={option} value={option}>
            {option}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function LongTextEditor({ value, onSave, onCancel }: EditorProps) {
  const [localValue, setLocalValue] = useState(value);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    textareaRef.current?.focus();
    if (textareaRef.current) {
      const len = textareaRef.current.value.length;
      textareaRef.current.setSelectionRange(len, len);
    }
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onCancel();
    }
  };

  return (
    <Popover open={true} onOpenChange={(isOpen) => { if (!isOpen) onCancel(); }}>
      <PopoverTrigger asChild>
        <div className="w-full h-8 flex items-center text-sm text-gray-700 truncate cursor-pointer">
          {value || '-'}
        </div>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-3" align="start">
        <Textarea
          ref={textareaRef}
          value={localValue}
          onChange={(e) => setLocalValue(e.target.value)}
          onKeyDown={handleKeyDown}
          className="min-h-[100px] text-sm"
        />
        <div className="flex justify-end gap-2 mt-2">
          <Button variant="outline" size="sm" onClick={onCancel}>
            <X className="h-3 w-3 mr-1" />
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={() => onSave(localValue)}
            style={{ backgroundColor: '#1A365D' }}
            className="hover:opacity-90"
          >
            <Check className="h-3 w-3 mr-1" />
            Save
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
