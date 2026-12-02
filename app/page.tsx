'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatedLogo } from '@/components/animated-logo';

export default function Home() {
  const router = useRouter();

  useEffect(() => {
    // Redirect to sign-in page after animation
    const timer = setTimeout(() => {
      router.push('/auth/signin');
    }, 3500); // Wait for animation to complete and show for 2-3 seconds

    return () => clearTimeout(timer);
  }, [router]);

  return <AnimatedLogo />;
}