import { Suspense } from 'react';
import { SignIn } from '../../_components/auth/auth-pages';
import { liveData } from '@/lib/v2/db';

export const dynamic = 'force-dynamic';

export default function Page() {
  return (
    <Suspense>
      <SignIn live={liveData()} />
    </Suspense>
  );
}
