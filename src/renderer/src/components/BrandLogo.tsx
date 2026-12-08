import React from 'react';

interface BrandLogoProps {
  size?: number;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 28 }) => {
  const gradId = React.useId();
  const diagId = React.useId();

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      style={{ flexShrink: 0, display: 'block' }}
    >
      <defs>
        <linearGradient id={gradId} x1="12" y1="8" x2="116" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E40AF" />
          <stop offset="55%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
        <linearGradient id={diagId} x1="36" y1="32" x2="92" y2="96" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#DBEAFE" stopOpacity="0.9" />
        </linearGradient>
      </defs>
      <rect x="6" y="6" width="116" height="116" rx="28" fill={`url(#${gradId})`} />
      <rect
        x="6.75"
        y="6.75"
        width="114.5"
        height="114.5"
        rx="27.25"
        stroke="#FFFFFF"
        strokeOpacity="0.18"
        strokeWidth="1.5"
      />
      <rect x="34" y="32" width="15" height="64" rx="5" fill="#FFFFFF" />
      <rect x="79" y="32" width="15" height="64" rx="5" fill="#FFFFFF" />
      <path
        d="M36.5 34.5C38.5 31.8 42.5 31.5 45 34L91.5 91.5C93.5 94 92.2 96 89 96H81.5C79.5 96 77.8 95 76.5 93.4L36.5 43.5C34.8 41.3 34.8 36.8 36.5 34.5Z"
        fill={`url(#${diagId})`}
      />
    </svg>
  );
};
