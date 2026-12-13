import React from 'react';
import { Check, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { StatusBadge } from '../components/StatusBadge';
import { formatPKR } from '../utils/validators';

export const PricingPage: React.FC<{ navigate: (hash: string) => void }> = ({ navigate }) => {
  const { db } = useStore();
  const { freePrice, proPrice, proStatus, commissionPercent } = db.adminSettings;

  const comparisonRows = [
    { feature: 'All Core Pre-Order & Gemini Verification', free: 'Included', pro: 'Included' },
    { feature: 'Active Tables', free: '10 tables', pro: 'Unlimited' },
    { feature: 'Monthly Bookings', free: '100 / month', pro: 'Unlimited' },
    { feature: 'Analytics Dashboard', free: 'Basic', pro: 'Advanced Gemini AI Analytics' },
    { feature: 'WhatsApp Templates', free: 'Standard Templates', pro: 'Custom Templates' },
    { feature: 'Platform Commission', free: `${commissionPercent}%`, pro: '0% (No commission)' },
    { feature: 'Featured Marketplace Listing', free: false, pro: true },
    { feature: 'Priority Support', free: false, pro: true },
  ];

  return (
    <div className="bg-[#F9FAFB] py-12 px-4 sm:px-6">
      <div className="max-w-5xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h1 className="font-display font-bold text-[28px] sm:text-4xl text-[#1A1A1A] mb-3">
            Plans Built for Pakistani Restaurants
          </h1>
          <p className="text-base text-[#6B7280]">
            Customers always use WaitZero free. Restaurants start free with zero card required.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
          {/* Free Plan */}
          <div className="bg-white rounded-2xl border-2 border-[#0B7A45] p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display font-bold text-xl text-[#1A1A1A]">Free Plan</h2>
                <StatusBadge label="Free" tone="green" />
              </div>
              <div className="font-display font-extrabold text-4xl text-[#1A1A1A] mb-2 tabular-nums">
                {formatPKR(freePrice)}
                <span className="text-base font-normal text-[#6B7280]"> / month</span>
              </div>
              <p className="text-sm text-[#6B7280] mb-6">
                Everything needed to accept pre-orders, verify advance screenshots, and cut no-shows.
              </p>

              <ul className="space-y-3 text-sm text-[#1A1A1A] mb-8">
                {[
                  'All core features',
                  '10 tables',
                  '100 bookings per month',
                  'Basic analytics',
                  'Standard WhatsApp templates',
                  'Community support',
                ].map((f) => (
                  <li key={f} className="flex items-center gap-2.5">
                    <Check className="w-4 h-4 text-[#0B7A45] shrink-0" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={() => navigate('#/signup?role=restaurant')}
              className="min-h-[48px] w-full rounded-xl bg-[#0B7A45] hover:bg-[#065F36] text-white font-semibold text-sm transition-colors"
            >
              Get Started Free
            </button>
          </div>

          {/* Pro Plan */}
          <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display font-bold text-xl text-[#1A1A1A]">Pro Plan</h2>
                <StatusBadge label={proStatus} tone={proStatus === 'Live' ? 'green' : 'gold'} />
              </div>
              <div className="font-display font-extrabold text-4xl text-[#1A1A1A] mb-2 tabular-nums">
                {formatPKR(proPrice)}
                <span className="text-base font-normal text-[#6B7280]"> / month</span>
              </div>
              <p className="text-sm text-[#6B7280] mb-6">
                For high-volume dining groups needing unlimited capacity, Gemini AI forecasting, and zero commission.
              </p>

              <ul className="space-y-3 text-sm text-[#1A1A1A] mb-8">
                {[
                  'Unlimited tables',
                  'Unlimited bookings',
                  'Advanced Gemini AI analytics',
                  'Priority support',
                  'Custom WhatsApp templates',
                  'No commission',
                  'Featured listing',
                ].map((f) => (
                  <li key={f} className="flex items-center gap-2.5">
                    <Check className="w-4 h-4 text-[#0B7A45] shrink-0" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              disabled={proStatus === 'Coming Soon'}
              onClick={() => navigate('#/signup?role=restaurant')}
              className="min-h-[48px] w-full rounded-xl border border-[#E5E7EB] bg-gray-100 text-[#6B7280] font-semibold text-sm disabled:cursor-not-allowed"
            >
              {proStatus === 'Coming Soon' ? 'Upgrade Later' : 'Choose Pro Plan'}
            </button>
          </div>
        </div>

        {/* Feature Comparison Table */}
        <div className="bg-white rounded-2xl border border-[#E5E7EB] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E5E7EB]">
            <h3 className="font-display font-bold text-lg text-[#1A1A1A]">
              Plan Feature Comparison
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-xs font-semibold text-[#6B7280]">
                <tr>
                  <th className="py-3.5 px-6">Feature</th>
                  <th className="py-3.5 px-6">Free</th>
                  <th className="py-3.5 px-6">Pro</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {comparisonRows.map((row) => (
                  <tr key={row.feature} className="hover:bg-gray-50/50">
                    <td className="py-3.5 px-6 font-medium text-[#1A1A1A]">{row.feature}</td>
                    <td className="py-3.5 px-6 text-[#6B7280] tabular-nums">
                      {typeof row.free === 'boolean' ? (
                        row.free ? (
                          <Check className="w-4 h-4 text-[#0B7A45]" />
                        ) : (
                          <X className="w-4 h-4 text-gray-400" />
                        )
                      ) : (
                        row.free
                      )}
                    </td>
                    <td className="py-3.5 px-6 font-medium text-[#1A1A1A] tabular-nums">
                      {typeof row.pro === 'boolean' ? (
                        row.pro ? (
                          <Check className="w-4 h-4 text-[#0B7A45]" />
                        ) : (
                          <X className="w-4 h-4 text-gray-400" />
                        )
                      ) : (
                        row.pro
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
