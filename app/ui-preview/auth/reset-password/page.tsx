import { Suspense } from 'react';
import { ResetPassword } from '../../_components/auth/auth-pages';

export default function Page() {
  return (
    <Suspense>
      <ResetPassword />
    </Suspense>
  );
}
