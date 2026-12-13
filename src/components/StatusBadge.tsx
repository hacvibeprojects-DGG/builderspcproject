import React from 'react';

type BadgeTone = 'green' | 'amber' | 'red' | 'gold' | 'grey';

const TONE_MAP: Record<BadgeTone, string> = {
  green: 'bg-[#E8F5EE] text-[#0B7A45] border-[#0B7A45]/20',
  amber: 'bg-amber-50 text-amber-800 border-amber-300/60',
  red: 'bg-red-50 text-[#DC2626] border-red-200',
  gold: 'bg-yellow-50 text-yellow-800 border-yellow-300',
  grey: 'bg-gray-100 text-[#6B7280] border-[#E5E7EB]',
};

export function getToneForStatus(status: string): BadgeTone {
  switch (status) {
    case 'Confirmed':
    case 'Completed':
    case 'Approved':
    case 'Verified':
    case 'Connected':
    case 'Free':
    case 'Active':
    case 'Received':
      return 'green';
    case 'Pro':
      return 'gold';
    case 'Ordered':
    case 'PaymentVerified':
    case 'Preparing':
    case 'Pending':
    case 'Reserved':
    case 'Coming Soon':
      return 'amber';
    case 'Cancelled':
    case 'NoShow':
    case 'Suspended':
    case 'Failed':
    case 'Blocked':
    case 'Occupied':
    case 'Error':
      return 'red';
    default:
      return 'grey';
  }
}

export const StatusBadge: React.FC<{ label: string; tone?: BadgeTone }> = ({ label, tone }) => {
  const resolved = tone || getToneForStatus(label);
  return (
    <span
      className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border whitespace-nowrap ${TONE_MAP[resolved]}`}
    >
      {label}
    </span>
  );
};
