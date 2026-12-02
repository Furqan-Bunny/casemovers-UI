import './globals.css';
import type { Metadata } from 'next';
import { IBM_Plex_Sans } from 'next/font/google';
import { AuthProvider } from '@/contexts/auth-context';
import { Toaster } from 'sonner';
import Script from 'next/script';

const plex = IBM_Plex_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'CaseMovers',
  description: 'Professional case management portal for injury cases',
  icons: {
    icon: '/favicon.png',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={plex.variable}>
      <body className="font-sans overflow-x-hidden">
        <AuthProvider>
          {children}
          <Toaster richColors closeButton position="top-right" toastOptions={{ className: 'font-sans' }} />
        </AuthProvider>
        <Script src="/extension-sso-helper.js" strategy="afterInteractive" />
        <Script src="/extension-reverse-sso.js" strategy="afterInteractive" />
      </body>
    </html>
  );
}