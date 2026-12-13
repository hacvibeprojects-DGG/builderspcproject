import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CalendarCheck,
  Check,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  Heart,
  HelpCircle,
  LayoutDashboard,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  Search,
  ShieldCheck,
  Star,
  User as UserIcon,
  Wallet,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import { AnnouncementBanner } from '../components/AnnouncementBanner';
import { EmptyState } from '../components/EmptyState';
import { StatusBadge } from '../components/StatusBadge';
import type { Booking } from '../types/waitzero';
import {
  calculateRefundForCancel,
  CUISINE_OPTIONS,
  formatPKR,
  getSupportEmailDisplay,
  getSupportWhatsAppDisplay,
  PAKISTAN_CITIES,
  parseBookingDateTime,
  timeAgo,
  validateFullName,
  validatePakPhone,
  validatePassword,
} from '../utils/validators';
import { buildWhatsAppChatUrl } from '../utils/whatsapp';

type CustomerTab =
  | 'dashboard'
  | 'bookings'
  | 'favourites'
  | 'wallet'
  | 'notifications'
  | 'profile'
  | 'support';

const TIMELINE_STEPS = [
  'Ordered',
  'PaymentVerified',
  'Confirmed',
  'Preparing',
  'Served',
  'Completed',
] as const;

export const CustomerDashboard: React.FC<{ navigate: (hash: string) => void }> = ({ navigate }) => {
  const {
    db,
    currentUser,
    firebaseUser,
    cancelBookingByCustomer,
    addReview,
    toggleFavoriteRestaurant,
    toggleFavoriteDish,
    markAllNotificationsRead,
    updateProfile,
    changeAccountPassword,
    resendVerificationEmail,
    sendContactSupportMessage,
  } = useStore();
  const { showToast, confirm } = useToast();

  const [tab, setTab] = useState<CustomerTab>('dashboard');
  const [bookingSubTab, setBookingSubTab] = useState<'Upcoming' | 'Completed' | 'Cancelled'>('Upcoming');
  const [bookingSearch, setBookingSearch] = useState('');
  const [bookingRestFilter, setBookingRestFilter] = useState('All');

  // Review modal state
  const [reviewBooking, setReviewBooking] = useState<Booking | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  // Profile form state
  const [profName, setProfName] = useState(currentUser?.name || '');
  const [profPhone, setProfPhone] = useState(currentUser?.phone || '');
  const [profCity, setProfCity] = useState(currentUser?.city || PAKISTAN_CITIES[0]);
  const [profCuisine, setProfCuisine] = useState(currentUser?.favoriteCuisine || 'Desi');
  const [profDiet, setProfDiet] = useState<'None' | 'Vegetarian' | 'Halal Only'>(
    currentUser?.dietaryPreference || 'None'
  );

  // Saved payment method input
  const [newPayMethod, setNewPayMethod] = useState<'Easypaisa' | 'JazzCash'>('Easypaisa');
  const [newPayNumber, setNewPayNumber] = useState('');

  // Support FAQ & contact
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [supSubject, setSupSubject] = useState('');
  const [supMsg, setSupMsg] = useState('');

  // Account security (password change for email/password users)
  const [curPassword, setCurPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPassFields, setShowPassFields] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [sendingVerify, setSendingVerify] = useState(false);

  useEffect(() => {
    if (!currentUser) return;
    setProfName(currentUser.name || '');
    setProfPhone(currentUser.phone || '');
    setProfCity(currentUser.city || PAKISTAN_CITIES[0]);
    setProfCuisine(currentUser.favoriteCuisine || 'Desi');
    setProfDiet(currentUser.dietaryPreference || 'None');
  }, [currentUser]);

  if (!currentUser || currentUser.role !== 'customer') {
    return (
      <div className="py-16 px-4">
        <EmptyState
          icon={<UserIcon className="w-7 h-7" />}
          title="Customer Dashboard Access"
          description="Please login with a Customer account to view your bookings, loyalty points, and wallet."
          actionLabel="Go to Login"
          onAction={() => navigate('#/login')}
        />
      </div>
    );
  }

  const myBookings = useMemo(
    () => db.bookings.filter((b) => b.customerId === currentUser.id),
    [db.bookings, currentUser.id]
  );

  const upcomingBookings = myBookings.filter((b) =>
    ['Ordered', 'PaymentVerified', 'Confirmed', 'Preparing', 'Served'].includes(b.status)
  );
  const completedBookings = myBookings.filter((b) => b.status === 'Completed');
  const cancelledBookings = myBookings.filter((b) => b.status === 'Cancelled' || b.status === 'NoShow');

  const nextBooking = useMemo(() => {
    const sorted = [...upcomingBookings].sort(
      (a, b) =>
        parseBookingDateTime(a.date, a.time).getTime() -
        parseBookingDateTime(b.date, b.time).getTime()
    );
    return sorted[0];
  }, [upcomingBookings]);

  const totalSpent = completedBookings.reduce((s, b) => s + b.total, 0);

  const favRestId = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const b of myBookings) {
      counts[b.restaurantId] = (counts[b.restaurantId] || 0) + 1;
    }
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    if (!top) return null;
    return db.restaurants.find((r) => r.id === top[0])?.name || null;
  }, [myBookings, db.restaurants]);

  const myNotifications = useMemo(
    () => db.notifications.filter((n) => n.userId === currentUser.id),
    [db.notifications, currentUser.id]
  );
  const unreadCount = myNotifications.filter((n) => !n.isRead).length;

  const myFavs = db.favorites.find((f) => f.userId === currentUser.id) || {
    userId: currentUser.id,
    restaurantIds: [],
    dishIds: [],
  };

  const getCountdown = (b: Booking) => {
    const diffMs = parseBookingDateTime(b.date, b.time).getTime() - Date.now();
    if (diffMs <= 0) return 'Today / Active now';
    const hrs = Math.floor(diffMs / (1000 * 60 * 60));
    const days = Math.floor(hrs / 24);
    const remHrs = hrs % 24;
    if (days > 0) return `in ${days} days, ${remHrs} hours`;
    return `in ${remHrs} hours`;
  };

  const handleCancelBooking = async (b: Booking) => {
    const calc = calculateRefundForCancel(b);
    const res = await confirm({
      title: `Cancel Booking ${b.id}?`,
      message: `${calc.ruleReason} Advance Paid: ${formatPKR(b.advancePaid)} · Refund Amount: ${formatPKR(calc.refundAmount)}.`,
      confirmLabel: 'Confirm Cancellation',
      variant: 'danger',
    });
    if (!res.confirmed) return;
    cancelBookingByCustomer(b.id, calc.ruleReason);
    showToast(`Booking cancelled. Refund: ${formatPKR(calc.refundAmount)}`, 'info');
  };

  const handleDownloadReceipt = (b: Booking) => {
    const rest = db.restaurants.find((r) => r.id === b.restaurantId);
    const tbl = db.tables.find((t) => t.id === b.tableId);
    const txt = [
      `WAITZERO RECEIPT (${b.id})`,
      `Restaurant: ${rest?.name || 'Restaurant'}`,
      `Date: ${b.date} at ${b.time} | Table: ${tbl?.tableNumber || b.tableId}`,
      ...b.items.map((i) => `${i.qty}x ${i.name} - ${formatPKR(i.price * i.qty)}`),
      `Total: ${formatPKR(b.total)}`,
      `Advance Paid: ${formatPKR(b.advancePaid)}`,
      `Remaining: ${formatPKR(b.remaining)}`,
    ].join('\n');
    const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `WaitZero-${b.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Receipt downloaded!', 'success');
  };

  const filteredBookings = useMemo(() => {
    const source =
      bookingSubTab === 'Upcoming'
        ? upcomingBookings
        : bookingSubTab === 'Completed'
        ? completedBookings
        : cancelledBookings;
    return source.filter((b) => {
      if (bookingRestFilter !== 'All' && b.restaurantId !== bookingRestFilter) return false;
      if (bookingSearch.trim()) {
        const q = bookingSearch.toLowerCase();
        const restName =
          db.restaurants.find((r) => r.id === b.restaurantId)?.name.toLowerCase() || '';
        if (!b.id.toLowerCase().includes(q) && !restName.includes(q)) return false;
      }
      return true;
    });
  }, [
    bookingSubTab,
    upcomingBookings,
    completedBookings,
    cancelledBookings,
    bookingRestFilter,
    bookingSearch,
    db.restaurants,
  ]);

  const emailDisplay = getSupportEmailDisplay(db.adminSettings);
  const waDisplay = getSupportWhatsAppDisplay(db.adminSettings);

  const navItems: Array<{ id: CustomerTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'bookings', label: 'My Bookings', icon: <CalendarCheck className="w-4 h-4" /> },
    { id: 'favourites', label: 'Favourites', icon: <Heart className="w-4 h-4" /> },
    { id: 'wallet', label: 'Wallet & Bills', icon: <Wallet className="w-4 h-4" /> },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: <Bell className="w-4 h-4" />,
      badge: unreadCount,
    },
    { id: 'profile', label: 'Profile', icon: <UserIcon className="w-4 h-4" /> },
    { id: 'support', label: 'Support', icon: <HelpCircle className="w-4 h-4" /> },
  ];

  const todayFormatted = new Date().toLocaleDateString('en-PK', {
    weekday: 'long',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div className="bg-[#F9FAFB] min-h-[calc(100vh-140px)] pb-20 md:pb-10">
      <AnnouncementBanner target="Customer Dashboard" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Desktop Sidebar */}
        <aside className="hidden md:block md:col-span-3">
          <div className="bg-white rounded-2xl border border-[#E5E7EB] p-3 space-y-1 sticky top-20">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-medium transition-colors ${
                  tab === item.id
                    ? 'bg-[#0B7A45] text-white'
                    : 'text-[#1A1A1A] hover:bg-[#E8F5EE]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  {item.label}
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-bold tabular-nums ${
                      tab === item.id ? 'bg-white text-[#0B7A45]' : 'bg-[#DC2626] text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            ))}
          </div>
        </aside>

        {/* Main Content */}
        <main className="md:col-span-9 space-y-6">
          {/* DASHBOARD OVERVIEW */}
          {tab === 'dashboard' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="font-display font-bold text-2xl text-[#1A1A1A]">
                    Assalam-o-Alaikum {currentUser.name}
                  </h1>
                  <p className="text-sm text-[#6B7280] mt-0.5">{todayFormatted}</p>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => navigate('#/restaurants')}
                    className="min-h-[44px] px-4 rounded-xl bg-[#0B7A45] hover:bg-[#065F36] text-white text-sm font-semibold"
                  >
                    Book New Table
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('wallet')}
                    className="min-h-[44px] px-4 rounded-xl border border-[#0B7A45] text-[#0B7A45] hover:bg-[#E8F5EE] text-sm font-semibold"
                  >
                    View Wallet
                  </button>
                </div>
              </div>

              {/* Next Booking Card */}
              {nextBooking ? (
                <div className="bg-[#E8F5EE] rounded-2xl border border-[#0B7A45]/25 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-[#0B7A45]">
                      Next Upcoming Booking &middot; {getCountdown(nextBooking)}
                    </div>
                    <div className="font-display font-bold text-xl text-[#1A1A1A]">
                      {db.restaurants.find((r) => r.id === nextBooking.restaurantId)?.name}
                    </div>
                    <div className="text-sm text-[#065F36] tabular-nums">
                      {nextBooking.date} at {nextBooking.time} &middot; Table{' '}
                      {db.tables.find((t) => t.id === nextBooking.tableId)?.tableNumber ||
                        nextBooking.tableId}{' '}
                      &middot; {nextBooking.guests} guests
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(`#/customer/book/${nextBooking.restaurantId}?bookingId=${nextBooking.id}`)
                    }
                    className="min-h-[48px] px-6 rounded-xl bg-[#0B7A45] hover:bg-[#065F36] text-white text-sm font-semibold whitespace-nowrap"
                  >
                    Track Live
                  </button>
                </div>
              ) : (
                <EmptyState
                  icon={<CalendarCheck className="w-6 h-6" />}
                  title="No bookings yet"
                  description="You haven't placed a pre-order yet. Browse live restaurants and book your table 2 days ahead for zero wait dining."
                  actionLabel="Browse Restaurants"
                  onAction={() => navigate('#/restaurants')}
                />
              )}

              {/* Stat Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5">
                  <div className="text-xs text-[#6B7280] mb-1">Loyalty Points</div>
                  <div className="font-display font-extrabold text-2xl text-[#0B7A45] tabular-nums">
                    {currentUser.loyaltyPoints}
                  </div>
                  <div className="text-xs text-[#6B7280] mt-1">1 pt per Rs. 100 spent</div>
                </div>
                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5">
                  <div className="text-xs text-[#6B7280] mb-1">Total Spent</div>
                  <div className="font-display font-extrabold text-2xl text-[#1A1A1A] tabular-nums">
                    {formatPKR(totalSpent)}
                  </div>
                  <div className="text-xs text-[#6B7280] mt-1">Completed visits</div>
                </div>
                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5">
                  <div className="text-xs text-[#6B7280] mb-1">Total Bookings</div>
                  <div className="font-display font-extrabold text-2xl text-[#1A1A1A] tabular-nums">
                    {myBookings.length}
                  </div>
                  <div className="text-xs text-[#6B7280] mt-1">All time</div>
                </div>
                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5">
                  <div className="text-xs text-[#6B7280] mb-1">Favourite Restaurant</div>
                  <div className="font-display font-bold text-base text-[#1A1A1A] truncate">
                    {favRestId || 'None yet'}
                  </div>
                  <div className="text-xs text-[#6B7280] mt-1">Most visited</div>
                </div>
              </div>
            </div>
          )}

          {/* MY BOOKINGS */}
          {tab === 'bookings' && (
            <div className="space-y-5">
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h2 className="font-display font-bold text-xl text-[#1A1A1A]">My Bookings</h2>
                  <div className="flex gap-1 p-1 bg-[#F9FAFB] rounded-xl border border-[#E5E7EB]">
                    {(['Upcoming', 'Completed', 'Cancelled'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setBookingSubTab(st)}
                        className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                          bookingSubTab === st
                            ? 'bg-[#0B7A45] text-white'
                            : 'text-[#6B7280] hover:text-[#1A1A1A]'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={bookingSearch}
                      onChange={(e) => setBookingSearch(e.target.value)}
                      placeholder="Search by Booking ID or Restaurant..."
                      className="w-full h-11 pl-10 pr-3 rounded-xl border border-[#E5E7EB] text-sm focus:outline-none focus:border-[#0B7A45]"
                    />
                  </div>
                  <select
                    value={bookingRestFilter}
                    onChange={(e) => setBookingRestFilter(e.target.value)}
                    className="h-11 px-3 rounded-xl border border-[#E5E7EB] text-sm bg-white focus:outline-none focus:border-[#0B7A45]"
                  >
                    <option value="All">All Restaurants</option>
                    {db.restaurants.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {filteredBookings.length === 0 ? (
                <EmptyState
                  icon={<CalendarCheck className="w-6 h-6" />}
                  title={`No ${bookingSubTab.toLowerCase()} bookings`}
                  description="Pre-order a table at a live restaurant and track every step here."
                  actionLabel="Browse Restaurants"
                  onAction={() => navigate('#/restaurants')}
                />
              ) : (
                <div className="space-y-4">
                  {filteredBookings.map((b) => {
                    const rest = db.restaurants.find((r) => r.id === b.restaurantId);
                    const tbl = db.tables.find((t) => t.id === b.tableId);
                    const curStepIdx = TIMELINE_STEPS.indexOf(
                      b.status as (typeof TIMELINE_STEPS)[number]
                    );
                    const hasReviewed = db.reviews.some((r) => r.bookingId === b.id);

                    return (
                      <div
                        key={b.id}
                        className="bg-white rounded-2xl border border-[#E5E7EB] p-5 space-y-4"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono-num font-bold text-sm text-[#0B7A45]">
                                {b.id}
                              </span>
                              <span className="font-display font-bold text-lg text-[#1A1A1A]">
                                {rest?.name || 'Restaurant'}
                              </span>
                            </div>
                            <div className="text-xs text-[#6B7280] mt-0.5 tabular-nums">
                              {b.date} at {b.time} &middot; Table {tbl?.tableNumber || b.tableId} &middot;{' '}
                              {b.guests} guests
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <StatusBadge label={`Gemini: ${b.geminiStatus}`} />
                            <StatusBadge label={b.status} />
                          </div>
                        </div>

                        {/* Items */}
                        <div className="space-y-1 text-sm">
                          {b.items.map((i) => (
                            <div key={i.menuId} className="flex justify-between tabular-nums">
                              <span className="text-[#1A1A1A]">
                                {i.qty}x {i.name}
                              </span>
                              <span className="text-[#6B7280]">{formatPKR(i.qty * i.price)}</span>
                            </div>
                          ))}
                        </div>

                        {/* Money summary */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#F9FAFB] rounded-xl p-3 text-xs tabular-nums">
                          <div>
                            <span className="text-[#6B7280]">Subtotal:</span>{' '}
                            <strong>{formatPKR(b.subtotal)}</strong>
                          </div>
                          <div>
                            <span className="text-[#6B7280]">Advance Paid:</span>{' '}
                            <strong className="text-[#0B7A45]">{formatPKR(b.advancePaid)}</strong>
                          </div>
                          <div>
                            <span className="text-[#6B7280]">Remaining:</span>{' '}
                            <strong>{formatPKR(b.remaining)}</strong>
                          </div>
                          <div>
                            <span className="text-[#6B7280]">{b.paymentMethod}:</span>{' '}
                            <strong className="font-mono-num">{b.transactionId}</strong>
                          </div>
                        </div>

                        {/* 6-step visual status timeline */}
                        {b.status !== 'Cancelled' && b.status !== 'NoShow' && (
                          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1">
                            {TIMELINE_STEPS.map((st, idx) => {
                              const done = curStepIdx > idx || b.status === 'Completed';
                              const active = curStepIdx === idx && b.status !== 'Completed';
                              return (
                                <div
                                  key={st}
                                  className={`rounded-lg p-2 text-center border text-[11px] font-semibold ${
                                    done
                                      ? 'bg-[#E8F5EE] border-[#0B7A45]/30 text-[#0B7A45]'
                                      : active
                                      ? 'bg-[#0B7A45] border-[#0B7A45] text-white'
                                      : 'bg-white border-[#E5E7EB] text-[#6B7280]'
                                  }`}
                                >
                                  <div className="flex items-center justify-center gap-1">
                                    {done && <Check className="w-3 h-3" />}
                                    <span className="truncate">{st}</span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {b.rejectionReason && (
                          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-[#DC2626]">
                            Rejected: {b.rejectionReason} — Click Track Live to re-upload screenshot.
                          </div>
                        )}

                        {/* Actions */}
                        <div className="flex flex-wrap gap-2.5 pt-2">
                          {['Ordered', 'PaymentVerified', 'Confirmed', 'Preparing', 'Served'].includes(
                            b.status
                          ) && (
                            <button
                              type="button"
                              onClick={() =>
                                navigate(
                                  `#/customer/book/${b.restaurantId}?bookingId=${b.id}`
                                )
                              }
                              className="min-h-[44px] px-4 rounded-xl bg-[#0B7A45] text-white text-xs font-semibold"
                            >
                              Track Live
                            </button>
                          )}

                          {['Ordered', 'PaymentVerified', 'Confirmed', 'Preparing'].includes(
                            b.status
                          ) && (
                            <button
                              type="button"
                              onClick={() => handleCancelBooking(b)}
                              className="min-h-[44px] px-4 rounded-xl border border-[#DC2626] text-[#DC2626] text-xs font-semibold"
                            >
                              Cancel Booking
                            </button>
                          )}

                          {(() => {
                            const restWaUrl = buildWhatsAppChatUrl(
                              rest?.phone,
                              `Assalam-o-Alaikum ${rest?.name || ''}, I have a question about my WaitZero booking ${b.id} (${b.date} at ${b.time}).`
                            );
                            return restWaUrl ? (
                              <a
                                href={restWaUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-h-[44px] px-4 rounded-xl bg-[#25D366]/15 text-[#065F36] border border-[#25D366]/40 text-xs font-semibold inline-flex items-center gap-1.5"
                              >
                                <MessageCircle className="w-3.5 h-3.5 text-[#128C7E]" />
                                WhatsApp Restaurant
                              </a>
                            ) : null;
                          })()}

                          {b.status === 'Completed' && (
                            <>
                              <button
                                type="button"
                                onClick={() => navigate(`#/customer/book/${b.restaurantId}`)}
                                className="min-h-[44px] px-4 rounded-xl border border-[#0B7A45] text-[#0B7A45] text-xs font-semibold"
                              >
                                Rebook Same Order
                              </button>
                              {!hasReviewed && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReviewBooking(b);
                                    setRating(5);
                                    setComment('');
                                  }}
                                  className="min-h-[44px] px-4 rounded-xl bg-[#0B7A45] text-white text-xs font-semibold"
                                >
                                  Rate &amp; Review
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Rate & Review Modal */}
              {reviewBooking && (
                <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
                  <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 max-w-md w-full space-y-4">
                    <h3 className="font-display font-bold text-lg text-[#1A1A1A]">
                      Rate &amp; Review ({reviewBooking.id})
                    </h3>
                    <div className="flex items-center gap-2">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setRating(s)}
                          aria-label={`Star ${s}`}
                        >
                          <Star
                            className={`w-7 h-7 ${
                              s <= rating ? 'text-[#F59E0B] fill-[#F59E0B]' : 'text-gray-300'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                    <textarea
                      rows={3}
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="Write your review..."
                      className="w-full p-3 rounded-xl border border-[#E5E7EB] text-sm focus:outline-none focus:border-[#0B7A45]"
                    />
                    <div className="flex gap-3 justify-end">
                      <button
                        type="button"
                        onClick={() => setReviewBooking(null)}
                        className="min-h-[44px] px-4 rounded-xl border border-[#E5E7EB] text-sm font-semibold"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          addReview({
                            bookingId: reviewBooking.id,
                            customerId: currentUser.id,
                            restaurantId: reviewBooking.restaurantId,
                            rating,
                            comment: comment || 'Great experience!',
                          });
                          setReviewBooking(null);
                          showToast('Review saved!', 'success');
                        }}
                        className="min-h-[44px] px-5 rounded-xl bg-[#0B7A45] text-white text-sm font-semibold"
                      >
                        Save Review
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* FAVOURITES */}
          {tab === 'favourites' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-4">
                <h2 className="font-display font-bold text-xl text-[#1A1A1A]">
                  Saved Restaurants ({myFavs.restaurantIds.length})
                </h2>
                {myFavs.restaurantIds.length === 0 ? (
                  <p className="text-sm text-[#6B7280]">
                    No saved restaurants yet. Click the heart button on any restaurant page to save it here.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {myFavs.restaurantIds.map((rid) => {
                      const r = db.restaurants.find((x) => x.id === rid);
                      if (!r) return null;
                      return (
                        <div
                          key={r.id}
                          className="border border-[#E5E7EB] rounded-xl p-4 flex items-center justify-between gap-3"
                        >
                          <div>
                            <div className="font-bold text-sm text-[#1A1A1A]">{r.name}</div>
                            <div className="text-xs text-[#6B7280]">{r.city}</div>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => navigate(`#/customer/book/${r.id}`)}
                              className="px-3 py-2 rounded-lg bg-[#0B7A45] text-white text-xs font-semibold"
                            >
                              Book Again
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleFavoriteRestaurant(currentUser.id, r.id)}
                              className="px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs font-semibold text-[#DC2626]"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-4">
                <h2 className="font-display font-bold text-xl text-[#1A1A1A]">
                  Saved Dishes ({myFavs.dishIds.length})
                </h2>
                {myFavs.dishIds.length === 0 ? (
                  <p className="text-sm text-[#6B7280]">No saved dishes yet.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {myFavs.dishIds.map((did) => {
                      const d = db.menus.find((m) => m.id === did);
                      if (!d) return null;
                      return (
                        <div
                          key={d.id}
                          className="border border-[#E5E7EB] rounded-xl p-4 flex items-center justify-between gap-3"
                        >
                          <div>
                            <div className="font-bold text-sm text-[#1A1A1A]">{d.name}</div>
                            <div className="text-xs text-[#0B7A45] font-mono-num">
                              {formatPKR(d.pricePKR)}
                            </div>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => navigate(`#/customer/book/${d.restaurantId}`)}
                              className="px-3 py-2 rounded-lg bg-[#0B7A45] text-white text-xs font-semibold"
                            >
                              Book Again
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleFavoriteDish(currentUser.id, d.id)}
                              className="px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs font-semibold text-[#DC2626]"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* WALLET & BILLS */}
          {tab === 'wallet' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-[#E8F5EE] rounded-2xl border border-[#0B7A45]/20 p-6">
                  <div className="text-xs font-semibold text-[#065F36]">Loyalty Points Balance</div>
                  <div className="font-display font-extrabold text-3xl text-[#0B7A45] mt-1 tabular-nums">
                    {currentUser.loyaltyPoints} pts
                  </div>
                  <div className="text-xs text-[#065F36] mt-1">
                    Value: {formatPKR(currentUser.loyaltyPoints)} (100 points = Rs. 100 off next booking)
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-3">
                  <div className="text-sm font-bold text-[#1A1A1A]">Saved Payment Methods</div>
                  <div className="flex gap-2">
                    <select
                      value={newPayMethod}
                      onChange={(e) => setNewPayMethod(e.target.value as 'Easypaisa' | 'JazzCash')}
                      className="h-10 px-2.5 rounded-xl border border-[#E5E7EB] text-xs bg-white"
                    >
                      <option value="Easypaisa">Easypaisa</option>
                      <option value="JazzCash">JazzCash</option>
                    </select>
                    <input
                      type="tel"
                      value={newPayNumber}
                      onChange={(e) => setNewPayNumber(e.target.value)}
                      placeholder="03xx-xxxxxxx"
                      className="flex-1 h-10 px-3 rounded-xl border border-[#E5E7EB] text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (validatePakPhone(newPayNumber)) {
                          showToast('Enter valid 03xx-xxxxxxx number.', 'error');
                          return;
                        }
                        const existing = currentUser.savedPaymentMethods || [];
                        updateProfile(currentUser.id, {
                          savedPaymentMethods: [
                            ...existing,
                            { method: newPayMethod, number: newPayNumber },
                          ],
                        });
                        setNewPayNumber('');
                        showToast('Payment method saved!', 'success');
                      }}
                      className="px-3 h-10 rounded-xl bg-[#0B7A45] text-white text-xs font-semibold"
                    >
                      Save
                    </button>
                  </div>
                  {(currentUser.savedPaymentMethods || []).map((pm, idx) => (
                    <div
                      key={`${pm.method}-${idx}`}
                      className="flex items-center justify-between text-xs text-[#1A1A1A] bg-[#F9FAFB] px-3 py-2 rounded-lg"
                    >
                      <span>
                        {pm.method}: <strong className="font-mono-num">{pm.number}</strong>
                      </span>
                      <CreditCard className="w-3.5 h-3.5 text-[#0B7A45]" />
                    </div>
                  ))}
                </div>
              </div>

              {/* Advance Paid History */}
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-4">
                <h3 className="font-display font-bold text-lg text-[#1A1A1A]">
                  Advance Paid &amp; Bills History
                </h3>
                {myBookings.length === 0 ? (
                  <EmptyState
                    icon={<Wallet className="w-6 h-6" />}
                    title="No payments yet"
                    description="Your advance payments, refunds, and final receipts will appear here."
                  />
                ) : (
                  <div className="space-y-3">
                    {myBookings.map((b) => {
                      const rest = db.restaurants.find((r) => r.id === b.restaurantId);
                      return (
                        <div
                          key={b.id}
                          className="border border-[#E5E7EB] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm tabular-nums"
                        >
                          <div>
                            <div className="font-bold text-[#1A1A1A]">
                              {b.id} &middot; {rest?.name}
                            </div>
                            <div className="text-xs text-[#6B7280]">
                              {b.date} &middot; {b.paymentMethod} (TID: {b.transactionId})
                            </div>
                            {b.refundAmount !== undefined && b.refundAmount > 0 && (
                              <div className="text-xs text-[#0B7A45] font-semibold mt-0.5">
                                Refund: {formatPKR(b.refundAmount)}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-mono-num font-bold text-[#1A1A1A]">
                              {formatPKR(b.advancePaid)}
                            </span>
                            <StatusBadge label={b.status} />
                            <button
                              type="button"
                              onClick={() => handleDownloadReceipt(b)}
                              className="p-2 rounded-lg border border-[#E5E7EB] hover:bg-gray-50"
                              title="Download Receipt"
                            >
                              <Download className="w-4 h-4 text-[#0B7A45]" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* NOTIFICATIONS */}
          {tab === 'notifications' && (
            <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-xl text-[#1A1A1A]">
                  Notifications ({myNotifications.length})
                </h2>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      markAllNotificationsRead(currentUser.id);
                      showToast('All notifications marked as read.', 'info');
                    }}
                    className="text-xs font-semibold text-[#0B7A45] hover:underline"
                  >
                    Mark All Read
                  </button>
                )}
              </div>

              {myNotifications.length === 0 ? (
                <EmptyState
                  icon={<Bell className="w-6 h-6" />}
                  title="No notifications yet"
                  description="WhatsApp confirmations, reminders, and payment updates will appear here."
                />
              ) : (
                <div className="space-y-3">
                  {myNotifications.map((n) => (
                    <div
                      key={n.id}
                      className={`rounded-xl border p-4 flex items-start gap-3 ${
                        n.isRead ? 'border-[#E5E7EB] bg-white' : 'border-[#0B7A45]/30 bg-[#E8F5EE]/40'
                      }`}
                    >
                      <span
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          n.type === 'whatsapp'
                            ? 'bg-[#25D366]/15 text-[#0B7A45]'
                            : n.type === 'reminder'
                            ? 'bg-amber-50 text-[#F59E0B]'
                            : n.type === 'payment'
                            ? 'bg-[#E8F5EE] text-[#0B7A45]'
                            : 'bg-sky-50 text-sky-700'
                        }`}
                      >
                        <Bell className="w-4 h-4" />
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm text-[#1A1A1A]">{n.title}</span>
                          <span className="text-xs text-[#6B7280] shrink-0">{timeAgo(n.time)}</span>
                        </div>
                        <p className="text-xs text-[#6B7280] mt-1 leading-relaxed">{n.message}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* PROFILE */}
          {tab === 'profile' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-4">
                <h2 className="font-display font-bold text-xl text-[#1A1A1A]">Profile Details</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">Full Name</label>
                    <input
                      type="text"
                      value={profName}
                      onChange={(e) => setProfName(e.target.value)}
                      className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">Phone</label>
                    <input
                      type="tel"
                      value={profPhone}
                      onChange={(e) => setProfPhone(e.target.value)}
                      className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">
                      Email (cannot be changed)
                    </label>
                    <input
                      type="email"
                      value={currentUser.email}
                      disabled
                      className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] bg-gray-100 text-sm text-[#6B7280]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">City</label>
                    <select
                      value={profCity}
                      onChange={(e) => setProfCity(e.target.value)}
                      className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm bg-white"
                    >
                      {PAKISTAN_CITIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">
                      Favourite Cuisine
                    </label>
                    <select
                      value={profCuisine}
                      onChange={(e) => setProfCuisine(e.target.value)}
                      className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm bg-white"
                    >
                      {CUISINE_OPTIONS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">
                      Dietary Preference
                    </label>
                    <select
                      value={profDiet}
                      onChange={(e) =>
                        setProfDiet(e.target.value as 'None' | 'Vegetarian' | 'Halal Only')
                      }
                      className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm bg-white"
                    >
                      <option value="None">None</option>
                      <option value="Vegetarian">Vegetarian</option>
                      <option value="Halal Only">Halal Only</option>
                    </select>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nErr = validateFullName(profName);
                    const pErr = validatePakPhone(profPhone);
                    if (nErr || pErr) {
                      showToast(nErr || pErr || 'Invalid profile fields', 'error');
                      return;
                    }
                    updateProfile(currentUser.id, {
                      name: profName,
                      phone: profPhone,
                      city: profCity,
                      favoriteCuisine: profCuisine,
                      dietaryPreference: profDiet,
                    });
                    showToast('Profile saved!', 'success');
                  }}
                  className="min-h-[48px] px-6 rounded-xl bg-[#0B7A45] text-white text-sm font-semibold"
                >
                  Save Changes
                </button>
              </div>

              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-4">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck className="w-5 h-5 text-[#0B7A45]" />
                    <h3 className="font-display font-bold text-lg text-[#1A1A1A]">
                      Account Security
                    </h3>
                  </div>
                  {firebaseUser?.providerData?.some((p) => p.providerId === 'password') && (
                    <span
                      className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                        firebaseUser.emailVerified
                          ? 'bg-[#E8F5EE] text-[#065F36]'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {firebaseUser.emailVerified ? 'Email Verified' : 'Email Pending Verification'}
                    </span>
                  )}
                </div>

                {firebaseUser?.providerData?.some((p) => p.providerId === 'password') ? (
                  <div className="space-y-4">
                    <p className="text-sm text-[#6B7280]">
                      Signed in with Email &amp; Password (<strong className="text-[#1A1A1A]">{currentUser.email}</strong>).
                    </p>

                    {!firebaseUser.emailVerified && (
                      <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <span className="text-xs text-amber-900">
                          Verify your email address so you can always recover your account safely.
                        </span>
                        <button
                          type="button"
                          disabled={sendingVerify}
                          onClick={async () => {
                            setSendingVerify(true);
                            const res = await resendVerificationEmail();
                            setSendingVerify(false);
                            if (res.ok) {
                              showToast('Verification email sent! Check your inbox.', 'success');
                            } else {
                              showToast(res.error || 'Could not send email.', 'error');
                            }
                          }}
                          className="px-3.5 py-2 rounded-lg bg-amber-900 text-white text-xs font-semibold shrink-0 disabled:opacity-60"
                        >
                          {sendingVerify ? 'Sending...' : 'Resend Verification Email'}
                        </button>
                      </div>
                    )}

                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!curPassword) {
                          showToast('Enter your current password.', 'error');
                          return;
                        }
                        const pErr = validatePassword(newPassword);
                        if (pErr) {
                          showToast(pErr, 'error');
                          return;
                        }
                        if (newPassword !== confirmNewPassword) {
                          showToast('New passwords do not match.', 'error');
                          return;
                        }
                        setUpdatingPassword(true);
                        const res = await changeAccountPassword(curPassword, newPassword);
                        setUpdatingPassword(false);
                        if (!res.ok) {
                          showToast(res.error || 'Could not update password.', 'error');
                          return;
                        }
                        setCurPassword('');
                        setNewPassword('');
                        setConfirmNewPassword('');
                        showToast('Password updated successfully!', 'success');
                      }}
                      className="space-y-3 pt-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-[#1A1A1A] flex items-center gap-1.5">
                          <Lock className="w-4 h-4 text-[#0B7A45]" />
                          Change Password
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowPassFields((s) => !s)}
                          className="text-xs font-semibold text-[#0B7A45] flex items-center gap-1"
                        >
                          {showPassFields ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          {showPassFields ? 'Hide' : 'Show'}
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input
                          type={showPassFields ? 'text' : 'password'}
                          value={curPassword}
                          onChange={(e) => setCurPassword(e.target.value)}
                          placeholder="Current Password"
                          autoComplete="current-password"
                          className="h-11 px-3.5 rounded-xl border border-[#E5E7EB] text-sm"
                        />
                        <input
                          type={showPassFields ? 'text' : 'password'}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="New Password (8+ chars)"
                          autoComplete="new-password"
                          className="h-11 px-3.5 rounded-xl border border-[#E5E7EB] text-sm"
                        />
                        <input
                          type={showPassFields ? 'text' : 'password'}
                          value={confirmNewPassword}
                          onChange={(e) => setConfirmNewPassword(e.target.value)}
                          placeholder="Confirm New Password"
                          autoComplete="new-password"
                          className="h-11 px-3.5 rounded-xl border border-[#E5E7EB] text-sm"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={updatingPassword}
                        className="min-h-[44px] px-5 rounded-xl bg-[#0B7A45] text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
                      >
                        {updatingPassword && <Loader2 className="w-4 h-4 animate-spin" />}
                        Update Password
                      </button>
                    </form>
                  </div>
                ) : (
                  <p className="text-sm text-[#6B7280]">
                    Your WaitZero profile is authenticated through Google (<strong className="text-[#1A1A1A]">{currentUser.email}</strong>). Security and sign-in protection are handled by Firebase Authentication.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* SUPPORT */}
          {tab === 'support' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-4">
                <h2 className="font-display font-bold text-xl text-[#1A1A1A]">
                  Frequently Asked Questions
                </h2>
                {[
                  {
                    q: 'How to cancel?',
                    a: 'Go to My Bookings > Upcoming and click Cancel Booking. You will see your exact refund calculation before confirming.',
                  },
                  {
                    q: 'How to get refund?',
                    a: 'Cancel more than 24 hours before booking time for an 80% advance refund (20% cancellation fee). Cancellations within 24 hours or after kitchen prep starts receive 0% refund.',
                  },
                  {
                    q: 'How to pay advance?',
                    a: 'Send 50% of your total to the restaurant’s Easypaisa or JazzCash number shown at Step 3, enter your Transaction ID, and upload your screenshot for Gemini verification.',
                  },
                  {
                    q: 'What if restaurant rejects?',
                    a: 'You receive an immediate notification with the rejection reason and can re-upload a clearer screenshot directly from Track Live.',
                  },
                ].map((faq, idx) => (
                  <div key={faq.q} className="border border-[#E5E7EB] rounded-xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                      className="w-full px-4 py-3.5 flex items-center justify-between text-left text-sm font-semibold text-[#1A1A1A]"
                    >
                      {faq.q}
                      {openFaq === idx ? (
                        <ChevronUp className="w-4 h-4 text-[#6B7280]" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[#6B7280]" />
                      )}
                    </button>
                    {openFaq === idx && (
                      <div className="px-4 pb-4 text-sm text-[#6B7280]">{faq.a}</div>
                    )}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-4">
                  <h3 className="font-display font-bold text-lg text-[#1A1A1A]">
                    Platform Support Contact
                  </h3>
                  <div className="flex items-start gap-3 text-sm">
                    <Mail className="w-4 h-4 text-[#0B7A45] mt-1 shrink-0" />
                    <div>
                      <div className="text-xs text-[#6B7280]">Support Email</div>
                      <div className="font-semibold text-[#1A1A1A] break-all">
                        {emailDisplay.text}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 text-sm">
                    <MessageCircle className="w-4 h-4 text-[#25D366] mt-1 shrink-0" />
                    <div>
                      <div className="text-xs text-[#6B7280]">Support WhatsApp</div>
                      <div className="font-semibold text-[#1A1A1A] tabular-nums">
                        {waDisplay.text}
                      </div>
                    </div>
                  </div>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!supSubject.trim() || !supMsg.trim()) {
                      showToast('Please fill in subject and message.', 'error');
                      return;
                    }
                    sendContactSupportMessage(currentUser.id, supSubject, supMsg);
                    showToast('We will reply within 24 hours', 'success');
                    setSupSubject('');
                    setSupMsg('');
                  }}
                  className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-3"
                >
                  <h3 className="font-display font-bold text-lg text-[#1A1A1A]">Contact Form</h3>
                  <input
                    type="text"
                    value={supSubject}
                    onChange={(e) => setSupSubject(e.target.value)}
                    placeholder="Subject"
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E5E7EB] text-sm"
                  />
                  <textarea
                    rows={3}
                    value={supMsg}
                    onChange={(e) => setSupMsg(e.target.value)}
                    placeholder="How can we help?"
                    className="w-full p-3.5 rounded-xl border border-[#E5E7EB] text-sm"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] w-full rounded-xl bg-[#0B7A45] text-white text-sm font-semibold"
                  >
                    Submit
                  </button>
                </form>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E5E7EB] grid grid-cols-5 h-16">
        {navItems.slice(0, 5).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
              tab === item.id ? 'text-[#0B7A45]' : 'text-[#6B7280]'
            }`}
          >
            {item.icon}
            <span className="truncate max-w-[60px]">{item.label.split(' ')[0]}</span>
            {item.badge !== undefined && item.badge > 0 && (
              <span className="absolute top-1.5 right-3 w-4 h-4 rounded-full bg-[#DC2626] text-white text-[9px] flex items-center justify-center">
                {item.badge}
              </span>
            )}
          </button>
        ))}
      </nav>
    </div>
  );
};
