'use client';

import React from 'react';
import PhoneInput from 'react-phone-number-input';
import 'react-phone-number-input/style.css';
import { cn } from '@/lib/utils';

interface PhoneNumberInputProps {
  value: string;
  onChange: (value: string | undefined) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  error?: boolean;
}

export function PhoneNumberInput({ 
  value, 
  onChange, 
  placeholder = "Enter phone number",
  className,
  disabled = false,
  error = false
}: PhoneNumberInputProps) {
  return (
    <div className={cn("phone-input-wrapper", className)}>
      <PhoneInput
        international
        defaultCountry="PK"
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        disabled={disabled}
        className={cn(
          "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
          error && "border-red-500 focus-visible:ring-red-500"
        )}
      />
      <style jsx global>{`
        .phone-input-wrapper .PhoneInput {
          display: flex;
        }
        .phone-input-wrapper .PhoneInputInput {
          flex: 1;
          height: 40px;
          padding: 0 12px;
          border: none;
          background: transparent;
          outline: none;
        }
        .phone-input-wrapper .PhoneInputCountry {
          display: flex;
          align-items: center;
          padding: 0 8px;
        }
        .phone-input-wrapper .PhoneInputCountryIcon {
          width: 20px;
          height: 15px;
          margin-right: 8px;
        }
        .phone-input-wrapper .PhoneInputCountrySelectArrow {
          margin-left: 4px;
        }
      `}</style>
    </div>
  );
}