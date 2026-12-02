import { Skeleton } from '@/components/ui/skeleton';
import { BrandLoader } from '@/components/ui/loader';

/** Page-shaped placeholder shown while a route loads: header, stat row, and a panel with the brand loader. */
export function PageLoading({ label = 'Loading page' }: { label?: string }) {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-80 max-w-[60vw]" />
        </div>
        <Skeleton className="hidden h-9 w-32 sm:block" />
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map(i => (
          <div key={i} className="rounded-xl border bg-card p-5 shadow-surface">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="mt-3 h-7 w-16" />
            <Skeleton className="mt-3 h-3 w-full" />
          </div>
        ))}
      </div>
      <div className="relative overflow-hidden rounded-xl border bg-card shadow-surface">
        <div className="space-y-3 p-5 opacity-60">
          <Skeleton className="h-9 w-full" />
          {[0, 1, 2, 3, 4, 5].map(i => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
        <div className="absolute inset-0 flex items-center justify-center bg-card/40 backdrop-blur-[1px]">
          <div className="rounded-2xl border bg-card px-10 py-7 shadow-raised">
            <BrandLoader label={label} />
          </div>
        </div>
      </div>
    </div>
  );
}
