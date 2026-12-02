import { Suspense } from 'react';
import { ForgotPassword } from '../../_components/auth/auth-pages';

export default function Page() {
  return (
    <Suspense>
      <ForgotPassword />
    </Suspense>
  );
}
