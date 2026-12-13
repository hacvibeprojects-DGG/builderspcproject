import React from 'react';
import { Mail, MessageCircle } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { getSupportEmailDisplay, getSupportWhatsAppDisplay } from '../utils/validators';

interface FooterProps {
  navigate: (hash: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ navigate }) => {
  const { db } = useStore();
  const { adminSettings } = db;
  const emailDisplay = getSupportEmailDisplay(adminSettings);
  const waDisplay = getSupportWhatsAppDisplay(adminSettings);
  const platformName = adminSettings.platformName || 'WaitZero';

  return (
    <footer className="bg-[#1A1A1A] text-white border-t border-[#E5E7EB]/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Brand */}
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-full bg-[#0B7A45] text-white font-display font-extrabold flex items-center justify-center">
                W
              </span>
              <span className="font-display font-bold text-xl">{platformName}</span>
            </div>
            <p className="text-sm text-gray-300 leading-relaxed">
              Zero Wait Dining — Pakistan&apos;s waiterless restaurant pre-order platform. Pre-order 2 days ahead, verify advance with Gemini AI, and walk straight to your table.
            </p>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="font-display font-semibold text-sm text-white mb-3">Quick Links</h4>
            <ul className="space-y-2 text-sm text-gray-300">
              <li>
                <button type="button" onClick={() => navigate('#/restaurants')} className="hover:text-white transition-colors">
                  Browse Restaurants
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('#/pricing')} className="hover:text-white transition-colors">
                  Pricing
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('#/about')} className="hover:text-white transition-colors">
                  About
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('#/contact')} className="hover:text-white transition-colors">
                  Contact
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('#/signup')} className="hover:text-white transition-colors">
                  Register Restaurant
                </button>
              </li>
            </ul>
          </div>

          {/* Contact (Dynamic from Admin Settings) */}
          <div>
            <h4 className="font-display font-semibold text-sm text-white mb-3">Contact &amp; Support</h4>
            <div className="space-y-3 text-sm text-gray-300">
              <div className="flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-[#25D366] shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs text-gray-400">Support Email</div>
                  {emailDisplay.hasValue ? (
                    <a href={`mailto:${emailDisplay.text}`} className="text-white hover:underline break-all">
                      {emailDisplay.text}
                    </a>
                  ) : (
                    <span className="text-amber-300 text-xs">{emailDisplay.text}</span>
                  )}
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <MessageCircle className="w-4 h-4 text-[#25D366] shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs text-gray-400">Support WhatsApp</div>
                  {waDisplay.hasValue ? (
                    <span className="text-white tabular-nums">{waDisplay.text}</span>
                  ) : (
                    <span className="text-amber-300 text-xs">{waDisplay.text}</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Built with Google */}
          <div>
            <h4 className="font-display font-semibold text-sm text-white mb-3">Built with Google</h4>
            <div className="flex flex-wrap gap-2">
              {['Gemini AI', 'Firebase Auth', 'Cloud Firestore', 'Google Maps Platform'].map(
                (tech) => (
                  <span
                    key={tech}
                    className="px-2.5 py-1 rounded-lg bg-white/10 text-xs text-gray-200 border border-white/10"
                  >
                    {tech}
                  </span>
                )
              )}
            </div>
            <p className="text-xs text-gray-400 mt-3 leading-relaxed">
              Customer App &rarr; Gemini Verification &rarr; Firebase Firestore &rarr; Restaurant Dashboard &rarr; WhatsApp API &rarr; Admin Panel
            </p>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-400">
          <p>Copyright {platformName} 2026. All rights reserved.</p>
          <p>Built for Pakistani Restaurants &amp; Diners</p>
        </div>
      </div>
    </footer>
  );
};
