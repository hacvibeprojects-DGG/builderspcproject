import type { Booking, Restaurant, User, WhatsAppSettings } from '../types/waitzero';

export const DEFAULT_WHATSAPP_TEMPLATES = {
  booking_confirmed:
    'Assalam-o-Alaikum {{1}}! Your booking at {{2}} is CONFIRMED for {{3}}, {{4}}, Table {{5}}, {{6}} guests. Your order: {{7}}. Total: Rs. {{8}}. Advance Received: Rs. {{9}}. Remaining: Rs. {{10}} payable at restaurant. Please arrive on time. - WaitZero',
  reminder_3h:
    'Assalam-o-Alaikum {{1}}! Reminder: Your table at {{2}} is booked today at {{4}}, Table {{5}}. Are you still coming? Reply YES to start preparation, or NO to cancel. - WaitZero',
  arrived_alert:
    '{{1}} has arrived at Table {{5}} at {{2}}. Please serve food now. Order: {{7}}.',
  bill_ready:
    'Assalam-o-Alaikum {{1}}! Your bill at {{2}} is ready. Total: Rs. {{8}}, Advance Paid: Rs. {{9}}, Remaining: Rs. {{10}}. Please pay at counter or via Easypaisa/JazzCash. Thank you for dining with us! - WaitZero',
};

export function renderWhatsAppTemplate(
  templateText: string,
  vars: {
    customerName: string;
    restaurantName: string;
    date: string;
    time: string;
    tableNumber: string;
    guests: number;
    itemsSummary: string;
    total: number;
    advance: number;
    remaining: number;
  }
): string {
  return templateText
    .replace(/\{\{1\}\}/g, vars.customerName)
    .replace(/\{\{2\}\}/g, vars.restaurantName)
    .replace(/\{\{3\}\}/g, vars.date)
    .replace(/\{\{4\}\}/g, vars.time)
    .replace(/\{\{5\}\}/g, vars.tableNumber)
    .replace(/\{\{6\}\}/g, String(vars.guests))
    .replace(/\{\{7\}\}/g, vars.itemsSummary)
    .replace(/\{\{8\}\}/g, Math.round(vars.total).toLocaleString('en-PK'))
    .replace(/\{\{9\}\}/g, Math.round(vars.advance).toLocaleString('en-PK'))
    .replace(/\{\{10\}\}/g, Math.round(vars.remaining).toLocaleString('en-PK'));
}

export function buildBookingTemplateVars(
  booking: Booking,
  customer: User | undefined,
  restaurant: Restaurant | undefined,
  tableNumber: string
) {
  const itemsSummary = booking.items.map((i) => `${i.qty}x ${i.name}`).join(', ');
  return {
    customerName: customer?.name || 'Guest',
    restaurantName: restaurant?.name || 'Restaurant',
    date: booking.date,
    time: booking.time,
    tableNumber: tableNumber || 'Table',
    guests: booking.guests,
    itemsSummary,
    total: booking.total,
    advance: booking.advancePaid,
    remaining: booking.remaining,
  };
}

export function toWhatsAppDigits(phone?: string | null): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('03') && digits.length === 11) {
    return `92${digits.slice(1)}`;
  }
  if (digits.startsWith('92')) {
    return digits;
  }
  if (digits.startsWith('3') && digits.length === 10) {
    return `92${digits}`;
  }
  return digits;
}

export function buildWhatsAppChatUrl(phone?: string | null, text?: string): string | null {
  const waDigits = toWhatsAppDigits(phone);
  if (!waDigits || waDigits.length < 10) return null;
  const base = `https://wa.me/${waDigits}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

export function getWhatsAppSenderLabel(wa?: WhatsAppSettings): string {
  if (wa && wa.isConnected) {
    if (wa.provider === 'WhatsApp Direct') {
      return `Sent via: WhatsApp Connected (${wa.businessPhone})`;
    }
    return `Sent via: Restaurant's WhatsApp API - Connected (${wa.provider})`;
  }
  return 'Sent via: WaitZero Demo';
}
