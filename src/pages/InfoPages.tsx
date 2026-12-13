import React, { useState } from 'react';
import { Mail, MessageCircle, ShieldCheck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import { getSupportEmailDisplay, getSupportWhatsAppDisplay } from '../utils/validators';

export const AboutPage: React.FC<{ navigate: (hash: string) => void }> = ({ navigate }) => {
  const { db } = useStore();
  const platformName = db.adminSettings.platformName || 'WaitZero';

  return (
    <div className="bg-[#F9FAFB] py-12 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 sm:p-10 space-y-4">
          <h1 className="font-display font-bold text-[28px] text-[#1A1A1A]">
            About {platformName} &mdash; Zero Wait Dining
          </h1>
          <p className="text-base text-[#6B7280] leading-relaxed">
            {platformName} is Pakistan&apos;s waiterless restaurant pre-order platform built to fix the 5 biggest pain points in local dining:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            {[
              { title: '1. No-Show Problem', desc: '50% advance secures real commitment so tables are never wasted.' },
              { title: '2. Food Waste Problem', desc: 'Kitchen starts cooking only after T-3 hour customer reconfirmation.' },
              { title: '3. Waiting Problem', desc: 'Tap "I\'m At My Table" on arrival and receive food with zero waiting.' },
              { title: '4. Payment Trust Problem', desc: 'Gemini AI verifies Easypaisa & JazzCash screenshots in seconds.' },
              { title: '5. Communication Problem', desc: 'Automated WhatsApp confirmations, reminders, and arrival alerts.' },
            ].map((p) => (
              <div key={p.title} className="rounded-xl border border-[#E5E7EB] p-4">
                <div className="font-semibold text-sm text-[#0B7A45] mb-1">{p.title}</div>
                <div className="text-sm text-[#6B7280]">{p.desc}</div>
              </div>
            ))}
          </div>

          <div className="pt-4">
            <button
              type="button"
              onClick={() => navigate('#/signup')}
              className="min-h-[48px] px-6 rounded-xl bg-[#0B7A45] text-white text-sm font-semibold"
            >
              Get Started with {platformName}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const ContactPage: React.FC = () => {
  const { db, currentUser, sendContactSupportMessage } = useStore();
  const { showToast } = useToast();
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');

  const emailDisplay = getSupportEmailDisplay(db.adminSettings);
  const waDisplay = getSupportWhatsAppDisplay(db.adminSettings);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      showToast('Please login with Google first to submit a support ticket, or email/WhatsApp us directly.', 'info');
      return;
    }
    if (!subject.trim() || !message.trim()) {
      showToast('Please enter both subject and message.', 'error');
      return;
    }
    sendContactSupportMessage(currentUser.id, subject.trim(), message.trim());
    showToast('We will reply within 24 hours', 'success');
    setSubject('');
    setMessage('');
  };

  return (
    <div className="bg-[#F9FAFB] py-12 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 sm:p-8 space-y-5">
          <h1 className="font-display font-bold text-2xl text-[#1A1A1A]">Contact Support</h1>
          <p className="text-sm text-[#6B7280]">
            Reach out to our platform support team for help with bookings, refunds, or restaurant onboarding.
          </p>

          <div className="space-y-4 pt-2">
            <div className="rounded-xl border border-[#E5E7EB] p-4 flex items-start gap-3">
              <Mail className="w-5 h-5 text-[#0B7A45] shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-semibold text-[#6B7280]">Support Email</div>
                {emailDisplay.hasValue ? (
                  <a href={`mailto:${emailDisplay.text}`} className="text-sm font-semibold text-[#1A1A1A] hover:underline break-all">
                    {emailDisplay.text}
                  </a>
                ) : (
                  <p className="text-xs text-amber-700 mt-0.5">{emailDisplay.text}</p>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-[#E5E7EB] p-4 flex items-start gap-3">
              <MessageCircle className="w-5 h-5 text-[#25D366] shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-semibold text-[#6B7280]">Support WhatsApp</div>
                {waDisplay.hasValue ? (
                  <p className="text-sm font-semibold text-[#1A1A1A] tabular-nums">{waDisplay.text}</p>
                ) : (
                  <p className="text-xs text-amber-700 mt-0.5">{waDisplay.text}</p>
                )}
              </div>
            </div>

            <div className="rounded-xl bg-[#E8F5EE] p-4 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#0B7A45] shrink-0 mt-0.5" />
              <p className="text-xs text-[#065F36] leading-relaxed">
                Support contact details are managed dynamically in Admin Settings and update across the entire platform immediately.
              </p>
            </div>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl border border-[#E5E7EB] p-6 sm:p-8 space-y-4"
        >
          <h2 className="font-display font-bold text-xl text-[#1A1A1A]">Send a Message</h2>
          <div>
            <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">Subject</label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Refund inquiry for booking WZ-1001"
              className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm focus:outline-none focus:border-[#0B7A45]"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">Message</label>
            <textarea
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Describe how we can help..."
              className="w-full p-4 rounded-xl border border-[#E5E7EB] text-sm focus:outline-none focus:border-[#0B7A45]"
            />
          </div>
          <button
            type="submit"
            className="min-h-[48px] w-full rounded-xl bg-[#0B7A45] hover:bg-[#065F36] text-white font-semibold text-sm"
          >
            Submit Support Request
          </button>
        </form>
      </div>
    </div>
  );
};
