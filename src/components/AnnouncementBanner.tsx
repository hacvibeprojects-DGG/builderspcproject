import React from 'react';
import { Megaphone } from 'lucide-react';
import { useStore } from '../context/StoreContext';

export const AnnouncementBanner: React.FC<{ target: 'Landing Page' | 'Customer Dashboard' }> = ({
  target,
}) => {
  const { db } = useStore();
  const today = new Date().toISOString().slice(0, 10);

  const active = db.announcements.filter((a) => {
    if (!a.isActive) return false;
    if (a.showOn !== 'Both' && a.showOn !== target) return false;
    if (a.startDate && today < a.startDate) return false;
    if (a.endDate && today > a.endDate) return false;
    return true;
  });

  if (active.length === 0) return null;

  return (
    <div className="bg-[#E8F5EE] border-b border-[#0B7A45]/20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 space-y-1">
        {active.map((a) => (
          <div key={a.id} className="flex items-center justify-center gap-2 text-xs sm:text-sm text-[#065F36]">
            <Megaphone className="w-4 h-4 shrink-0 text-[#0B7A45]" />
            <span className="font-semibold">{a.title}:</span>
            <span>{a.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
