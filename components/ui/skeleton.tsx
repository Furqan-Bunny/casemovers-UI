import { cn } from '@/lib/utils';

function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('cm-skel rounded-md bg-slate-200/70', className)}
      {...props}
    />
  );
}

export { Skeleton };
