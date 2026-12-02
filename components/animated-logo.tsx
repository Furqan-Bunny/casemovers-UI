'use client';

import { useEffect, useState } from 'react';

export function AnimatedLogo() {
  const [visibleLetters, setVisibleLetters] = useState(0);
  const text = "CaseMovers";
  const letters = text.split('');

  useEffect(() => {
    const timer = setTimeout(() => {
      if (visibleLetters < letters.length) {
        setVisibleLetters(visibleLetters + 1);
      }
    }, 300); // Delay between each letter

    return () => clearTimeout(timer);
  }, [visibleLetters, letters.length]);

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-gradient-to-br from-blue-50 via-white to-purple-50">
      <div className="relative">
        {/* Main text */}
        <h1 className="text-6xl md:text-8xl font-bold tracking-tight">
          {letters.map((letter, index) => (
            <span
              key={index}
              className={`inline-block transition-all duration-500 ease-out ${
                index < visibleLetters
                  ? 'opacity-100 transform translate-y-0'
                  : 'opacity-0 transform translate-y-4'
              }`}
              style={{
                color: index < visibleLetters ? '#3B82F6' : '#E5E7EB',
                textShadow: index < visibleLetters 
                  ? '0 4px 12px rgba(59, 130, 246, 0.3), 0 2px 4px rgba(139, 92, 246, 0.2)' 
                  : 'none',
              }}
            >
              {letter}
            </span>
          ))}
        </h1>
        
        {/* Animated underline that syncs with text */}
        <div className="absolute -bottom-4 left-0 right-0 h-0.5 overflow-hidden">
          <div 
            className="h-full bg-blue-500 transition-all duration-300 ease-out"
            style={{ 
              width: `${(visibleLetters / letters.length) * 100}%`,
              boxShadow: '0 0 10px rgba(59, 130, 246, 0.5)'
            }}
          />
        </div>
        
        {/* Redirecting text with italic styling */}
        <div className={`mt-16 transition-all duration-700 transform ${
          visibleLetters === letters.length ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
        }`}>
          <p className="text-center text-gray-500 font-light italic tracking-wider text-lg">
            Redirecting to sign in...
          </p>
        </div>
      </div>
      
      {/* Background decorative elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-20 left-20 w-72 h-72 bg-blue-200 rounded-full mix-blend-multiply filter blur-xl opacity-20 animate-blob" />
        <div className="absolute top-40 right-20 w-72 h-72 bg-purple-200 rounded-full mix-blend-multiply filter blur-xl opacity-20 animate-blob animation-delay-2000" />
        <div className="absolute -bottom-20 left-1/2 w-72 h-72 bg-pink-200 rounded-full mix-blend-multiply filter blur-xl opacity-20 animate-blob animation-delay-4000" />
      </div>
    </div>
  );
}