import { Suspense } from 'react';
import { ChangePassword } from '../../_components/auth/auth-pages';

export default function Page() {
  return (
    <Suspense>
      <ChangePassword />
    </Suspense>
  );
}
