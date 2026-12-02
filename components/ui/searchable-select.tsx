'use client'

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

export interface SearchableSelectOption {
  value: string
  label: string
}

// A drop-in replacement for a native <select> that renders the shared shadcn Select, so it
// inherits the built-in search box for long lists. Values must be non-empty strings (use a
// sentinel like "_none" for the "no selection" option — Radix Select disallows empty values).
export function SearchableSelect({
  value,
  onValueChange,
  options,
  placeholder,
  className,
  disabled,
  searchable,
}: {
  value?: string
  onValueChange: (value: string) => void
  options: SearchableSelectOption[]
  placeholder?: string
  className?: string
  disabled?: boolean
  searchable?: boolean
}) {
  return (
    <Select value={value} onValueChange={onValueChange} disabled={disabled}>
      <SelectTrigger className={className}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent searchable={searchable}>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value} className="text-xs">
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
