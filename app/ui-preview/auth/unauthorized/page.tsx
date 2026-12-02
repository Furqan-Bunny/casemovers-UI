import { Suspense } from 'react';
import { Unauthorized } from '../../_components/auth/auth-pages';

export default function Page() {
  return (
    <Suspense>
      <Unauthorized />
    </Suspense>
  );
}
