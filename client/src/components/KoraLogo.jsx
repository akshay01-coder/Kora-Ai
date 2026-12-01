import React from 'react';

export function KoraLogo({ dark = false, size = 'md' }) {
  const boxSize = size === 'sm' ? 'w-5 h-5' : 'w-6 h-6';
  const textSize = size === 'sm' ? 'text-lg' : 'text-[21px]';
  const strokeColor = dark ? '#F7F7F5' : '#111317';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className={boxSize}
        aria-hidden="true"
      >
        <path
          d="M8 3.5H5.5C4.39543 3.5 3.5 4.39543 3.5 5.5V8M16 3.5H18.5C19.6046 3.5 20.5 4.39543 20.5 5.5V8M8 20.5H5.5C4.39543 20.5 3.5 19.6046 3.5 18.5V16M16 20.5H18.5C19.6046 20.5 20.5 19.6046 20.5 18.5V16"
          stroke={strokeColor}
          strokeWidth="2"
          strokeLinecap="round"
        />
        <rect x="9.2" y="9.2" width="5.6" height="5.6" rx="1.4" fill={strokeColor} />
      </svg>
      <span
        className={`font-serif-editorial font-bold tracking-tight ${textSize} ${
          dark ? 'text-[#F7F7F5]' : 'text-[#111317]'
        }`}
      >
        Kora
      </span>
    </div>
  );
}
