import { Suspense } from 'react';
import { ChangePassword } from '../../_components/auth/auth-pages';
import { liveData } from '@/lib/v2/db';

export const dynamic = 'force-dynamic';

export default function Page() {
  return (
    <Suspense>
      <ChangePassword live={liveData()} />
    </Suspense>
  );
}
