import type { AdminSettings, Booking, MenuCategory } from '../types/waitzero';

export const PAKISTAN_CITIES = [
  'Islamabad',
  'Lahore',
  'Karachi',
  'Rawalpindi',
  'Faisalabad',
] as const;

export const CUISINE_OPTIONS = [
  'Desi',
  'BBQ',
  'Karahi',
  'Biryani',
  'Fast Food',
  'Chinese',
] as const;

export const MENU_CATEGORIES: MenuCategory[] = [
  'Starters',
  'BBQ',
  'Karahi',
  'Biryani',
  'Breads',
  'Drinks',
  'Desserts',
];

export const TIME_SLOTS = [
  '12:00 PM',
  '1:00 PM',
  '2:00 PM',
  '5:00 PM',
  '6:00 PM',
  '7:00 PM',
  '7:30 PM',
  '8:00 PM',
  '9:00 PM',
] as const;

export function normalizeDigits(input: string): string {
  return input.replace(/\D/g, '');
}

export function validateFullName(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length < 3) {
    return 'Full name must be at least 3 characters.';
  }
  if (!/^[A-Za-z\s]+$/.test(trimmed)) {
    return 'Full name can only contain letters and spaces.';
  }
  return null;
}

export function validatePakPhone(phone: string): string | null {
  const digits = normalizeDigits(phone);
  if (!digits.startsWith('03') || digits.length !== 11) {
    return 'Enter a valid Pakistani mobile number starting with 03 (11 digits, e.g. 0300-1234567).';
  }
  return null;
}

export function formatPakPhone(phone: string): string {
  const digits = normalizeDigits(phone);
  if (digits.length === 11) {
    return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  }
  return phone;
}

export function validateEmail(email: string): string | null {
  const trimmed = email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return 'Enter a valid email address.';
  }
  return null;
}

export function getPasswordStrength(password: string): 'Weak' | 'Medium' | 'Strong' {
  if (password.length < 8 || !/\d/.test(password)) return 'Weak';
  const hasUpper = /[A-Z]/.test(password);
  const hasSpecial = /[^A-Za-z0-9]/.test(password);
  if (password.length >= 10 && hasUpper && hasSpecial) return 'Strong';
  return 'Medium';
}

export function validatePassword(password: string): string | null {
  if (password.length < 8) {
    return 'Password must be at least 8 characters.';
  }
  if (!/\d/.test(password)) {
    return 'Password must contain at least 1 number.';
  }
  return null;
}

export function hashPassword(raw: string): string {
  // Client-side deterministic simulation hash for localStorage persistence
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `wz_${(hash >>> 0).toString(16)}_${raw.length}`;
}

export function formatPKR(amount: number): string {
  return `Rs. ${Math.round(amount).toLocaleString('en-PK')}`;
}

export function getDateOffsetISO(daysFromToday: number): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + daysFromToday);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function validateBookingDate(dateStr: string): string | null {
  if (!dateStr) return 'Please select a booking date.';
  const min = getDateOffsetISO(2);
  const max = getDateOffsetISO(30);
  if (dateStr < min) {
    return 'Bookings must be made at least 2 days in advance.';
  }
  if (dateStr > max) {
    return 'Bookings can be made up to 30 days in advance.';
  }
  return null;
}

export function parseBookingDateTime(dateStr: string, timeStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  const match = timeStr.match(/(\d+):(\d+)\s*(AM|PM)/i);
  let hours = 19;
  let minutes = 0;
  if (match) {
    hours = Number(match[1]);
    minutes = Number(match[2]);
    const period = match[3].toUpperCase();
    if (period === 'PM' && hours < 12) hours += 12;
    if (period === 'AM' && hours === 12) hours = 0;
  }
  return new Date(y, (m || 1) - 1, d || 1, hours, minutes, 0, 0);
}

export function calculateRefundForCancel(booking: Booking): {
  refundAmount: number;
  feeAmount: number;
  refundPercent: number;
  ruleReason: string;
} {
  if (
    booking.status === 'Preparing' ||
    booking.status === 'Served' ||
    booking.status === 'Completed'
  ) {
    return {
      refundAmount: 0,
      feeAmount: booking.advancePaid,
      refundPercent: 0,
      ruleReason: 'Kitchen has already started preparing food — 0% advance refund applies.',
    };
  }
  const target = parseBookingDateTime(booking.date, booking.time).getTime();
  const hoursUntil = (target - Date.now()) / (1000 * 60 * 60);
  if (hoursUntil > 24) {
    const refundAmount = Math.round(booking.advancePaid * 0.8);
    return {
      refundAmount,
      feeAmount: booking.advancePaid - refundAmount,
      refundPercent: 80,
      ruleReason: 'Cancelled more than 24 hours before booking time — 80% advance refunded (20% fee).',
    };
  }
  return {
    refundAmount: 0,
    feeAmount: booking.advancePaid,
    refundPercent: 0,
    ruleReason: 'Cancelled less than 24 hours before booking time — 0% refund (advance forfeited).',
  };
}

export function estimateItemPrepMinutes(name: string, category?: MenuCategory): number {
  const lower = name.toLowerCase();
  if (lower.includes('platter') || lower.includes('tikka') || lower.includes('malai boti')) return 35;
  if (lower.includes('karahi') || lower.includes('handi')) return 25;
  if (lower.includes('kabab') || lower.includes('kebab')) return 20;
  if (lower.includes('biryani') || lower.includes('pulao')) return 15;
  if (lower.includes('naan') || lower.includes('roti') || lower.includes('paratha')) return 5;
  if (category === 'BBQ') return 30;
  if (category === 'Karahi') return 25;
  if (category === 'Biryani') return 15;
  if (category === 'Breads' || category === 'Drinks' || category === 'Desserts') return 5;
  return 15;
}

export function getSupportEmailDisplay(settings: AdminSettings): {
  hasValue: boolean;
  text: string;
} {
  const email = settings.supportEmail?.trim();
  if (!email) {
    return {
      hasValue: false,
      text: 'Support email not set yet - Admin can set it in Admin Settings',
    };
  }
  return { hasValue: true, text: email };
}

export function getSupportWhatsAppDisplay(settings: AdminSettings): {
  hasValue: boolean;
  text: string;
} {
  const wa = settings.supportWhatsApp?.trim();
  if (!wa) {
    return {
      hasValue: false,
      text: 'Support WhatsApp not set yet - Admin can set it in Admin Settings',
    };
  }
  return { hasValue: true, text: wa };
}

export function getCategoryVisual(category: MenuCategory): {
  emoji: string;
  bgClass: string;
} {
  switch (category) {
    case 'Starters':
      return { emoji: '🥟', bgClass: 'bg-amber-50 text-amber-800' };
    case 'BBQ':
      return { emoji: '🍢', bgClass: 'bg-orange-50 text-orange-800' };
    case 'Karahi':
      return { emoji: '🍲', bgClass: 'bg-emerald-50 text-emerald-800' };
    case 'Biryani':
      return { emoji: '🍚', bgClass: 'bg-yellow-50 text-yellow-800' };
    case 'Breads':
      return { emoji: '🫓', bgClass: 'bg-stone-100 text-stone-800' };
    case 'Drinks':
      return { emoji: '🥤', bgClass: 'bg-sky-50 text-sky-800' };
    case 'Desserts':
      return { emoji: '🍨', bgClass: 'bg-rose-50 text-rose-800' };
  }
}

export function timeAgo(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}
