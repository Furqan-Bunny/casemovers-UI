'use client';

import { useEffect, useState } from 'react';

import { BrandLoader, Loader } from '@/components/ui/loader';
interface LoadingStep {
  label: string;
  threshold: number;
}

interface DashboardLoadingScreenProps {
  /** Controlled progress (0-100). If omitted, the screen auto-animates its own progress. */
  progress?: number;
  /** Override the steps shown. Defaults to the dashboard steps. */
  steps?: LoadingStep[];
  /** Heading shown above the steps. */
  heading?: string;
}

const DEFAULT_STEPS: LoadingStep[] = [
  { label: 'Authenticating your session', threshold: 0 },
  { label: 'Loading available cases', threshold: 10 },
  { label: 'Preparing your dashboard', threshold: 95 },
];

// Steps for the patient details page (loading a single patient's data).
export const PATIENT_LOADING_STEPS: LoadingStep[] = [
  { label: 'Fetching upcoming client appointments', threshold: 0 },
  { label: 'Syncing medical records & treatment notes', threshold: 35 },
  { label: 'Consolidating liens, bills & balances', threshold: 70 },
  { label: 'Preparing patient details', threshold: 95 },
];

export function DashboardLoadingScreen({ progress, steps, heading = 'Loading patient data' }: DashboardLoadingScreenProps) {
  const LOADING_STEPS = steps && steps.length > 0 ? steps : DEFAULT_STEPS;
  const isControlled = typeof progress === 'number';

  // When progress isn't controlled by the parent, animate it internally so the
  // steps advance on their own. Caps below 100% (the screen unmounts on load).
  const [autoProgress, setAutoProgress] = useState(0);

  useEffect(() => {
    if (isControlled) return;
    const interval = setInterval(() => {
      setAutoProgress((prev) => {
        if (prev >= 95) return 95;
        const step = prev < 60 ? 4 : prev < 85 ? 2 : 1;
        return Math.min(95, prev + step);
      });
    }, 200);
    return () => clearInterval(interval);
  }, [isControlled]);

  const currentProgress = isControlled ? (progress as number) : autoProgress;

  const activeStepIndex = LOADING_STEPS.reduce((active, step, index) => {
    return currentProgress >= step.threshold ? index : active;
  }, 0);

  return (
    <div className="flex min-h-[60vh] w-full flex-col items-center justify-center" aria-busy="true">
      <div className="w-full max-w-md rounded-2xl border bg-card px-8 py-8 shadow-raised">
        <div className="flex justify-center">
          <BrandLoader label={heading} />
        </div>

        <ol className="mt-7 space-y-3">
          {LOADING_STEPS.map((step, index) => {
            const isCompleted = index < activeStepIndex;
            const isActive = index === activeStepIndex;
            return (
              <li key={index} className="flex items-center gap-3 text-sm">
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors duration-300 ${
                    isCompleted
                      ? 'border-secondary-500 bg-secondary-500 text-white'
                      : isActive
                        ? 'border-secondary-500 bg-secondary-50 text-secondary-600'
                        : 'border-slate-200 bg-white text-slate-300'
                  }`}
                >
                  {isCompleted ? (
                    <svg viewBox="0 0 12 12" className="h-3 w-3" aria-hidden><path d="M2.5 6.2 5 8.5l4.5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  ) : isActive ? (
                    <Loader className="h-3 w-3" />
                  ) : (
                    <span className="h-1.5 w-1.5 rounded-full bg-current" />
                  )}
                </span>
                <span className={`transition-colors duration-300 ${isActive ? 'font-medium text-foreground' : isCompleted ? 'text-muted-foreground' : 'text-slate-400'}`}>
                  {step.label}
                </span>
              </li>
            );
          })}
        </ol>

        <div className="mt-7 flex items-center gap-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full transition-all duration-500 ease-out"
              style={{ width: `${currentProgress}%`, background: 'linear-gradient(90deg, #1A365D, #247A71)' }}
            />
          </div>
          <span className="w-9 text-right text-xs font-medium tabular text-muted-foreground">{Math.round(currentProgress)}%</span>
        </div>
      </div>
    </div>
  );
}
