export type UserRole = 'customer' | 'restaurant' | 'admin';

export type PlanTier = 'Free' | 'Pro';

export type MenuCategory =
  | 'Starters'
  | 'BBQ'
  | 'Karahi'
  | 'Biryani'
  | 'Breads'
  | 'Drinks'
  | 'Desserts';

export type TableLocation = 'Indoor' | 'Outdoor' | 'Rooftop';
export type TableStatus = 'Free' | 'Reserved' | 'Occupied' | 'Cleaning';

export type RestaurantStatus = 'Draft' | 'Pending' | 'Approved' | 'Suspended';

export type BookingStatus =
  | 'Ordered'
  | 'PaymentVerified'
  | 'Confirmed'
  | 'Preparing'
  | 'Served'
  | 'Completed'
  | 'Cancelled'
  | 'NoShow';

export type GeminiVerificationStatus = 'Verified' | 'Failed' | 'Pending';

export type PaymentMethod = 'Easypaisa' | 'JazzCash';
export type FinalPaymentMethod = 'Cash' | 'Card' | 'Easypaisa' | 'JazzCash';

export interface User {
  id: string;
  name: string;
  phone: string;
  email: string;
  passwordHash?: string;
  role: UserRole;
  city: string;
  plan: PlanTier;
  loyaltyPoints: number;
  favoriteCuisine?: string;
  dietaryPreference?: 'None' | 'Vegetarian' | 'Halal Only';
  savedPaymentMethods?: Array<{ method: PaymentMethod; number: string }>;
  createdAt: string;
  isBlocked: boolean;
}

export interface Restaurant {
  id: string;
  ownerId: string;
  name: string;
  address: string;
  city: string;
  cuisine: string[];
  openingHours: string;
  openTime: string;
  closeTime: string;
  phone: string;
  mapsLink: string;
  placeId?: string;
  lat?: number;
  lng?: number;
  description: string;
  logo?: string;
  easypaisaNumber: string;
  jazzcashNumber: string;
  accountTitle: string;
  status: RestaurantStatus;
  suspendReason?: string;
  isLive: boolean;
  createdAt: string;
}

export interface MenuItem {
  id: string;
  restaurantId: string;
  name: string;
  pricePKR: number;
  category: MenuCategory;
  isVeg: boolean;
  isAvailable: boolean;
  description: string;
}

export interface RestaurantTable {
  id: string;
  restaurantId: string;
  tableNumber: string;
  seats: 2 | 4 | 6 | 8;
  location: TableLocation;
  status: TableStatus;
  lastBookingId?: string;
}

export interface TableSlot {
  id: string;
  restaurantId: string;
  tableId: string;
  bookingId: string;
  customerId: string;
  date: string;
  time: string;
  isActive: boolean;
}

export interface BookingItem {
  menuId: string;
  name: string;
  qty: number;
  price: number;
  category?: MenuCategory;
}

export interface GeminiVerificationResult {
  amountMatches: { passed: boolean; foundValue: string; detail: string };
  transactionIdFound: { passed: boolean; foundValue: string; detail: string };
  dateCheck: { passed: boolean; detail: string };
  receiverCheck: { passed: boolean; detail: string };
  authenticityCheck: { passed: boolean; detail: string };
  confidence: number;
  overallStatus: GeminiVerificationStatus;
  summary: string;
}

export interface WhatsAppMessageEntry {
  id: string;
  template: 'booking_confirmed' | 'reminder_3h' | 'arrived_alert' | 'bill_ready' | 'custom';
  senderLabel: string;
  recipientRole: 'customer' | 'restaurant';
  text: string;
  time: string;
  viaLabel: string;
}

export interface Booking {
  id: string;
  customerId: string;
  customerName?: string;
  customerPhone?: string;
  restaurantId: string;
  restaurantOwnerId?: string;
  date: string;
  time: string;
  guests: number;
  tableId: string;
  items: BookingItem[];
  subtotal: number;
  discountPKR: number;
  pointsUsed: number;
  total: number;
  advanceDue: number;
  advancePaid: number;
  remaining: number;
  paymentMethod: PaymentMethod;
  finalPaymentMethod?: FinalPaymentMethod;
  transactionId: string;
  screenshotUrl: string;
  geminiStatus: GeminiVerificationStatus;
  geminiConfidence: number;
  geminiChecks?: GeminiVerificationResult;
  status: BookingStatus;
  rejectionReason?: string;
  refundAmount?: number;
  cancelReason?: string;
  whatsappLog: WhatsAppMessageEntry[];
  arrivedAt?: string;
  prepStartedAt?: string;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  senderId?: string;
  type: 'whatsapp' | 'system' | 'payment' | 'reminder' | 'arrival';
  title: string;
  message: string;
  time: string;
  isRead: boolean;
}

export interface Review {
  id: string;
  bookingId: string;
  customerId: string;
  customerName: string;
  restaurantId: string;
  restaurantOwnerId?: string;
  rating: number;
  comment: string;
  reply?: string;
  repliedAt?: string;
  createdAt: string;
}

export type WhatsAppProvider =
  | 'WhatsApp Direct'
  | 'Meta WhatsApp Business API'
  | 'Twilio'
  | '360dialog'
  | 'WATI';

export interface WhatsAppSettings {
  id: string;
  restaurantId: string;
  provider: WhatsAppProvider;
  phoneNumberId: string;
  wabaId: string;
  accessToken: string;
  businessPhone: string;
  templates: {
    booking_confirmed: string;
    reminder_3h: string;
    arrived_alert: string;
    bill_ready: string;
  };
  isConnected: boolean;
  connectionError?: string;
  lastTestedAt?: string;
  messagesSentCount: number;
  lastMessageSentAt?: string;
}

export interface AdminSettings {
  platformName: string;
  supportEmail: string;
  supportWhatsApp: string;
  commissionPercent: number;
  freePrice: number;
  proPrice: number;
  proStatus: 'Coming Soon' | 'Live';
  defaultCity: string;
  setupComplete?: boolean;
}

export interface Announcement {
  id: string;
  title: string;
  message: string;
  showOn: 'Landing Page' | 'Customer Dashboard' | 'Both';
  startDate: string;
  endDate: string;
  isActive: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  time: string;
  adminId?: string;
  adminName: string;
  action: string;
  details: string;
}

export interface UserFavorites {
  userId: string;
  restaurantIds: string[];
  dishIds: string[];
}

export interface WaitZeroDatabase {
  users: User[];
  restaurants: Restaurant[];
  menus: MenuItem[];
  tables: RestaurantTable[];
  tableSlots: TableSlot[];
  bookings: Booking[];
  notifications: AppNotification[];
  reviews: Review[];
  whatsappSettings: WhatsAppSettings[];
  adminSettings: AdminSettings;
  announcements: Announcement[];
  auditLogs: AuditLog[];
  favorites: UserFavorites[];
}
