import { Suspense } from 'react';
import { SignIn } from '../../_components/auth/auth-pages';

export default function Page() {
  return (
    <Suspense>
      <SignIn />
    </Suspense>
  );
}
