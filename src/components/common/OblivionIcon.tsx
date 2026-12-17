import React from 'react';

interface OblivionIconProps {
  size?: number;
  className?: string;
  glow?: boolean;
}

export const OblivionIcon: React.FC<OblivionIconProps> = ({ size = 32, className = '', glow = false }) => {
  return (
    <div
      className={`relative inline-flex items-center justify-center rounded-2xl bg-black overflow-hidden shrink-0 shadow-2xl border border-white/10 ${className}`}
      style={{ width: size, height: size }}
    >
      {/* Soft multi-color blended background blur */}
      <div className="absolute -inset-1 bg-gradient-to-tr from-purple-800/50 via-indigo-600/40 to-cyan-400/30 blur-sm pointer-events-none" />
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px] pointer-events-none" />

      {glow && (
        <div className="absolute inset-0 bg-purple-500/20 blur-md pointer-events-none animate-pulse" />
      )}

      {/* Transparent Liquid Glass Player + Star Symbol */}
      <svg
        width={size * 0.54}
        height={size * 0.54}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="relative z-10 drop-shadow-md"
      >
        <defs>
          <linearGradient id="star-player-grad" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="60%" stopColor="#e9d5ff" />
            <stop offset="100%" stopColor="#c084fc" />
          </linearGradient>
        </defs>

        {/* Play Triangle shape in glass style */}
        <path
          d="M7.5 5.5C7.5 4.4 8.7 3.7 9.7 4.3L18.8 10.8C19.7 11.4 19.7 12.6 18.8 13.2L9.7 19.7C8.7 20.3 7.5 19.6 7.5 18.5V5.5Z"
          fill="rgba(255, 255, 255, 0.16)"
          stroke="rgba(255, 255, 255, 0.85)"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />

        {/* 4-point Star integrated in center of player */}
        <path
          d="M11 6.5 Q11 10 7.5 10 Q11 10 11 13.5 Q11 10 14.5 10 Q11 10 11 6.5 Z"
          fill="url(#star-player-grad)"
          stroke="rgba(255, 255, 255, 0.9)"
          strokeWidth="0.8"
        />
      </svg>
    </div>
  );
};
