'use client';

import Link from 'next/link';
import Image from 'next/image';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-4">
      <div className="max-w-md w-full text-center">
        <Link href="/">
          <Image
            src="/logo.png"
            alt="CaseMovers Logo"
            width={180}
            height={50}
            className="mx-auto mb-8"
          />
        </Link>

        <h1 className="text-7xl font-bold" style={{ color: '#1A365D' }}>
          404
        </h1>
        <h2 className="mt-4 text-2xl font-semibold text-gray-800">
          Page Not Found
        </h2>
        <p className="mt-3 text-gray-500">
          The page you're looking for doesn't exist or has been moved.
        </p>

        <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            href="/"
            className="inline-flex items-center justify-center px-6 py-3 rounded-lg text-white font-medium transition-colors"
            style={{ backgroundColor: '#2B8C82' }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#247a71')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#2B8C82')}
          >
            Go to Homepage
          </Link>
          <button
            onClick={() => window.history.back()}
            className="inline-flex items-center justify-center px-6 py-3 rounded-lg border border-gray-300 text-gray-700 font-medium hover:bg-gray-100 transition-colors"
          >
            Go Back
          </button>
        </div>
      </div>

      <p className="mt-16 text-sm text-gray-400">
        CaseMovers
      </p>
    </div>
  );
}
