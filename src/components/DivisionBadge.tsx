import React from 'react';

interface DivisionBadgeProps {
  name: string;
  tier?: number;
  compact?: boolean;
}

export const DivisionBadge: React.FC<DivisionBadgeProps> = ({ name, tier, compact = false }) => {
  const isDivA = tier === 1 || name.toLowerCase().includes('a');
  const label = compact ? (isDivA ? 'Div A' : 'Div B') : name;

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold tracking-tight whitespace-nowrap ${
        isDivA
          ? 'bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]'
          : 'bg-[#EFF6FF] text-[#1E40AF] border border-[#BFDBFE]'
      }`}
    >
      {label}
    </span>
  );
};
