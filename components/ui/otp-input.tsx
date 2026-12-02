'use client';

import { OTPInput, OTPInputContext } from "input-otp";
import { Dot } from "lucide-react";
import { cn } from "@/lib/utils";

interface OTPFormInputProps {
  value: string;
  onChange: (value: string) => void;
  maxLength?: number;
  className?: string;
  disabled?: boolean;
}

export function OTPFormInput({ 
  value, 
  onChange, 
  maxLength = 6,
  className,
  disabled = false
}: OTPFormInputProps) {
  return (
    <OTPInput
      maxLength={maxLength}
      value={value}
      onChange={onChange}
      disabled={disabled}
      containerClassName={cn("flex items-center gap-2", className)}
    >
      <OTPInputContext.Consumer>
        {({ slots }) => (
          <>
            <div className="flex gap-2">
              {slots.slice(0, 3).map((slot, index) => (
                <Slot key={index} {...slot} />
              ))}
            </div>
            <Dot className="h-4 w-4" />
            <div className="flex gap-2">
              {slots.slice(3).map((slot, index) => (
                <Slot key={index + 3} {...slot} />
              ))}
            </div>
          </>
        )}
      </OTPInputContext.Consumer>
    </OTPInput>
  );
}

function Slot(props: {
  char: string | null;
  isActive: boolean;
  hasFakeCaret: boolean;
}) {
  return (
    <div
      className={cn(
        "relative h-12 w-10 text-center text-sm transition-all",
        "flex items-center justify-center",
        "border-y border-r border-input first:rounded-l-md first:border-l last:rounded-r-md",
        props.isActive && "z-10 ring-2 ring-ring ring-offset-background"
      )}
    >
      {props.char && <div>{props.char}</div>}
      {props.hasFakeCaret && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="h-4 w-px animate-caret-blink bg-foreground duration-1000" />
        </div>
      )}
    </div>
  );
}