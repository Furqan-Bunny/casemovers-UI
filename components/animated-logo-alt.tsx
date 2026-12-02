'use client';

import { useEffect, useState } from 'react';

export function AnimatedLogoAlt() {
  const [visibleLetters, setVisibleLetters] = useState(0);
  const [showGlow, setShowGlow] = useState(false);
  const text = "CaseMovers";
  const letters = text.split('');

  useEffect(() => {
    const timer = setTimeout(() => {
      if (visibleLetters < letters.length) {
        setVisibleLetters(visibleLetters + 1);
      } else {
        setShowGlow(true);
      }
    }, 120);

    return () => clearTimeout(timer);
  }, [visibleLetters, letters.length]);

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 overflow-hidden">
      <div className="relative">
        {/* Glow effect behind text */}
        <div className={`absolute inset-0 blur-3xl transition-opacity duration-1000 ${
          showGlow ? 'opacity-40' : 'opacity-0'
        }`}>
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-gradient-to-r from-blue-600 via-purple-600 to-pink-600 rounded-full" />
        </div>

        {/* Main text with wave animation */}
        <h1 className="text-7xl md:text-9xl font-black tracking-tighter relative z-10">
          {letters.map((letter, index) => (
            <span
              key={index}
              className={`inline-block transition-all duration-700 ease-out ${
                index < visibleLetters
                  ? 'opacity-100 transform translate-y-0 rotate-0'
                  : 'opacity-0 transform translate-y-8 rotate-12'
              }`}
              style={{
                transitionDelay: `${index * 50}ms`,
                color: 'transparent',
                WebkitTextStroke: '2px',
                WebkitTextStrokeColor: index < visibleLetters 
                  ? '#fff' 
                  : '#64748b',
                textShadow: index < visibleLetters
                  ? `0 0 30px rgba(147, 51, 234, 0.5), 
                     0 0 60px rgba(147, 51, 234, 0.3),
                     0 0 90px rgba(147, 51, 234, 0.2)`
                  : 'none',
                animation: index < visibleLetters 
                  ? `float 3s ease-in-out ${index * 0.1}s infinite`
                  : 'none'
              }}
            >
              {letter}
            </span>
          ))}
        </h1>

        {/* Subtitle with typewriter effect */}
        <div className={`text-center mt-8 h-8 transition-opacity duration-500 ${
          visibleLetters === letters.length ? 'opacity-100' : 'opacity-0'
        }`}>
          <p className="text-xl text-slate-400 font-light tracking-widest uppercase">
            Medical Case Management
          </p>
        </div>

        {/* Loading indicator */}
        <div className={`flex justify-center mt-12 transition-opacity duration-500 ${
          visibleLetters === letters.length ? 'opacity-100' : 'opacity-0'
        }`}>
          <div className="flex space-x-1">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="w-3 h-3 bg-gradient-to-t from-blue-500 to-purple-500 rounded-full"
                style={{
                  animation: `bounce 1.4s ease-in-out ${i * 0.1}s infinite`
                }}
              />
            ))}
          </div>
        </div>
        
        {/* Redirecting text */}
        <p className={`text-center mt-8 text-slate-500 transition-all duration-700 ${
          showGlow ? 'opacity-100 transform translate-y-0' : 'opacity-0 transform translate-y-4'
        }`}>
          Redirecting to sign in...
        </p>
      </div>

      {/* Animated background particles */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {[...Array(20)].map((_, i) => (
          <div
            key={i}
            className="absolute w-1 h-1 bg-white rounded-full opacity-20"
            style={{
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
              animation: `float-particle ${10 + Math.random() * 20}s linear infinite`,
              animationDelay: `${Math.random() * 5}s`
            }}
          />
        ))}
      </div>
    </div>
  );
}