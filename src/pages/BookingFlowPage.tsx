import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Loader2,
  MessageSquare,
  Minus,
  Plus,
  Receipt,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Utensils,
  XCircle,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import { EmptyState } from '../components/EmptyState';
import { StatusBadge } from '../components/StatusBadge';
import { WhatsAppPanel } from '../components/WhatsAppPanel';
import { RestaurantDetailMap } from '../components/maps/RestaurantDetailMap';
import type {
  BookingItem,
  FinalPaymentMethod,
  GeminiVerificationResult,
  PaymentMethod,
} from '../types/waitzero';
import {
  formatPKR,
  getCategoryVisual,
  getDateOffsetISO,
  MENU_CATEGORIES,
  TIME_SLOTS,
  validateBookingDate,
} from '../utils/validators';
import { buildWhatsAppChatUrl } from '../utils/whatsapp';

interface BookingFlowPageProps {
  restaurantId: string;
  bookingIdParam?: string;
  navigate: (hash: string) => void;
}

export const BookingFlowPage: React.FC<BookingFlowPageProps> = ({
  restaurantId,
  bookingIdParam,
  navigate,
}) => {
  const {
    db,
    currentUser,
    createBooking,
    resubmitBookingPayment,
    respondTMinus3h,
    confirmCustomerArrival,
    addItemsToBooking,
    completeBookingBill,
    addReview,
  } = useStore();
  const { showToast, confirm } = useToast();

  const existingBooking = bookingIdParam
    ? db.bookings.find((b) => b.id === bookingIdParam)
    : undefined;

  const [selectedRestId, setSelectedRestId] = useState(
    existingBooking?.restaurantId || restaurantId
  );
  const liveRestaurants = useMemo(
    () => db.restaurants.filter((r) => r.status === 'Approved' && r.isLive),
    [db.restaurants]
  );
  const restaurant = db.restaurants.find((r) => r.id === selectedRestId);

  // Track active booking after creation or when opened with ?bookingId=
  const [activeBookingId, setActiveBookingId] = useState<string | null>(
    existingBooking?.id || null
  );
  const activeBooking = activeBookingId
    ? db.bookings.find((b) => b.id === activeBookingId)
    : undefined;

  // Determine initial step
  const computeStepForBooking = () => {
    if (!existingBooking) return 1;
    if (existingBooking.rejectionReason) return 3;
    if (existingBooking.status === 'Confirmed') return 5;
    if (existingBooking.status === 'Preparing') return 7;
    if (existingBooking.status === 'Served' || existingBooking.status === 'Completed') return 7;
    return 5;
  };

  const [step, setStep] = useState<number>(computeStepForBooking);

  // Step 1 state
  const minDate = getDateOffsetISO(2);
  const maxDate = getDateOffsetISO(30);
  const [date, setDate] = useState(existingBooking?.date || minDate);
  const [dateError, setDateError] = useState<string | null>(null);
  const [time, setTime] = useState<string>(existingBooking?.time || TIME_SLOTS[5]);
  const [guests, setGuests] = useState<number>(existingBooking?.guests || 2);
  const [selectedTableId, setSelectedTableId] = useState<string>(existingBooking?.tableId || '');

  // Step 2 cart state
  const [cart, setCart] = useState<BookingItem[]>([]);
  const [applyLoyalty, setApplyLoyalty] = useState(false);

  // Step 3 payment state
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Easypaisa');
  const [transactionId, setTransactionId] = useState('');
  const [screenshotDataUrl, setScreenshotDataUrl] = useState('');
  const [screenshotMime, setScreenshotMime] = useState('image/png');
  const [screenshotName, setScreenshotName] = useState('');

  // Step 4 Gemini Verification state
  const [verifying, setVerifying] = useState(false);
  const [geminiResult, setGeminiResult] = useState<GeminiVerificationResult | null>(null);
  const [geminiApiError, setGeminiApiError] = useState<string | null>(null);

  // Step 7 dining & billing state
  const [showOrderMore, setShowOrderMore] = useState(false);
  const [addMoreCart, setAddMoreCart] = useState<BookingItem[]>([]);
  const [showFinalBill, setShowFinalBill] = useState(
    existingBooking?.status === 'Completed'
  );
  const [finalPayMethod, setFinalPayMethod] = useState<FinalPaymentMethod>('Cash');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  if (!currentUser) {
    return (
      <div className="py-16 px-4">
        <EmptyState
          icon={<Utensils className="w-7 h-7" />}
          title="Login Required to Book"
          description="Please sign up or login with a Customer account to reserve a table and pre-order food."
          actionLabel="Go to Login"
          onAction={() => navigate('#/login')}
        />
      </div>
    );
  }

  if (currentUser.role !== 'customer') {
    return (
      <div className="py-16 px-4">
        <EmptyState
          icon={<AlertTriangle className="w-7 h-7" />}
          title="Customer Account Required"
          description="Only Customer accounts can create table pre-orders. Please switch to a Customer account."
          actionLabel="Go to Your Dashboard"
          onAction={() =>
            navigate(currentUser.role === 'restaurant' ? '#/restaurant' : '#/ad-bs')
          }
        />
      </div>
    );
  }

  if (!restaurant) {
    return (
      <div className="py-16 px-4">
        <EmptyState
          icon={<Utensils className="w-7 h-7" />}
          title="Restaurant Not Available"
          description="Select a live approved restaurant to start your pre-order."
          actionLabel="Browse Restaurants"
          onAction={() => navigate('#/restaurants')}
        />
      </div>
    );
  }

  const restaurantTables = db.tables.filter((t) => t.restaurantId === restaurant.id);
  const restaurantMenu = db.menus.filter((m) => m.restaurantId === restaurant.id);

  // Free tables for chosen date/time & guest count (merge own bookings + non-PII public tableSlots)
  const occupiedTableIdsForSlot = new Set<string>([
    ...db.bookings
      .filter(
        (b) =>
          b.restaurantId === restaurant.id &&
          b.date === date &&
          b.time === time &&
          !['Cancelled', 'Completed', 'NoShow'].includes(b.status)
      )
      .map((b) => b.tableId),
    ...db.tableSlots
      .filter(
        (s) =>
          s.restaurantId === restaurant.id &&
          s.date === date &&
          s.time === time &&
          s.isActive
      )
      .map((s) => s.tableId),
  ]);

  const availableTables = restaurantTables.filter(
    (t) =>
      t.seats >= guests &&
      !occupiedTableIdsForSlot.has(t.id) &&
      t.status !== 'Occupied' &&
      t.status !== 'Cleaning'
  );

  const subtotal = cart.reduce((sum, i) => sum + i.price * i.qty, 0);
  const maxUsablePoints = Math.min(currentUser.loyaltyPoints, subtotal);
  const pointsUsed = applyLoyalty ? Math.floor(maxUsablePoints / 100) * 100 : 0;
  const discountPKR = pointsUsed;
  const total = Math.max(0, subtotal - discountPKR);
  const advanceDue = Math.round(total * 0.5);
  const remainingDue = Math.max(0, total - advanceDue);

  const updateCartQty = (menuId: string, name: string, price: number, category: BookingItem['category'], delta: number) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.menuId === menuId);
      if (idx === -1 && delta > 0) {
        return [...prev, { menuId, name, price, qty: delta, category }];
      }
      if (idx === -1) return prev;
      const nextQty = prev[idx].qty + delta;
      if (nextQty <= 0) return prev.filter((i) => i.menuId !== menuId);
      return prev.map((i, k) => (k === idx ? { ...i, qty: nextQty } : i));
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Only image files (PNG, JPG, WEBP) are accepted.', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('Screenshot must be 5MB or smaller.', 'error');
      return;
    }
    setScreenshotMime(file.type);
    setScreenshotName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      setScreenshotDataUrl(String(reader.result || ''));
    };
    reader.readAsDataURL(file);
  };

  const handleCopyNumber = (num: string) => {
    navigator.clipboard?.writeText(num);
    showToast('Copied', 'success');
  };

  const handleSubmitAdvanceForGemini = async () => {
    const tidClean = transactionId.trim();
    if (!/^[A-Za-z0-9]{6,}$/.test(tidClean)) {
      showToast('Transaction ID must be at least 6 alphanumeric characters.', 'error');
      return;
    }
    if (!screenshotDataUrl) {
      showToast('Please upload your Easypaisa/JazzCash payment screenshot.', 'error');
      return;
    }

    const receiverNumber =
      paymentMethod === 'Easypaisa' ? restaurant.easypaisaNumber : restaurant.jazzcashNumber;
    const expectedAmt = activeBooking ? activeBooking.advanceDue : advanceDue;

    setStep(4);
    setVerifying(true);
    setGeminiResult(null);
    setGeminiApiError(null);

    const startTime = Date.now();
    try {
      const response = await fetch('/api/gemini/verify-screenshot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: screenshotDataUrl,
          mimeType: screenshotMime,
          expectedAmount: expectedAmt,
          transactionId: tidClean,
          receiverNumber,
          paymentMethod,
          todayDate: new Date().toISOString().slice(0, 10),
        }),
      });

      const elapsed = Date.now() - startTime;
      if (elapsed < 1800) {
        await new Promise((r) => setTimeout(r, 1800 - elapsed));
      }

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Gemini verification request failed.');
      }

      setGeminiResult(data as GeminiVerificationResult);
      if (data.overallStatus === 'Verified') {
        showToast('Gemini AI verified your payment screenshot!', 'success');
      } else {
        showToast('Gemini flagged one or more checks on the screenshot.', 'error');
      }
    } catch (err: unknown) {
      const elapsed = Date.now() - startTime;
      if (elapsed < 1800) {
        await new Promise((r) => setTimeout(r, 1800 - elapsed));
      }
      const msg = err instanceof Error ? err.message : 'Unable to reach Gemini verification.';
      setGeminiApiError(msg);
      showToast(msg, 'error');
    } finally {
      setVerifying(false);
    }
  };

  const handleSendToRestaurant = (manualOverride = false) => {
    const status = manualOverride
      ? 'Ordered'
      : geminiResult?.overallStatus === 'Verified'
      ? 'PaymentVerified'
      : 'Ordered';

    if (activeBooking) {
      resubmitBookingPayment(activeBooking.id, {
        paymentMethod,
        transactionId: transactionId.trim(),
        screenshotUrl: screenshotDataUrl,
        geminiStatus: manualOverride
          ? 'Pending'
          : geminiResult?.overallStatus || 'Pending',
        geminiConfidence: geminiResult?.confidence || 0,
        geminiChecks: geminiResult || undefined,
        status,
      });
      showToast('Updated payment sent to restaurant for approval!', 'success');
      setStep(5);
      return;
    }

    const created = createBooking({
      customerId: currentUser.id,
      restaurantId: restaurant.id,
      date,
      time,
      guests,
      tableId: selectedTableId,
      items: cart,
      subtotal,
      discountPKR,
      pointsUsed,
      total,
      advanceDue,
      advancePaid: advanceDue,
      remaining: remainingDue,
      paymentMethod,
      transactionId: transactionId.trim(),
      screenshotUrl: screenshotDataUrl,
      geminiStatus: manualOverride
        ? 'Pending'
        : geminiResult?.overallStatus || 'Pending',
      geminiConfidence: geminiResult?.confidence || 0,
      geminiChecks: geminiResult || undefined,
      status,
    });
    setActiveBookingId(created.id);
    showToast(`Booking ${created.id} sent to ${restaurant.name} for approval!`, 'success');
    setStep(5);
  };

  const handleT3hYes = () => {
    if (!activeBooking) return;
    respondTMinus3h(activeBooking.id, 'YES');
    showToast('Kitchen has started preparing your food', 'success');
    setStep(7);
  };

  const handleT3hNo = async () => {
    if (!activeBooking) return;
    const res = await confirm({
      title: 'Cancel Booking at T-3 Hours?',
      message:
        'If you cancel now, your table will be released. Refund is calculated automatically per WaitZero policy (80% if >24h before booking, 0% if <24h).',
      confirmLabel: 'Confirm Cancel',
      variant: 'danger',
    });
    if (!res.confirmed) return;
    const { refundAmount } = respondTMinus3h(activeBooking.id, 'NO');
    showToast(`Booking cancelled. Refund Rs. ${refundAmount.toLocaleString()} processed.`, 'info');
  };

  const handleArrivalClick = () => {
    if (!activeBooking) return;
    confirmCustomerArrival(activeBooking.id);
    showToast('Restaurant alerted! Your food is being served.', 'success');
  };

  const handleAddMoreSubmit = () => {
    if (!activeBooking || addMoreCart.length === 0) return;
    addItemsToBooking(activeBooking.id, addMoreCart);
    setAddMoreCart([]);
    setShowOrderMore(false);
    showToast('Additional items sent to kitchen and added to your bill!', 'success');
  };

  const handlePayFinalBill = () => {
    if (!activeBooking) return;
    completeBookingBill(activeBooking.id, finalPayMethod);
    showToast('Payment completed! Thank you for dining with WaitZero.', 'success');
  };

  const handleDownloadReceipt = () => {
    if (!activeBooking) return;
    const tbl = db.tables.find((t) => t.id === activeBooking.tableId);
    const lines = [
      `WAITZERO OFFICIAL RECEIPT`,
      `Booking ID: ${activeBooking.id}`,
      `Restaurant: ${restaurant.name} (${restaurant.city})`,
      `Customer: ${currentUser.name} (${currentUser.phone})`,
      `Date & Time: ${activeBooking.date} at ${activeBooking.time}`,
      `Table: ${tbl?.tableNumber || activeBooking.tableId} | Guests: ${activeBooking.guests}`,
      `----------------------------------------`,
      ...activeBooking.items.map(
        (i) => `${i.qty}x ${i.name} @ Rs. ${i.price} = Rs. ${i.qty * i.price}`
      ),
      `----------------------------------------`,
      `Subtotal: Rs. ${activeBooking.subtotal}`,
      `Loyalty Discount: Rs. ${activeBooking.discountPKR}`,
      `Total: Rs. ${activeBooking.total}`,
      `Advance Paid (${activeBooking.paymentMethod}, TID ${activeBooking.transactionId}): Rs. ${activeBooking.advancePaid}`,
      `Remaining Paid (${activeBooking.finalPaymentMethod || finalPayMethod}): Rs. ${activeBooking.remaining}`,
      `Status: ${activeBooking.status}`,
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `WaitZero-Receipt-${activeBooking.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Receipt downloaded!', 'success');
  };

  const existingReview = activeBooking
    ? db.reviews.find((r) => r.bookingId === activeBooking.id)
    : undefined;

  const handleSaveReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBooking) return;
    addReview({
      bookingId: activeBooking.id,
      customerId: currentUser.id,
      restaurantId: restaurant.id,
      rating: reviewRating,
      comment: reviewComment || 'Great Zero Wait Dining experience!',
    });
    showToast('Thank you! Your review has been published.', 'success');
  };

  const activeTable = activeBooking
    ? db.tables.find((t) => t.id === activeBooking.tableId)
    : db.tables.find((t) => t.id === selectedTableId);

  const stepLabels = [
    '1. Slot & Table',
    '2. Menu & Cart',
    '3. 50% Advance',
    '4. Gemini Check',
    '5. WhatsApp Confirm',
    '6. T-3h Reminder',
    '7. Arrival & Bill',
  ];

  return (
    <div className="bg-[#F9FAFB] min-h-[calc(100vh-140px)] py-8 px-4 sm:px-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate('#/customer')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B7A45] hover:underline w-fit"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Customer Dashboard
          </button>
          {activeBooking && (
            <div className="flex items-center gap-2 text-sm">
              <span className="font-mono-num font-bold text-[#1A1A1A]">{activeBooking.id}</span>
              <StatusBadge label={activeBooking.status} />
            </div>
          )}
        </div>

        {/* Stepper Header */}
        <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4 overflow-x-auto">
          <div className="flex items-center gap-2 min-w-max">
            {stepLabels.map((lbl, idx) => {
              const stepNum = idx + 1;
              const isCurrent = step === stepNum;
              const isDone = step > stepNum;
              const canJump =
                Boolean(activeBooking) && stepNum >= 5 && stepNum <= 7;
              return (
                <button
                  key={lbl}
                  type="button"
                  disabled={!canJump && !isCurrent}
                  onClick={() => {
                    if (canJump) setStep(stepNum);
                  }}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                    isCurrent
                      ? 'bg-[#0B7A45] text-white'
                      : isDone
                      ? 'bg-[#E8F5EE] text-[#0B7A45]'
                      : 'bg-gray-100 text-[#6B7280]'
                  }`}
                >
                  {lbl}
                </button>
              );
            })}
          </div>
        </div>

        {/* STEP 1: Choose Restaurant, Date, Time, Guests, Table */}
        {step === 1 && (
          <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 sm:p-8 space-y-6">
            <div>
              <h1 className="font-display font-bold text-2xl text-[#1A1A1A]">
                Step 1 &mdash; Choose Date, Time, Guests &amp; Table
              </h1>
              <p className="text-sm text-[#6B7280] mt-1">
                Bookings must be made at least 2 days in advance so the restaurant can reserve your table and prepare fresh ingredients.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">
                  Restaurant
                </label>
                <select
                  value={selectedRestId}
                  onChange={(e) => {
                    setSelectedRestId(e.target.value);
                    setSelectedTableId('');
                    setCart([]);
                  }}
                  className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm bg-white focus:outline-none focus:border-[#0B7A45]"
                >
                  {liveRestaurants.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.city})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">
                  Date (Min +2 days, Max +30 days)
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="date"
                    value={date}
                    min={minDate}
                    max={maxDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDate(val);
                      setDateError(validateBookingDate(val));
                      setSelectedTableId('');
                    }}
                    className="w-full h-12 pl-10 pr-4 rounded-xl border border-[#E5E7EB] text-sm focus:outline-none focus:border-[#0B7A45] tabular-nums"
                  />
                </div>
                {dateError && <p className="text-xs text-[#DC2626] mt-1">{dateError}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">
                  Time Slot
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {TIME_SLOTS.map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => {
                        setTime(slot);
                        setSelectedTableId('');
                      }}
                      className={`h-11 rounded-xl text-xs font-semibold border transition-colors ${
                        time === slot
                          ? 'bg-[#0B7A45] text-white border-[#0B7A45]'
                          : 'bg-white text-[#1A1A1A] border-[#E5E7EB] hover:border-[#0B7A45]'
                      }`}
                    >
                      {slot}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">
                  Number of Guests (1 to 12)
                </label>
                <select
                  value={guests}
                  onChange={(e) => {
                    setGuests(Number(e.target.value));
                    setSelectedTableId('');
                  }}
                  className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm bg-white focus:outline-none focus:border-[#0B7A45]"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? 'Guest' : 'Guests'}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Table Selector */}
            <div className="space-y-3 pt-2">
              <label className="block text-sm font-semibold text-[#1A1A1A]">
                Select Available Table
              </label>
              {availableTables.length === 0 ? (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-800">
                  No tables available for this slot, please try another time or guest count.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {availableTables.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTableId(t.id)}
                      className={`text-left rounded-xl p-4 border-2 transition-colors ${
                        selectedTableId === t.id
                          ? 'border-[#0B7A45] bg-[#E8F5EE]'
                          : 'border-[#E5E7EB] bg-white hover:border-[#0B7A45]/40'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-display font-bold text-base text-[#1A1A1A]">
                          {t.tableNumber}
                        </span>
                        <StatusBadge label="Free" tone="green" />
                      </div>
                      <div className="text-xs text-[#6B7280]">
                        {t.seats} Seats &middot; {t.location}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Venue Location & ETA Preview */}
            <RestaurantDetailMap restaurant={restaurant} compact />

            <div className="flex justify-end pt-3">
              <button
                type="button"
                disabled={Boolean(validateBookingDate(date)) || !selectedTableId}
                onClick={() => {
                  const err = validateBookingDate(date);
                  if (err) {
                    setDateError(err);
                    return;
                  }
                  setStep(2);
                }}
                className="min-h-[48px] px-7 rounded-xl bg-[#0B7A45] hover:bg-[#065F36] disabled:bg-gray-300 text-white font-semibold text-sm"
              >
                Continue to Menu &amp; Pre-Order
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: Menu and Cart */}
        {step === 2 && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="font-display font-bold text-2xl text-[#1A1A1A]">
                    Step 2 &mdash; Pre-Order Your Food
                  </h1>
                  <p className="text-sm text-[#6B7280]">
                    {restaurant.name} &middot; Table {activeTable?.tableNumber} &middot; {date} at {time}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="text-sm font-semibold text-[#0B7A45] hover:underline"
                >
                  Change Slot
                </button>
              </div>

              {restaurantMenu.length === 0 ? (
                <EmptyState
                  icon={<Utensils className="w-6 h-6" />}
                  title="No menu items yet"
                  description="This restaurant has not added dishes yet."
                />
              ) : (
                MENU_CATEGORIES.map((cat) => {
                  const items = restaurantMenu.filter((m) => m.category === cat);
                  if (items.length === 0) return null;
                  const vis = getCategoryVisual(cat);
                  return (
                    <div key={cat} className="space-y-3">
                      <h2 className="font-display font-bold text-base text-[#1A1A1A] flex items-center gap-2">
                        <span>{vis.emoji}</span>
                        {cat}
                      </h2>
                      <div className="space-y-2.5">
                        {items.map((item) => {
                          const inCart = cart.find((c) => c.menuId === item.id);
                          const qty = inCart?.qty || 0;
                          return (
                            <div
                              key={item.id}
                              className="rounded-xl border border-[#E5E7EB] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="flex items-start gap-3 min-w-0">
                                <div
                                  className={`w-11 h-11 rounded-xl flex items-center justify-center text-xl shrink-0 ${vis.bgClass}`}
                                >
                                  {vis.emoji}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-semibold text-sm text-[#1A1A1A]">
                                      {item.name}
                                    </span>
                                    <span className="text-xs text-[#6B7280]">
                                      {item.isVeg ? 'Veg' : 'Non-Veg'}
                                    </span>
                                    {!item.isAvailable && (
                                      <span className="text-xs font-semibold text-[#DC2626]">
                                        Out of Stock
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-[#6B7280] mt-0.5">{item.description}</p>
                                  <div className="font-mono-num font-bold text-sm text-[#0B7A45] mt-1">
                                    {formatPKR(item.pricePKR)}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                {!item.isAvailable ? (
                                  <span className="text-xs text-[#6B7280] px-3 py-2 bg-gray-100 rounded-lg">
                                    Unavailable
                                  </span>
                                ) : qty === 0 ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateCartQty(
                                        item.id,
                                        item.name,
                                        item.pricePKR,
                                        item.category,
                                        1
                                      )
                                    }
                                    className="min-h-[44px] px-4 rounded-xl bg-[#E8F5EE] hover:bg-[#0B7A45] text-[#0B7A45] hover:text-white text-sm font-semibold transition-colors"
                                  >
                                    + Add
                                  </button>
                                ) : (
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateCartQty(
                                          item.id,
                                          item.name,
                                          item.pricePKR,
                                          item.category,
                                          -1
                                        )
                                      }
                                      className="w-10 h-10 rounded-xl border border-[#E5E7EB] flex items-center justify-center hover:bg-gray-50"
                                      aria-label="Decrease quantity"
                                    >
                                      <Minus className="w-4 h-4" />
                                    </button>
                                    <span className="font-mono-num font-bold text-sm w-6 text-center">
                                      {qty}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateCartQty(
                                          item.id,
                                          item.name,
                                          item.pricePKR,
                                          item.category,
                                          1
                                        )
                                      }
                                      className="w-10 h-10 rounded-xl bg-[#0B7A45] text-white flex items-center justify-center"
                                      aria-label="Increase quantity"
                                    >
                                      <Plus className="w-4 h-4" />
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Cart Sidebar */}
            <div className="lg:col-span-4 bg-white rounded-2xl border border-[#E5E7EB] p-6 lg:sticky lg:top-20 space-y-4">
              <h2 className="font-display font-bold text-lg text-[#1A1A1A]">Your Pre-Order Cart</h2>
              {cart.length === 0 ? (
                <p className="text-sm text-[#6B7280]">
                  Add dishes from the menu to calculate your 50% advance payment.
                </p>
              ) : (
                <div className="space-y-3">
                  {cart.map((c) => (
                    <div
                      key={c.menuId}
                      className="flex items-center justify-between gap-2 text-sm border-b border-[#E5E7EB] pb-2"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-[#1A1A1A] truncate">
                          {c.qty}x {c.name}
                        </div>
                        <div className="text-xs text-[#6B7280] tabular-nums">
                          {formatPKR(c.price)} each
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono-num font-semibold text-[#1A1A1A]">
                          {formatPKR(c.price * c.qty)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setCart((prev) => prev.filter((x) => x.menuId !== c.menuId))
                          }
                          className="text-[#DC2626] p-1"
                          aria-label="Remove item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {currentUser.loyaltyPoints >= 100 && subtotal > 0 && (
                <label className="flex items-center justify-between p-3 rounded-xl bg-[#E8F5EE] text-xs cursor-pointer">
                  <span className="font-medium text-[#065F36]">
                    Use Loyalty Points ({currentUser.loyaltyPoints} pts available)
                  </span>
                  <input
                    type="checkbox"
                    checked={applyLoyalty}
                    onChange={(e) => setApplyLoyalty(e.target.checked)}
                    className="w-4 h-4 accent-[#0B7A45]"
                  />
                </label>
              )}

              <div className="space-y-1.5 text-sm pt-2 border-t border-[#E5E7EB] tabular-nums">
                <div className="flex justify-between text-[#6B7280]">
                  <span>Subtotal</span>
                  <span>{formatPKR(subtotal)}</span>
                </div>
                <div className="flex justify-between text-[#6B7280]">
                  <span>Service Charges</span>
                  <span>Rs. 0</span>
                </div>
                <div className="flex justify-between text-[#0B7A45]">
                  <span>Discount</span>
                  <span>-{formatPKR(discountPKR)}</span>
                </div>
                <div className="flex justify-between font-bold text-base text-[#1A1A1A] pt-2 border-t border-[#E5E7EB]">
                  <span>Total</span>
                  <span>{formatPKR(total)}</span>
                </div>
                <div className="flex justify-between text-xs font-semibold text-[#0B7A45]">
                  <span>50% Advance Due Now</span>
                  <span>{formatPKR(advanceDue)}</span>
                </div>
              </div>

              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => setStep(3)}
                className="min-h-[48px] w-full rounded-xl bg-[#0B7A45] hover:bg-[#065F36] disabled:bg-gray-300 text-white font-semibold text-sm"
              >
                Continue to 50% Advance Payment
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: Advance Payment */}
        {step === 3 && (
          <div className="max-w-3xl mx-auto bg-white rounded-2xl border border-[#E5E7EB] p-6 sm:p-8 space-y-6">
            <div>
              <h1 className="font-display font-bold text-2xl text-[#1A1A1A]">
                Step 3 &mdash; Pay 50% Advance via Easypaisa or JazzCash
              </h1>
              {activeBooking?.rejectionReason && (
                <div className="mt-3 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-[#DC2626]">
                  <strong>Previous submission rejected:</strong> {activeBooking.rejectionReason}. Please re-upload a clear screenshot below.
                </div>
              )}
            </div>

            {/* Bill Summary Box */}
            <div className="rounded-2xl bg-[#E8F5EE] border border-[#0B7A45]/20 p-5 grid grid-cols-2 sm:grid-cols-4 gap-4 tabular-nums">
              <div>
                <div className="text-xs text-[#065F36]">Subtotal</div>
                <div className="font-bold text-base text-[#1A1A1A]">
                  {formatPKR(activeBooking ? activeBooking.subtotal : subtotal)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#065F36]">Total Bill</div>
                <div className="font-bold text-base text-[#1A1A1A]">
                  {formatPKR(activeBooking ? activeBooking.total : total)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#065F36]">Advance Due (50%)</div>
                <div className="font-extrabold text-lg text-[#0B7A45]">
                  {formatPKR(activeBooking ? activeBooking.advanceDue : advanceDue)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#065F36]">Remaining at Restaurant</div>
                <div className="font-bold text-base text-[#1A1A1A]">
                  {formatPKR(activeBooking ? activeBooking.remaining : remainingDue)}
                </div>
              </div>
            </div>

            {/* Payment Method Selector */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {(
                [
                  {
                    method: 'Easypaisa' as PaymentMethod,
                    number: restaurant.easypaisaNumber,
                  },
                  {
                    method: 'JazzCash' as PaymentMethod,
                    number: restaurant.jazzcashNumber,
                  },
                ] as const
              ).map((opt) => (
                <div
                  key={opt.method}
                  onClick={() => setPaymentMethod(opt.method)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') setPaymentMethod(opt.method);
                  }}
                  className={`rounded-2xl p-4 border-2 cursor-pointer transition-colors ${
                    paymentMethod === opt.method
                      ? 'border-[#0B7A45] bg-[#E8F5EE]/40'
                      : 'border-[#E5E7EB] bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-display font-bold text-base text-[#1A1A1A]">
                      {opt.method}
                    </span>
                    {paymentMethod === opt.method && (
                      <CheckCircle2 className="w-5 h-5 text-[#0B7A45]" />
                    )}
                  </div>
                  <div className="text-xs text-[#6B7280] mb-1">
                    Account Title: <strong className="text-[#1A1A1A]">{restaurant.accountTitle}</strong>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-2 bg-white border border-[#E5E7EB] rounded-xl px-3 py-2">
                    <span className="font-mono-num font-bold text-sm text-[#1A1A1A]">
                      {opt.number}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCopyNumber(opt.number);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B7A45] hover:underline"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copy
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] p-4 text-sm text-[#1A1A1A]">
              Send{' '}
              <strong className="text-[#0B7A45]">
                {formatPKR(activeBooking ? activeBooking.advanceDue : advanceDue)}
              </strong>{' '}
              to this number from your {paymentMethod} app, then enter Transaction ID and upload screenshot below.
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">
                  Transaction ID (minimum 6 alphanumeric characters)
                </label>
                <input
                  type="text"
                  value={transactionId}
                  onChange={(e) => setTransactionId(e.target.value)}
                  placeholder="e.g. EP9842103"
                  className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm font-mono-num focus:outline-none focus:border-[#0B7A45]"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">
                  Payment Screenshot (Image only, max 5MB)
                </label>
                {!screenshotDataUrl ? (
                  <label className="flex flex-col items-center justify-center border-2 border-dashed border-[#E5E7EB] hover:border-[#0B7A45] rounded-2xl p-6 cursor-pointer transition-colors">
                    <Upload className="w-7 h-7 text-[#0B7A45] mb-2" />
                    <span className="text-sm font-semibold text-[#1A1A1A]">
                      Click to upload payment screenshot
                    </span>
                    <span className="text-xs text-[#6B7280] mt-1">PNG, JPG, WEBP up to 5MB</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                ) : (
                  <div className="border border-[#E5E7EB] rounded-2xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[#6B7280] truncate">
                        {screenshotName || 'Uploaded screenshot'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setScreenshotDataUrl('');
                          setScreenshotName('');
                        }}
                        className="text-xs font-semibold text-[#DC2626] hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                    <img
                      src={screenshotDataUrl}
                      alt="Payment screenshot preview"
                      className="max-h-64 rounded-xl border border-[#E5E7EB] mx-auto object-contain"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-[#0B7A45] font-medium">
              <Sparkles className="w-4 h-4 shrink-0" />
              Gemini AI will verify your screenshot in seconds.
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              {!activeBooking && (
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="min-h-[48px] px-6 rounded-xl border border-[#E5E7EB] text-sm font-semibold text-[#1A1A1A]"
                >
                  Back to Cart
                </button>
              )}
              <button
                type="button"
                onClick={handleSubmitAdvanceForGemini}
                className="min-h-[48px] flex-1 rounded-xl bg-[#0B7A45] hover:bg-[#065F36] text-white font-semibold text-sm"
              >
                Pay &amp; Submit for Gemini Verification
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: Gemini Verification */}
        {step === 4 && (
          <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-[#E5E7EB] p-6 sm:p-8 space-y-6">
            {verifying ? (
              <div className="py-12 text-center space-y-4">
                <Loader2 className="w-10 h-10 text-[#0B7A45] animate-spin mx-auto" />
                <h2 className="font-display font-bold text-xl text-[#1A1A1A]">
                  Gemini is verifying your screenshot...
                </h2>
                <p className="text-sm text-[#6B7280]">
                  Checking amount, Transaction ID, date, receiver number, and receipt authenticity.
                </p>
              </div>
            ) : geminiApiError ? (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3">
                  <XCircle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-sm text-[#DC2626]">
                      Gemini Verification Service Error
                    </div>
                    <p className="text-xs text-[#6B7280] mt-1">{geminiApiError}</p>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-3">
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="min-h-[48px] flex-1 rounded-xl border border-[#0B7A45] text-[#0B7A45] font-semibold text-sm"
                  >
                    Upload Again
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSendToRestaurant(true)}
                    className="min-h-[48px] flex-1 rounded-xl bg-[#0B7A45] text-white font-semibold text-sm"
                  >
                    Submit for Manual Restaurant Verification
                  </button>
                </div>
              </div>
            ) : geminiResult ? (
              <div className="space-y-5">
                <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-4">
                  <div>
                    <h2 className="font-display font-bold text-xl text-[#1A1A1A]">
                      Gemini AI Screenshot Verification
                    </h2>
                    <p className="text-xs text-[#6B7280] mt-0.5">{geminiResult.summary}</p>
                  </div>
                  <StatusBadge
                    label={`${geminiResult.overallStatus} (${geminiResult.confidence}%)`}
                    tone={geminiResult.overallStatus === 'Verified' ? 'green' : 'red'}
                  />
                </div>

                <div className="space-y-3">
                  {[
                    {
                      title: '1. Amount Matches',
                      passed: geminiResult.amountMatches.passed,
                      detail: geminiResult.amountMatches.detail,
                    },
                    {
                      title: '2. Transaction ID Found',
                      passed: geminiResult.transactionIdFound.passed,
                      detail: geminiResult.transactionIdFound.detail,
                    },
                    {
                      title: '3. Date Check',
                      passed: geminiResult.dateCheck.passed,
                      detail: geminiResult.dateCheck.detail,
                    },
                    {
                      title: '4. Receiver Check',
                      passed: geminiResult.receiverCheck.passed,
                      detail: geminiResult.receiverCheck.detail,
                    },
                    {
                      title: '5. Authenticity Check',
                      passed: geminiResult.authenticityCheck.passed,
                      detail: `${geminiResult.authenticityCheck.detail} (Confidence ${geminiResult.confidence}%)`,
                    },
                  ].map((chk) => (
                    <div
                      key={chk.title}
                      className={`rounded-xl border p-3.5 flex items-start gap-3 ${
                        chk.passed
                          ? 'border-[#0B7A45]/30 bg-[#E8F5EE]/40'
                          : 'border-[#DC2626]/30 bg-red-50/60'
                      }`}
                    >
                      {chk.passed ? (
                        <CheckCircle2 className="w-5 h-5 text-[#0B7A45] shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm text-[#1A1A1A]">{chk.title}</span>
                          <span
                            className={`text-xs font-bold ${
                              chk.passed ? 'text-[#0B7A45]' : 'text-[#DC2626]'
                            }`}
                          >
                            {chk.passed ? 'PASS' : 'FAIL'}
                          </span>
                        </div>
                        <p className="text-xs text-[#6B7280] mt-0.5">{chk.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>

                {geminiResult.overallStatus === 'Verified' ? (
                  <button
                    type="button"
                    onClick={() => handleSendToRestaurant(false)}
                    className="min-h-[48px] w-full rounded-xl bg-[#0B7A45] hover:bg-[#065F36] text-white font-semibold text-sm"
                  >
                    Send to Restaurant for Approval
                  </button>
                ) : (
                  <div className="space-y-3">
                    <p className="text-xs text-[#6B7280]">
                      One or more checks failed. Upload a clearer screenshot showing the exact advance amount, TID, and receiver number, or send for manual restaurant verification.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-3">
                      <button
                        type="button"
                        onClick={() => setStep(3)}
                        className="min-h-[48px] flex-1 rounded-xl border border-[#0B7A45] text-[#0B7A45] font-semibold text-sm"
                      >
                        Upload Again
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSendToRestaurant(true)}
                        className="min-h-[48px] flex-1 rounded-xl bg-[#0B7A45] text-white font-semibold text-sm"
                      >
                        Send for Manual Review
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        )}

        {/* STEP 5: WhatsApp Confirmation */}
        {step === 5 && activeBooking && (
          <div className="max-w-3xl mx-auto bg-white rounded-2xl border border-[#E5E7EB] p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="font-display font-bold text-2xl text-[#1A1A1A]">
                Step 5 &mdash; Restaurant Approval &amp; WhatsApp Confirmation
              </h2>
              <StatusBadge label={activeBooking.status} />
            </div>

            {activeBooking.rejectionReason ? (
              <div className="rounded-xl bg-red-50 border border-red-200 p-4 space-y-3">
                <div className="text-sm font-semibold text-[#DC2626]">
                  Payment Rejected: {activeBooking.rejectionReason}
                </div>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="min-h-[44px] px-5 rounded-xl bg-[#DC2626] text-white text-sm font-semibold"
                >
                  Re-upload Payment Screenshot
                </button>
              </div>
            ) : activeBooking.status === 'Ordered' || activeBooking.status === 'PaymentVerified' ? (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-5 text-sm text-amber-900 space-y-3">
                <div className="font-bold">Waiting for {restaurant.name} to Approve</div>
                <p>
                  Your pre-order and 50% advance ({formatPKR(activeBooking.advancePaid)}) are in {restaurant.name}&apos;s Verification Queue. As soon as the restaurant approves, your WhatsApp confirmation will appear below.
                </p>
                {(() => {
                  const waUrl = buildWhatsAppChatUrl(
                    restaurant.phone,
                    `Assalam-o-Alaikum ${restaurant.name}, I just submitted advance payment for WaitZero booking ${activeBooking.id} (${activeBooking.date} at ${activeBooking.time}).`
                  );
                  return waUrl ? (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#25D366] text-white text-xs font-semibold"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      Message {restaurant.name} on WhatsApp
                    </a>
                  ) : null;
                })()}
              </div>
            ) : (
              <div className="space-y-5">
                <div className="rounded-xl bg-[#E8F5EE] border border-[#0B7A45]/20 p-4 text-sm text-[#065F36] font-medium">
                  Booking confirmed! Your table ({activeTable?.tableNumber}) and order are locked in.
                </div>

                <WhatsAppPanel
                  restaurantName={restaurant.name}
                  customerName={currentUser.name}
                  messages={activeBooking.whatsappLog}
                />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  {(() => {
                    const waUrl = buildWhatsAppChatUrl(
                      restaurant.phone,
                      `Assalam-o-Alaikum ${restaurant.name}, regarding my confirmed WaitZero booking ${activeBooking.id} (${activeBooking.date} at ${activeBooking.time}).`
                    );
                    return waUrl ? (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[48px] px-5 rounded-xl bg-[#25D366] hover:bg-[#1FB858] text-white font-semibold text-sm inline-flex items-center gap-2"
                      >
                        <MessageSquare className="w-4 h-4" />
                        Chat on WhatsApp
                      </a>
                    ) : <span />;
                  })()}
                  <button
                    type="button"
                    onClick={() => setStep(6)}
                    className="min-h-[48px] px-7 rounded-xl bg-[#0B7A45] hover:bg-[#065F36] text-white font-semibold text-sm"
                  >
                    Continue to T-3 Hours Reconfirmation
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 6: T-3 Hours Reconfirmation */}
        {step === 6 && activeBooking && (
          <div className="max-w-3xl mx-auto bg-white rounded-2xl border border-[#E5E7EB] p-6 sm:p-8 space-y-6">
            <div>
              <h2 className="font-display font-bold text-2xl text-[#1A1A1A]">
                Step 6 &mdash; T-3 Hours Reconfirmation
              </h2>
              <p className="text-sm text-[#0B7A45] font-semibold mt-1">
                Your visit is in 3 hours &middot; {activeBooking.date} at {activeBooking.time} (Table{' '}
                {activeTable?.tableNumber})
              </p>
            </div>

            <div className="rounded-2xl bg-[#ECE5DD] p-4 border border-[#E5E7EB] max-w-md mx-auto">
              <div className="bg-white rounded-xl p-4 text-sm text-[#1A1A1A] leading-relaxed">
                <div className="text-xs font-bold text-[#0B7A45] mb-1">
                  {restaurant.name} &middot; reminder_3h
                </div>
                Assalam-o-Alaikum {currentUser.name}! Reminder: Your table at {restaurant.name} is
                booked today at {activeBooking.time}, Table {activeTable?.tableNumber}. Are you still
                coming? Reply YES to start preparation, or NO to cancel. - WaitZero
              </div>
            </div>

            {activeBooking.status === 'Confirmed' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg mx-auto">
                <button
                  type="button"
                  onClick={handleT3hYes}
                  className="min-h-[48px] rounded-xl bg-[#0B7A45] hover:bg-[#065F36] text-white font-semibold text-sm"
                >
                  Yes, I&apos;m Coming
                </button>
                <button
                  type="button"
                  onClick={handleT3hNo}
                  className="min-h-[48px] rounded-xl border-2 border-[#DC2626] text-[#DC2626] hover:bg-red-50 font-semibold text-sm"
                >
                  Can&apos;t Come
                </button>
              </div>
            ) : activeBooking.status === 'Cancelled' ? (
              <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-[#DC2626]">
                Booking cancelled. Refund of {formatPKR(activeBooking.refundAmount || 0)} will be sent in 2-3 working days.
              </div>
            ) : (
              <div className="text-center space-y-4">
                <p className="text-sm font-semibold text-[#0B7A45]">
                  Kitchen is preparing your pre-ordered food!
                </p>
                <button
                  type="button"
                  onClick={() => setStep(7)}
                  className="min-h-[48px] px-7 rounded-xl bg-[#0B7A45] text-white font-semibold text-sm"
                >
                  Go to Arrival &amp; Dining
                </button>
              </div>
            )}
          </div>
        )}

        {/* STEP 7: Arrival & Dining */}
        {step === 7 && activeBooking && (
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 sm:p-8 space-y-6">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h2 className="font-display font-bold text-2xl text-[#1A1A1A]">
                    Step 7 &mdash; Arrival, Dining &amp; Final Bill
                  </h2>
                  <p className="text-sm text-[#6B7280]">
                    {restaurant.name} &middot; Table {activeTable?.tableNumber}
                  </p>
                </div>
                <StatusBadge label={activeBooking.status} />
              </div>

              {/* Arrival CTA */}
              {activeBooking.status === 'Preparing' && (
                <div className="bg-[#E8F5EE] rounded-2xl p-6 text-center space-y-4">
                  <p className="text-sm text-[#065F36] font-medium">
                    Seated at Table {activeTable?.tableNumber}? Tap below to notify the kitchen immediately.
                  </p>
                  <button
                    type="button"
                    onClick={handleArrivalClick}
                    className="min-h-[56px] w-full sm:w-auto px-8 rounded-2xl bg-[#0B7A45] hover:bg-[#065F36] text-white font-display font-bold text-base shadow-md"
                  >
                    Main Table Par Aa Gaya Hoon / I&apos;m At My Table ({activeTable?.tableNumber})
                  </button>
                </div>
              )}

              {activeBooking.status === 'Served' && !showFinalBill && (
                <div className="space-y-5">
                  <div className="rounded-xl bg-[#E8F5EE] border border-[#0B7A45]/20 p-4 text-center font-semibold text-[#065F36]">
                    Your food is being served. Enjoy your meal!
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <button
                      type="button"
                      onClick={() => setShowFinalBill(true)}
                      className="min-h-[52px] rounded-xl bg-[#0B7A45] hover:bg-[#065F36] text-white font-semibold text-base flex items-center justify-center gap-2"
                    >
                      <Receipt className="w-5 h-5" />
                      Ask for Bill
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowOrderMore((s) => !s)}
                      className="min-h-[52px] rounded-xl border-2 border-[#0B7A45] text-[#0B7A45] hover:bg-[#E8F5EE] font-semibold text-base flex items-center justify-center gap-2"
                    >
                      <Plus className="w-5 h-5" />
                      Order Another Item
                    </button>
                  </div>
                </div>
              )}

              {/* Order Another Item Drawer */}
              {showOrderMore && activeBooking.status === 'Served' && (
                <div className="rounded-2xl border border-[#E5E7EB] p-5 space-y-4 bg-[#F9FAFB]">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display font-bold text-lg text-[#1A1A1A]">
                      Add More Items to Your Table
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowOrderMore(false)}
                      className="text-xs font-semibold text-[#6B7280]"
                    >
                      Close
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {restaurantMenu
                      .filter((m) => m.isAvailable)
                      .map((m) => {
                        const existing = addMoreCart.find((a) => a.menuId === m.id);
                        return (
                          <div
                            key={m.id}
                            className="bg-white rounded-xl border border-[#E5E7EB] p-3 flex items-center justify-between gap-2"
                          >
                            <div>
                              <div className="font-semibold text-sm text-[#1A1A1A]">{m.name}</div>
                              <div className="text-xs text-[#0B7A45] font-mono-num">
                                {formatPKR(m.pricePKR)}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setAddMoreCart((prev) => {
                                  const idx = prev.findIndex((x) => x.menuId === m.id);
                                  if (idx >= 0) {
                                    return prev.map((x, k) =>
                                      k === idx ? { ...x, qty: x.qty + 1 } : x
                                    );
                                  }
                                  return [
                                    ...prev,
                                    {
                                      menuId: m.id,
                                      name: m.name,
                                      price: m.pricePKR,
                                      qty: 1,
                                      category: m.category,
                                    },
                                  ];
                                });
                              }}
                              className="px-3 py-2 rounded-lg bg-[#E8F5EE] text-[#0B7A45] text-xs font-semibold"
                            >
                              + Add {existing ? `(${existing.qty})` : ''}
                            </button>
                          </div>
                        );
                      })}
                  </div>
                  {addMoreCart.length > 0 && (
                    <button
                      type="button"
                      onClick={handleAddMoreSubmit}
                      className="min-h-[48px] w-full rounded-xl bg-[#0B7A45] text-white font-semibold text-sm"
                    >
                      Send Add-On Order to Kitchen ({addMoreCart.reduce((s, i) => s + i.qty, 0)} items)
                    </button>
                  )}
                </div>
              )}

              {/* Final Bill */}
              {(showFinalBill || activeBooking.status === 'Completed') && (
                <div className="rounded-2xl border border-[#E5E7EB] p-6 space-y-5 bg-[#F9FAFB]">
                  <h3 className="font-display font-bold text-xl text-[#1A1A1A]">Final Bill</h3>
                  <div className="space-y-2 text-sm">
                    {activeBooking.items.map((item) => (
                      <div key={item.menuId} className="flex justify-between tabular-nums">
                        <span>
                          {item.qty}x {item.name} ({formatPKR(item.price)} each)
                        </span>
                        <span className="font-semibold">{formatPKR(item.qty * item.price)}</span>
                      </div>
                    ))}
                  </div>

                  <div className="border-t border-[#E5E7EB] pt-3 space-y-1.5 text-sm tabular-nums">
                    <div className="flex justify-between text-[#6B7280]">
                      <span>Subtotal</span>
                      <span>{formatPKR(activeBooking.subtotal)}</span>
                    </div>
                    {activeBooking.discountPKR > 0 && (
                      <div className="flex justify-between text-[#0B7A45]">
                        <span>Loyalty Discount</span>
                        <span>-{formatPKR(activeBooking.discountPKR)}</span>
                      </div>
                    )}
                    <div className="flex justify-between font-bold text-[#1A1A1A]">
                      <span>Total</span>
                      <span>{formatPKR(activeBooking.total)}</span>
                    </div>
                    <div className="flex justify-between text-[#0B7A45]">
                      <span>Advance Paid (Deducted)</span>
                      <span>-{formatPKR(activeBooking.advancePaid)}</span>
                    </div>
                    <div className="flex justify-between font-extrabold text-lg text-[#1A1A1A] pt-2 border-t border-[#E5E7EB]">
                      <span>Remaining to Pay</span>
                      <span>{formatPKR(activeBooking.remaining)}</span>
                    </div>
                  </div>

                  {activeBooking.status !== 'Completed' ? (
                    <div className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-[#1A1A1A] mb-2">
                          Choose Payment Method
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          {(['Cash', 'Card', 'Easypaisa', 'JazzCash'] as FinalPaymentMethod[]).map(
                            (pm) => (
                              <button
                                key={pm}
                                type="button"
                                onClick={() => setFinalPayMethod(pm)}
                                className={`h-11 rounded-xl border text-xs font-semibold ${
                                  finalPayMethod === pm
                                    ? 'bg-[#0B7A45] text-white border-[#0B7A45]'
                                    : 'bg-white text-[#1A1A1A] border-[#E5E7EB]'
                                }`}
                              >
                                {pm}
                              </button>
                            )
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handlePayFinalBill}
                        className="min-h-[48px] w-full rounded-xl bg-[#0B7A45] hover:bg-[#065F36] text-white font-semibold text-base"
                      >
                        Pay Now ({formatPKR(activeBooking.remaining)})
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#E8F5EE] p-4 rounded-xl">
                        <div className="flex items-center gap-2 text-sm font-semibold text-[#065F36]">
                          <Check className="w-5 h-5 text-[#0B7A45]" />
                          Bill Paid via {activeBooking.finalPaymentMethod || finalPayMethod}
                        </div>
                        <button
                          type="button"
                          onClick={handleDownloadReceipt}
                          className="min-h-[44px] px-4 rounded-xl bg-white border border-[#0B7A45] text-[#0B7A45] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                        >
                          <Download className="w-4 h-4" />
                          Download Receipt
                        </button>
                      </div>

                      {!existingReview ? (
                        <form onSubmit={handleSaveReview} className="bg-white rounded-xl border border-[#E5E7EB] p-4 space-y-3">
                          <h4 className="font-display font-bold text-base text-[#1A1A1A]">
                            Rate Your Experience
                          </h4>
                          <div className="flex items-center gap-2">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <button
                                key={star}
                                type="button"
                                onClick={() => setReviewRating(star)}
                                className="p-1"
                                aria-label={`Rate ${star} stars`}
                              >
                                <Star
                                  className={`w-7 h-7 ${
                                    star <= reviewRating
                                      ? 'text-[#F59E0B] fill-[#F59E0B]'
                                      : 'text-gray-300'
                                  }`}
                                />
                              </button>
                            ))}
                          </div>
                          <textarea
                            rows={2}
                            value={reviewComment}
                            onChange={(e) => setReviewComment(e.target.value)}
                            placeholder="Share feedback on food quality and zero-wait dining..."
                            className="w-full p-3 rounded-xl border border-[#E5E7EB] text-sm focus:outline-none focus:border-[#0B7A45]"
                          />
                          <button
                            type="submit"
                            className="min-h-[44px] px-5 rounded-xl bg-[#0B7A45] text-white text-sm font-semibold"
                          >
                            Submit Review
                          </button>
                        </form>
                      ) : (
                        <div className="text-xs text-[#0B7A45] font-semibold">
                          You rated this visit {existingReview.rating}/5 stars. Thank you!
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Live WhatsApp Feed for Booking */}
              <div className="pt-4 border-t border-[#E5E7EB] space-y-3">
                <WhatsAppPanel
                  restaurantName={restaurant.name}
                  customerName={currentUser.name}
                  messages={activeBooking.whatsappLog}
                  title={`${restaurant.name} WhatsApp Updates`}
                />
                {(() => {
                  const waUrl = buildWhatsAppChatUrl(
                    restaurant.phone,
                    `Assalam-o-Alaikum ${restaurant.name}, I am checking in regarding my WaitZero booking ${activeBooking.id} (${activeBooking.date} at ${activeBooking.time}).`
                  );
                  return waUrl ? (
                    <div className="flex justify-end">
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[42px] px-4 rounded-xl bg-[#25D366] hover:bg-[#1FB858] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Chat with {restaurant.name} on WhatsApp
                      </a>
                    </div>
                  ) : null;
                })()}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
