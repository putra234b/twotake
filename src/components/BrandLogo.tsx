import { useState } from 'react';

interface BrandLogoProps {
  logoUrl?: string;
  restaurantName?: string;
  compact?: boolean;
}

export function BrandLogo({ logoUrl, restaurantName = 'Nirwana River', compact = false }: BrandLogoProps) {
  const [imgError, setImgError] = useState(false);

  if (logoUrl && !imgError) {
    return (
      <div className="flex items-center gap-2.5 shrink-0">
        <img
          src={logoUrl}
          alt={restaurantName}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-9 w-9 rounded-lg object-contain bg-white border border-[#E2E6DF] p-0.5 shrink-0"
        />
        <span className="font-display text-lg font-semibold tracking-tight text-[#14452F] whitespace-nowrap shrink-0">
          {compact ? 'Nirwana River' : restaurantName}
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5 shrink-0">
      <svg
        width="34"
        height="34"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="36" height="36" rx="10" fill="#14452F" />
        <path
          d="M18 7C13.5 11.5 11.5 15.8 11.5 19.5C11.5 23.2 14.4 26 18 26C21.6 26 24.5 23.2 24.5 19.5C24.5 15.8 22.5 11.5 18 7Z"
          stroke="#FAF9F6"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M9 28.5C12.2 27.1 15 27.1 18 28.5C21 29.9 23.8 29.9 27 28.5"
          stroke="#B59449"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path d="M18 13V25.5" stroke="#B59449" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
      <span className="font-display text-lg font-semibold tracking-tight text-[#14452F] whitespace-nowrap shrink-0">
        {compact ? 'Nirwana River' : restaurantName}
      </span>
    </div>
  );
}
