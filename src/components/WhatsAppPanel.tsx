import React from 'react';
import { CheckCheck, Phone } from 'lucide-react';
import type { WhatsAppMessageEntry } from '../types/waitzero';

interface WhatsAppPanelProps {
  restaurantName: string;
  customerName: string;
  messages: WhatsAppMessageEntry[];
  title?: string;
}

export const WhatsAppPanel: React.FC<WhatsAppPanelProps> = ({
  restaurantName,
  customerName,
  messages,
  title,
}) => {
  return (
    <div className="max-w-md w-full mx-auto rounded-2xl overflow-hidden border border-[#E5E7EB] shadow-md bg-[#ECE5DD]">
      {/* WhatsApp Green Phone Header */}
      <div className="bg-[#065F36] text-white px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-full bg-[#25D366] text-white font-bold flex items-center justify-center shrink-0 text-sm">
            {restaurantName.slice(0, 1).toUpperCase() || 'W'}
          </div>
          <div className="min-w-0">
            <div className="font-semibold text-sm truncate">{title || restaurantName}</div>
            <div className="text-xs text-emerald-100 truncate">
              WhatsApp Business &middot; {customerName}
            </div>
          </div>
        </div>
        <Phone className="w-4 h-4 text-emerald-100 shrink-0" />
      </div>

      {/* Messages area */}
      <div className="p-4 space-y-3 max-h-96 overflow-y-auto">
        {messages.length === 0 ? (
          <div className="bg-white/90 rounded-xl p-3 text-xs text-[#6B7280] text-center">
            WhatsApp notifications for this booking will appear here.
          </div>
        ) : (
          messages.map((msg) => {
            const timeLabel = new Date(msg.time).toLocaleTimeString('en-PK', {
              hour: '2-digit',
              minute: '2-digit',
            });
            return (
              <div key={msg.id} className="space-y-1">
                <div className="bg-white rounded-2xl rounded-tl-xs p-3.5 shadow-xs border border-black/5">
                  <div className="text-[11px] font-semibold text-[#0B7A45] mb-1">
                    {msg.senderLabel}
                  </div>
                  <p className="text-xs sm:text-sm text-[#1A1A1A] leading-relaxed whitespace-pre-line">
                    {msg.text}
                  </p>
                  <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-[#6B7280]">
                    <span className="truncate">{msg.viaLabel}</span>
                    <span className="inline-flex items-center gap-1 shrink-0 tabular-nums">
                      {timeLabel}
                      <CheckCheck className="w-3.5 h-3.5 text-[#38BDF8]" />
                    </span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
