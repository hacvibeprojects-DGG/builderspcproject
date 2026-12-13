import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Check,
  CheckCircle2,
  ChefHat,
  CreditCard,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  LayoutDashboard,
  ListOrdered,
  Loader2,
  Lock,
  MessageSquare,
  Phone,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Trash2,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import { EmptyState } from '../components/EmptyState';
import { StatusBadge } from '../components/StatusBadge';
import { WhatsAppPanel } from '../components/WhatsAppPanel';
import { RestaurantLocationPicker } from '../components/maps/RestaurantLocationPicker';
import type {
  Booking,
  BookingStatus,
  MenuCategory,
  MenuItem,
  RestaurantTable,
  TableLocation,
  WhatsAppProvider,
} from '../types/waitzero';
import {
  CUISINE_OPTIONS,
  estimateItemPrepMinutes,
  formatPakPhone,
  formatPKR,
  MENU_CATEGORIES,
  PAKISTAN_CITIES,
  TIME_SLOTS,
  validatePakPhone,
  validatePassword,
} from '../utils/validators';
import { buildWhatsAppChatUrl, DEFAULT_WHATSAPP_TEMPLATES } from '../utils/whatsapp';

type RestTab =
  | 'overview'
  | 'orders'
  | 'verification'
  | 'tables'
  | 'menu'
  | 'kitchen'
  | 'payments'
  | 'customers'
  | 'analytics'
  | 'reviews'
  | 'whatsapp'
  | 'profile';

export const RestaurantDashboard: React.FC<{ navigate: (hash: string) => void }> = ({
  navigate,
}) => {
  const {
    db,
    currentUser,
    firebaseUser,
    saveRestaurantProfile,
    submitRestaurantGoLive,
    upsertMenuItem,
    deleteMenuItem,
    upsertTable,
    deleteTable,
    setTableStatus,
    approveBookingPayment,
    rejectBookingPayment,
    updateBookingStatusByRestaurant,
    saveWhatsAppSettings,
    replyReview,
    sendCustomerOfferNotification,
    changeAccountPassword,
    resendVerificationEmail,
  } = useStore();
  const { showToast, confirm } = useToast();

  const existingRest = currentUser
    ? db.restaurants.find((r) => r.ownerId === currentUser.id)
    : undefined;

  const [tab, setTab] = useState<RestTab>('overview');
  const [activeOnboardingStep, setActiveOnboardingStep] = useState<number | null>(null);
  const [dismissedArrivals, setDismissedArrivals] = useState<string[]>([]);
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [savingPass, setSavingPass] = useState(false);

  // Profile / Onboarding Step 1 state
  const [restName, setRestName] = useState(existingRest?.name || '');
  const [restAddress, setRestAddress] = useState(existingRest?.address || '');
  const [restCity, setRestCity] = useState(existingRest?.city || currentUser?.city || 'Islamabad');
  const [restCuisines, setRestCuisines] = useState<string[]>(existingRest?.cuisine || ['Desi']);
  const [openTime, setOpenTime] = useState(existingRest?.openTime || '12:00');
  const [closeTime, setCloseTime] = useState(existingRest?.closeTime || '23:00');
  const [restPhone, setRestPhone] = useState(existingRest?.phone || currentUser?.phone || '');
  const [mapsLink, setMapsLink] = useState(existingRest?.mapsLink || '');
  const [restPlaceId, setRestPlaceId] = useState(existingRest?.placeId || '');
  const [restLat, setRestLat] = useState<number | undefined>(existingRest?.lat);
  const [restLng, setRestLng] = useState<number | undefined>(existingRest?.lng);
  const [restDesc, setRestDesc] = useState(existingRest?.description || '');
  const [restLogo, setRestLogo] = useState(existingRest?.logo || '');

  // Payment Numbers (Step 4)
  const [easypaisaNum, setEasypaisaNum] = useState(existingRest?.easypaisaNumber || '');
  const [jazzcashNum, setJazzcashNum] = useState(existingRest?.jazzcashNumber || '');
  const [accountTitle, setAccountTitle] = useState(existingRest?.accountTitle || '');

  // Menu form (Step 2 & Menu Manager)
  const [editingDishId, setEditingDishId] = useState<string | null>(null);
  const [dishName, setDishName] = useState('');
  const [dishPrice, setDishPrice] = useState('850');
  const [dishCat, setDishCat] = useState<MenuCategory>('Karahi');
  const [dishVeg, setDishVeg] = useState(false);
  const [dishDesc, setDishDesc] = useState('');
  const [dishAvail, setDishAvail] = useState(true);

  // Table form (Step 3 & Tables)
  const [tableNum, setTableNum] = useState('T-10');
  const [tableSeats, setTableSeats] = useState<2 | 4 | 6 | 8>(4);
  const [tableLoc, setTableLoc] = useState<TableLocation>('Indoor');

  // Orders & modals
  const [orderFilter, setOrderFilter] = useState<'All' | BookingStatus>('All');
  const [orderSearch, setOrderSearch] = useState('');
  const [inspectBooking, setInspectBooking] = useState<Booking | null>(null);
  const [enlargedScreenshot, setEnlargedScreenshot] = useState<string | null>(null);

  // Customers & Offers
  const [custSearch, setCustSearch] = useState('');
  const [offerTargetId, setOfferTargetId] = useState<string | null>(null);
  const [offerText, setOfferText] = useState(
    'Special 15% off your next pre-order this weekend! Book 2 days ahead on WaitZero.'
  );

  // Reviews reply
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  // Analytics Gemini Insight
  const [aiInsights, setAiInsights] = useState<string[]>([]);
  const [loadingInsights, setLoadingInsights] = useState(false);

  // Kitchen Gemini Prep Estimate cache
  const [prepOverrides, setPrepOverrides] = useState<Record<string, number>>({});
  const [loadingPrepId, setLoadingPrepId] = useState<string | null>(null);

  // WhatsApp API & Quick Connect settings
  const existingWa = existingRest
    ? db.whatsappSettings.find((w) => w.restaurantId === existingRest.id)
    : undefined;
  const [waConnectMode, setWaConnectMode] = useState<'quick' | 'api'>(
    existingWa?.provider && existingWa.provider !== 'WhatsApp Direct' && existingWa.isConnected
      ? 'api'
      : 'quick'
  );
  const [waProvider, setWaProvider] = useState<WhatsAppProvider>(
    existingWa?.provider && existingWa.provider !== 'WhatsApp Direct'
      ? existingWa.provider
      : 'Meta WhatsApp Business API'
  );
  const [waPhoneId, setWaPhoneId] = useState(existingWa?.phoneNumberId || '');
  const [waWabaId, setWaWabaId] = useState(existingWa?.wabaId || '');
  const [waToken, setWaToken] = useState(existingWa?.accessToken || '');
  const [showWaToken, setShowWaToken] = useState(false);
  const [waBusinessPhone, setWaBusinessPhone] = useState(
    existingWa?.businessPhone || existingRest?.phone || currentUser?.phone || ''
  );
  const [waTemplates, setWaTemplates] = useState(
    existingWa?.templates || DEFAULT_WHATSAPP_TEMPLATES
  );
  const [showTestChat, setShowTestChat] = useState(false);
  const [testingWa, setTestingWa] = useState(false);

  const hydratedRestIdRef = React.useRef<string | null>(null);
  useEffect(() => {
    if (!existingRest || hydratedRestIdRef.current === existingRest.id) return;
    hydratedRestIdRef.current = existingRest.id;
    setRestName(existingRest.name || '');
    setRestAddress(existingRest.address || '');
    setRestCity(existingRest.city || currentUser?.city || 'Islamabad');
    setRestCuisines(existingRest.cuisine?.length ? existingRest.cuisine : ['Desi']);
    setOpenTime(existingRest.openTime || '12:00');
    setCloseTime(existingRest.closeTime || '23:00');
    setRestPhone(existingRest.phone || currentUser?.phone || '');
    setMapsLink(existingRest.mapsLink || '');
    setRestPlaceId(existingRest.placeId || '');
    setRestLat(existingRest.lat);
    setRestLng(existingRest.lng);
    setRestDesc(existingRest.description || '');
    setRestLogo(existingRest.logo || '');
    setEasypaisaNum(existingRest.easypaisaNumber || '');
    setJazzcashNum(existingRest.jazzcashNumber || '');
    setAccountTitle(existingRest.accountTitle || '');
  }, [existingRest, currentUser?.city, currentUser?.phone]);

  const hydratedWaIdRef = React.useRef<string | null>(null);
  useEffect(() => {
    if (!existingWa || hydratedWaIdRef.current === existingWa.id) return;
    hydratedWaIdRef.current = existingWa.id;
    if (existingWa.provider === 'WhatsApp Direct') {
      setWaConnectMode('quick');
    } else {
      setWaConnectMode(existingWa.isConnected ? 'api' : 'quick');
      setWaProvider(existingWa.provider || 'Meta WhatsApp Business API');
    }
    setWaPhoneId(existingWa.phoneNumberId || '');
    setWaWabaId(existingWa.wabaId || '');
    setWaToken(existingWa.accessToken || '');
    setWaBusinessPhone(existingWa.businessPhone || existingRest?.phone || '');
    setWaTemplates(existingWa.templates || DEFAULT_WHATSAPP_TEMPLATES);
  }, [existingWa, existingRest?.phone]);

  if (!currentUser || currentUser.role !== 'restaurant') {
    return (
      <div className="py-16 px-4">
        <EmptyState
          icon={<Store className="w-7 h-7" />}
          title="Restaurant Dashboard Access"
          description="Please login or sign up with a Restaurant Account to manage your tables, menu, and pre-orders."
          actionLabel="Go to Login"
          onAction={() => navigate('#/login')}
        />
      </div>
    );
  }

  const myMenu = existingRest
    ? db.menus.filter((m) => m.restaurantId === existingRest.id)
    : [];
  const myTables = existingRest
    ? db.tables.filter((t) => t.restaurantId === existingRest.id)
    : [];
  const myBookings = existingRest
    ? db.bookings.filter((b) => b.restaurantId === existingRest.id)
    : [];
  const myReviews = existingRest
    ? db.reviews.filter((r) => r.restaurantId === existingRest.id)
    : [];

  // Onboarding Checklist completion
  const step1Done = Boolean(
    existingRest &&
      existingRest.name.trim() &&
      existingRest.address.trim() &&
      existingRest.phone.trim() &&
      existingRest.cuisine.length > 0
  );
  const step2Done = myMenu.length >= 5;
  const step3Done = myTables.length >= 3;
  const step4Done = Boolean(
    existingRest &&
      existingRest.easypaisaNumber.trim() &&
      existingRest.jazzcashNumber.trim() &&
      existingRest.accountTitle.trim()
  );
  const step5Done = Boolean(existingWa?.isConnected);
  const step6Done = Boolean(existingRest?.status === 'Pending' || existingRest?.status === 'Approved');

  const completedStepsCount = [step1Done, step2Done, step3Done, step4Done, step5Done, step6Done].filter(
    Boolean
  ).length;
  const progressPercent = Math.round((completedStepsCount / 6) * 100);
  const canGoLive = step1Done && step2Done && step3Done && step4Done;

  // Derived restaurant KPIs
  const pendingVerifications = myBookings.filter(
    (b) => (b.status === 'PaymentVerified' || b.status === 'Ordered') && !b.rejectionReason
  );
  const todayISO = new Date().toISOString().slice(0, 10);
  const todaysBookings = myBookings.filter((b) => b.date === todayISO || b.createdAt.slice(0, 10) === todayISO);
  const occupiedCount = myTables.filter((t) => t.status === 'Occupied' || t.status === 'Reserved').length;
  const todaysRevenue = myBookings
    .filter((b) => b.createdAt.slice(0, 10) === todayISO && b.status !== 'Cancelled')
    .reduce((sum, b) => sum + (b.status === 'Completed' ? b.total : b.advancePaid), 0);
  const noShowOrCancelled = myBookings.filter(
    (b) => b.status === 'Cancelled' || b.status === 'NoShow'
  ).length;
  const noShowRisk = myBookings.length
    ? Math.round((noShowOrCancelled / myBookings.length) * 100)
    : 0;

  // Arrival Alerts (customer clicked I'm At My Table)
  const activeArrivalAlerts = myBookings.filter(
    (b) => b.arrivedAt && b.status === 'Served' && !dismissedArrivals.includes(b.id)
  );

  // Kitchen queue (Preparing)
  const kitchenQueue = useMemo(() => {
    return myBookings
      .filter((b) => b.status === 'Preparing')
      .sort((a, b) => a.time.localeCompare(b.time));
  }, [myBookings]);

  const handleSaveProfile = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!restName.trim() || !restAddress.trim()) {
      showToast('Restaurant Name and Address are required.', 'error');
      return;
    }
    if (validatePakPhone(restPhone)) {
      showToast('Enter a valid Pakistani phone number (03xx-xxxxxxx).', 'error');
      return;
    }
    if (restCuisines.length === 0) {
      showToast('Select at least one cuisine.', 'error');
      return;
    }
    saveRestaurantProfile(currentUser.id, {
      name: restName.trim(),
      address: restAddress.trim(),
      city: restCity,
      cuisine: restCuisines,
      openTime,
      closeTime,
      openingHours: `${openTime} - ${closeTime}`,
      phone: restPhone.trim(),
      mapsLink: mapsLink.trim(),
      placeId: restPlaceId || undefined,
      lat: restLat,
      lng: restLng,
      description: restDesc.trim() || 'Authentic Pakistani dining with WaitZero pre-ordering.',
      logo: restLogo,
    });
    showToast('Restaurant profile saved!', 'success');
    setActiveOnboardingStep(null);
  };

  const handleSavePaymentNumbers = (e: React.FormEvent) => {
    e.preventDefault();
    if (validatePakPhone(easypaisaNum) || validatePakPhone(jazzcashNum)) {
      showToast('Both Easypaisa and JazzCash numbers must be valid 03xx-xxxxxxx numbers.', 'error');
      return;
    }
    if (!accountTitle.trim()) {
      showToast('Please enter the Account Title.', 'error');
      return;
    }
    saveRestaurantProfile(currentUser.id, {
      name: restName || existingRest?.name || 'My Restaurant',
      address: restAddress || existingRest?.address || '',
      city: restCity,
      cuisine: restCuisines,
      openingHours: `${openTime} - ${closeTime}`,
      openTime,
      closeTime,
      phone: restPhone || currentUser.phone,
      easypaisaNumber: easypaisaNum.trim(),
      jazzcashNumber: jazzcashNum.trim(),
      accountTitle: accountTitle.trim(),
    });
    showToast('Payment numbers saved!', 'success');
    setActiveOnboardingStep(null);
  };

  const handleAddOrUpdateDish = (e: React.FormEvent) => {
    e.preventDefault();
    const rest =
      existingRest ||
      saveRestaurantProfile(currentUser.id, {
        name: restName || 'My Restaurant',
        city: restCity,
        phone: currentUser.phone,
      });
    const priceNum = Number(dishPrice);
    if (!dishName.trim() || Number.isNaN(priceNum) || priceNum < 50) {
      showToast('Enter dish name and valid price (minimum Rs. 50).', 'error');
      return;
    }
    upsertMenuItem(rest.id, {
      id: editingDishId || undefined,
      name: dishName.trim(),
      pricePKR: priceNum,
      category: dishCat,
      isVeg: dishVeg,
      isAvailable: dishAvail,
      description: dishDesc.trim() || 'Freshly prepared to order.',
    });
    setEditingDishId(null);
    setDishName('');
    setDishPrice('850');
    setDishDesc('');
    showToast(editingDishId ? 'Dish updated!' : 'Dish added to menu!', 'success');
  };

  const handleAddTable = (e: React.FormEvent) => {
    e.preventDefault();
    const rest =
      existingRest ||
      saveRestaurantProfile(currentUser.id, {
        name: restName || 'My Restaurant',
        city: restCity,
        phone: currentUser.phone,
      });
    if (!tableNum.trim()) {
      showToast('Enter a table number (e.g. T-10).', 'error');
      return;
    }
    upsertTable(rest.id, {
      tableNumber: tableNum.trim(),
      seats: tableSeats,
      location: tableLoc,
      status: 'Free',
    });
    const nextNum = myTables.length + 11;
    setTableNum(`T-${nextNum}`);
    showToast('Table added!', 'success');
  };

  const handleGoLive = () => {
    if (!existingRest || !canGoLive) {
      showToast('Complete steps 1 to 4 before going live.', 'error');
      return;
    }
    submitRestaurantGoLive(existingRest.id);
    showToast('Submitted for admin approval', 'success');
  };

  const handleRejectBooking = async (b: Booking) => {
    const res = await confirm({
      title: `Reject Payment for ${b.id}?`,
      message: 'Enter a clear reason so the customer knows why and can re-upload a better screenshot.',
      confirmLabel: 'Reject & Notify Customer',
      variant: 'danger',
      inputLabel: 'Rejection Reason',
      inputPlaceholder: 'e.g. Screenshot unclear or Amount incorrect',
      inputRequired: true,
    });
    if (!res.confirmed || !res.inputValue) return;
    rejectBookingPayment(b.id, res.inputValue);
    showToast('Payment rejected and customer notified via WhatsApp.', 'info');
  };

  const handleDownloadPaymentsCSV = () => {
    const headers = ['Date', 'Booking ID', 'Customer', 'Amount', 'Method', 'Transaction ID'];
    const rows = myBookings.map((b) => {
      const cust = db.users.find((u) => u.id === b.customerId);
      const custName = cust?.name || b.customerName || 'Customer';
      return [
        b.date,
        b.id,
        `"${custName}"`,
        String(b.advancePaid),
        b.paymentMethod,
        b.transactionId,
      ].join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `WaitZero-Payments-${existingRest?.name || 'Restaurant'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Payments CSV downloaded!', 'success');
  };

  const handleQuickConnectWhatsApp = () => {
    if (!existingRest) {
      showToast('Save your restaurant profile first (Step 1).', 'error');
      return;
    }
    const phoneErr = validatePakPhone(waBusinessPhone);
    if (phoneErr) {
      showToast(phoneErr, 'error');
      return;
    }
    const formattedPhone = formatPakPhone(waBusinessPhone);
    setWaBusinessPhone(formattedPhone);
    saveWhatsAppSettings(existingRest.id, {
      provider: 'WhatsApp Direct',
      phoneNumberId: '',
      wabaId: '',
      accessToken: '',
      businessPhone: formattedPhone,
      templates: waTemplates,
      isConnected: true,
      connectionError: undefined,
      lastTestedAt: new Date().toISOString(),
    });
    showToast(`WhatsApp connected (${formattedPhone})!`, 'success');
  };

  const handleDisconnectWhatsApp = () => {
    if (!existingRest || !existingWa) return;
    saveWhatsAppSettings(existingRest.id, {
      provider: existingWa.provider,
      phoneNumberId: existingWa.phoneNumberId,
      wabaId: existingWa.wabaId,
      accessToken: existingWa.accessToken,
      businessPhone: existingWa.businessPhone,
      templates: waTemplates,
      isConnected: false,
      connectionError: undefined,
      lastTestedAt: existingWa.lastTestedAt,
    });
    showToast('WhatsApp disconnected.', 'info');
  };

  const handleSaveWhatsAppApi = async (testConnection = false) => {
    if (!existingRest) {
      showToast('Save your restaurant profile first.', 'error');
      return;
    }
    if (!waPhoneId.trim() || !waWabaId.trim() || !waToken.trim() || validatePakPhone(waBusinessPhone)) {
      showToast(
        'Please enter Phone Number ID, WABA ID, Access Token, and valid Business Phone (03xx-xxxxxxx).',
        'error'
      );
      if (testConnection) {
        saveWhatsAppSettings(existingRest.id, {
          provider: waProvider,
          phoneNumberId: waPhoneId.trim(),
          wabaId: waWabaId.trim(),
          accessToken: waToken.trim(),
          businessPhone: formatPakPhone(waBusinessPhone.trim()),
          templates: waTemplates,
          isConnected: false,
          connectionError: 'Connection failed - Check Phone Number ID, WABA ID, and Token',
          lastTestedAt: new Date().toISOString(),
        });
      }
      return;
    }

    const formattedPhone = formatPakPhone(waBusinessPhone.trim());
    if (!testConnection) {
      saveWhatsAppSettings(existingRest.id, {
        provider: waProvider,
        phoneNumberId: waPhoneId.trim(),
        wabaId: waWabaId.trim(),
        accessToken: waToken.trim(),
        businessPhone: formattedPhone,
        templates: waTemplates,
        isConnected: Boolean(existingWa?.isConnected),
        connectionError: undefined,
        lastTestedAt: existingWa?.lastTestedAt,
      });
      showToast('WhatsApp API settings saved!', 'success');
      return;
    }

    setTestingWa(true);
    try {
      const resp = await fetch('/api/whatsapp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'verify',
          provider: waProvider,
          phoneNumberId: waPhoneId.trim(),
          wabaId: waWabaId.trim(),
          accessToken: waToken.trim(),
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        verifiedName?: string;
        displayPhoneNumber?: string;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        const errMsg = data.error || 'Connection failed - Check Phone Number ID and Token';
        saveWhatsAppSettings(existingRest.id, {
          provider: waProvider,
          phoneNumberId: waPhoneId.trim(),
          wabaId: waWabaId.trim(),
          accessToken: waToken.trim(),
          businessPhone: formattedPhone,
          templates: waTemplates,
          isConnected: false,
          connectionError: errMsg,
          lastTestedAt: new Date().toISOString(),
        });
        showToast(errMsg, 'error');
        return;
      }

      saveWhatsAppSettings(existingRest.id, {
        provider: waProvider,
        phoneNumberId: waPhoneId.trim(),
        wabaId: waWabaId.trim(),
        accessToken: waToken.trim(),
        businessPhone: formattedPhone,
        templates: waTemplates,
        isConnected: true,
        connectionError: undefined,
        lastTestedAt: new Date().toISOString(),
      });
      showToast(
        `WhatsApp API connected! Verified: ${data.verifiedName || existingRest.name}`,
        'success'
      );
    } catch {
      showToast('Could not reach WhatsApp verification service.', 'error');
    } finally {
      setTestingWa(false);
    }
  };

  const handleFetchAiInsights = async () => {
    if (!existingRest) return;
    setLoadingInsights(true);
    try {
      const topMap: Record<string, number> = {};
      myBookings.forEach((b) =>
        b.items.forEach((i) => {
          topMap[i.name] = (topMap[i.name] || 0) + i.qty;
        })
      );
      const topItems = Object.entries(topMap)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([name, count]) => ({ name, count }));

      const totalRev = myBookings
        .filter((b) => b.status !== 'Cancelled')
        .reduce((s, b) => s + (b.status === 'Completed' ? b.total : b.advancePaid), 0);

      const resp = await fetch('/api/gemini/analytics-insight', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantName: existingRest.name,
          city: existingRest.city,
          totalBookings: myBookings.length,
          totalRevenue: totalRev,
          noShowRate: noShowRisk,
          topItems,
          peakHour: '7:00 PM - 8:00 PM',
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Unable to generate insights');
      setAiInsights(data.insights || []);
      showToast('Gemini AI insights updated!', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Insight error', 'error');
    } finally {
      setLoadingInsights(false);
    }
  };

  const handleGeminiPrepEstimate = async (b: Booking) => {
    setLoadingPrepId(b.id);
    try {
      const resp = await fetch('/api/gemini/prep-estimate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: b.items }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Failed to estimate prep time');
      if (typeof data.totalMinutes === 'number') {
        setPrepOverrides((prev) => ({ ...prev, [b.id]: data.totalMinutes }));
        showToast(`Gemini estimated ${data.totalMinutes} mins total kitchen prep.`, 'success');
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Prep estimate error', 'error');
    } finally {
      setLoadingPrepId(null);
    }
  };

  const navItems: Array<{ id: RestTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'orders', label: 'Live Orders', icon: <ListOrdered className="w-4 h-4" /> },
    {
      id: 'verification',
      label: 'Verification Queue',
      icon: <ShieldCheck className="w-4 h-4" />,
      badge: pendingVerifications.length,
    },
    { id: 'tables', label: 'Tables', icon: <Store className="w-4 h-4" /> },
    { id: 'menu', label: 'Menu Manager', icon: <UtensilsCrossed className="w-4 h-4" /> },
    {
      id: 'kitchen',
      label: 'Kitchen Queue',
      icon: <ChefHat className="w-4 h-4" />,
      badge: kitchenQueue.length,
    },
    { id: 'payments', label: 'Payments', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'customers', label: 'Customers', icon: <Users className="w-4 h-4" /> },
    { id: 'analytics', label: 'Analytics', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'reviews', label: 'Reviews', icon: <Star className="w-4 h-4" /> },
    { id: 'whatsapp', label: 'WhatsApp Settings', icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'profile', label: 'Profile & Plan', icon: <Store className="w-4 h-4" /> },
  ];

  // Hourly bookings bar chart data
  const hourCounts = TIME_SLOTS.map((slot) => ({
    slot,
    count: myBookings.filter((b) => b.time === slot).length,
  }));
  const maxHourCount = Math.max(1, ...hourCounts.map((h) => h.count));

  // Customer directory aggregation
  const customerDirectory = useMemo(() => {
    const map: Record<
      string,
      {
        userId: string;
        name: string;
        phone: string;
        visits: number;
        spent: number;
        lastVisit: string;
        points: number;
        avgRating: string;
      }
    > = {};
    for (const b of myBookings) {
      const u = db.users.find((x) => x.id === b.customerId);
      const custName = u?.name || b.customerName || 'Customer';
      const custPhone = u?.phone || b.customerPhone || '—';
      if (!map[b.customerId]) {
        const custRevs = myReviews.filter((r) => r.customerId === b.customerId);
        const avgR = custRevs.length
          ? (custRevs.reduce((s, r) => s + r.rating, 0) / custRevs.length).toFixed(1)
          : '-';
        map[b.customerId] = {
          userId: b.customerId,
          name: custName,
          phone: custPhone,
          visits: 0,
          spent: 0,
          lastVisit: b.date,
          points: u?.loyaltyPoints ?? 0,
          avgRating: avgR,
        };
      }
      map[b.customerId].visits += 1;
      map[b.customerId].spent += b.status === 'Completed' ? b.total : b.advancePaid;
      if (b.date > map[b.customerId].lastVisit) map[b.customerId].lastVisit = b.date;
    }
    return Object.values(map).filter((c) =>
      !custSearch.trim() ? true : c.name.toLowerCase().includes(custSearch.toLowerCase())
    );
  }, [myBookings, db.users, myReviews, custSearch]);

  return (
    <div className="bg-[#F9FAFB] min-h-[calc(100vh-140px)] pb-20 md:pb-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Desktop Sidebar */}
        <aside className="hidden md:block md:col-span-3">
          <div className="bg-white rounded-2xl border border-[#E5E7EB] p-3 space-y-1 sticky top-20">
            <div className="px-3 py-2 border-b border-[#E5E7EB] mb-2">
              <div className="font-display font-bold text-sm text-[#1A1A1A] truncate">
                {existingRest?.name || 'New Restaurant Setup'}
              </div>
              <div className="mt-1">
                <StatusBadge label={existingRest?.status || 'Draft'} />
              </div>
            </div>
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                  tab === item.id
                    ? 'bg-[#0B7A45] text-white'
                    : 'text-[#1A1A1A] hover:bg-[#E8F5EE]'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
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

        {/* Main Viewport */}
        <main className="md:col-span-9 space-y-6">
          {/* FLASHING ARRIVAL ALERT BANNER */}
          {activeArrivalAlerts.map((ab) => {
            const cust = db.users.find((u) => u.id === ab.customerId);
            const tbl = db.tables.find((t) => t.id === ab.tableId);
            return (
              <div
                key={ab.id}
                className="animate-arrival-alert rounded-2xl bg-[#DC2626] text-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <Bell className="w-6 h-6 shrink-0" />
                  <div>
                    <div className="font-display font-bold text-base">
                      {cust?.name || ab.customerName || 'Customer'} has arrived at Table {tbl?.tableNumber || ab.tableId} &mdash; Serve Food Now
                    </div>
                    <div className="text-xs text-red-100">
                      Booking {ab.id} &middot; {ab.items.map((i) => `${i.qty}x ${i.name}`).join(', ')}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDismissedArrivals((prev) => [...prev, ab.id]);
                    showToast(`Serve Food confirmed for Table ${tbl?.tableNumber}!`, 'success');
                  }}
                  className="min-h-[44px] px-5 rounded-xl bg-white text-[#DC2626] font-bold text-sm shrink-0"
                >
                  Serve Food
                </button>
              </div>
            );
          })}

          {/* STATUS BANNERS */}
          {existingRest?.status === 'Pending' && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900 font-medium">
              Waiting for admin approval &mdash; Your restaurant profile has been submitted and is pending Super Admin review.
            </div>
          )}
          {existingRest?.status === 'Suspended' && (
            <div className="rounded-2xl bg-red-50 border border-red-200 p-4 text-sm text-[#DC2626] font-medium">
              Your restaurant is currently Suspended. Reason: {existingRest.suspendReason || 'Contact Admin Support'}
            </div>
          )}

          {/* OVERVIEW TAB */}
          {tab === 'overview' && (
            <div className="space-y-6">
              {/* Onboarding Checklist if not Approved yet */}
              {(!existingRest || !existingRest.isLive) && (
                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display font-bold text-xl text-[#1A1A1A]">
                        Restaurant Onboarding Checklist
                      </h2>
                      <p className="text-sm text-[#6B7280]">
                        Complete steps 1&ndash;4 to submit your restaurant for Admin approval and go live.
                      </p>
                    </div>
                    <span className="font-mono-num font-bold text-lg text-[#0B7A45]">
                      {progressPercent}%
                    </span>
                  </div>

                  <div className="w-full h-2.5 rounded-full bg-gray-100 overflow-hidden">
                    <div
                      className="h-full bg-[#0B7A45] transition-all duration-300"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[
                      {
                        num: 1,
                        title: '1. Complete Restaurant Profile',
                        sub: step1Done ? `${existingRest?.name} (${existingRest?.city})` : 'Name, address, cuisine, hours, map link',
                        done: step1Done,
                        action: () => setActiveOnboardingStep(activeOnboardingStep === 1 ? null : 1),
                      },
                      {
                        num: 2,
                        title: `2. Add Menu (${myMenu.length}/5 dishes added)`,
                        sub: 'Minimum 5 dishes required to go live',
                        done: step2Done,
                        action: () => setActiveOnboardingStep(activeOnboardingStep === 2 ? null : 2),
                      },
                      {
                        num: 3,
                        title: `3. Add Tables (${myTables.length}/3 tables added)`,
                        sub: 'Minimum 3 tables required',
                        done: step3Done,
                        action: () => setActiveOnboardingStep(activeOnboardingStep === 3 ? null : 3),
                      },
                      {
                        num: 4,
                        title: '4. Add Payment Numbers',
                        sub: step4Done ? 'Easypaisa & JazzCash ready' : 'Easypaisa, JazzCash & Account Title',
                        done: step4Done,
                        action: () => setActiveOnboardingStep(activeOnboardingStep === 4 ? null : 4),
                      },
                      {
                        num: 5,
                        title: '5. Connect WhatsApp (Optional)',
                        sub: step5Done
                          ? `Connected (${existingWa?.businessPhone || existingWa?.provider})`
                          : '1-click WhatsApp number or Meta API connect',
                        done: step5Done,
                        action: () => setTab('whatsapp'),
                      },
                      {
                        num: 6,
                        title: '6. Go Live',
                        sub: existingRest?.status === 'Pending' ? 'Pending Admin Approval' : 'Submit to Admin for approval',
                        done: step6Done,
                        action: handleGoLive,
                        isGoLive: true,
                      },
                    ].map((s) => (
                      <div
                        key={s.num}
                        className={`rounded-xl border p-4 flex items-center justify-between gap-3 ${
                          s.done ? 'border-[#0B7A45]/30 bg-[#E8F5EE]/40' : 'border-[#E5E7EB] bg-white'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 font-semibold text-sm text-[#1A1A1A]">
                            {s.done && <CheckCircle2 className="w-4 h-4 text-[#0B7A45] shrink-0" />}
                            <span className="truncate">{s.title}</span>
                          </div>
                          <p className="text-xs text-[#6B7280] mt-0.5 truncate">{s.sub}</p>
                        </div>
                        {s.isGoLive ? (
                          <button
                            type="button"
                            disabled={!canGoLive || existingRest?.status === 'Pending'}
                            onClick={s.action}
                            className="min-h-[40px] px-4 rounded-xl bg-[#0B7A45] disabled:bg-gray-300 text-white text-xs font-semibold shrink-0"
                          >
                            {existingRest?.status === 'Pending' ? 'Pending' : 'Go Live'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={s.action}
                            className="min-h-[40px] px-3.5 rounded-xl border border-[#0B7A45] text-[#0B7A45] text-xs font-semibold shrink-0"
                          >
                            {s.done ? 'Edit' : 'Open'}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Inline Onboarding Step Forms */}
                  {activeOnboardingStep === 1 && (
                    <form onSubmit={handleSaveProfile} className="border-t border-[#E5E7EB] pt-5 space-y-4">
                      <h3 className="font-display font-bold text-base text-[#1A1A1A]">
                        Step 1 &mdash; Restaurant Profile
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <input
                          type="text"
                          value={restName}
                          onChange={(e) => setRestName(e.target.value)}
                          placeholder="Restaurant Name *"
                          required
                          className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                        />
                        <input
                          type="text"
                          value={restAddress}
                          onChange={(e) => setRestAddress(e.target.value)}
                          placeholder="Full Street Address *"
                          required
                          className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                        />
                        <select
                          value={restCity}
                          onChange={(e) => setRestCity(e.target.value)}
                          className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm bg-white"
                        >
                          {PAKISTAN_CITIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <input
                          type="tel"
                          value={restPhone}
                          onChange={(e) => setRestPhone(e.target.value)}
                          placeholder="Phone (03xx-xxxxxxx) *"
                          required
                          className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                        />
                        <div className="flex items-center gap-2">
                          <input
                            type="time"
                            value={openTime}
                            onChange={(e) => setOpenTime(e.target.value)}
                            className="flex-1 h-12 px-3 rounded-xl border border-[#E5E7EB] text-sm"
                          />
                          <span className="text-xs text-[#6B7280]">to</span>
                          <input
                            type="time"
                            value={closeTime}
                            onChange={(e) => setCloseTime(e.target.value)}
                            className="flex-1 h-12 px-3 rounded-xl border border-[#E5E7EB] text-sm"
                          />
                        </div>
                        <input
                          type="url"
                          value={mapsLink}
                          onChange={(e) => setMapsLink(e.target.value)}
                          placeholder="Google Maps Link (https://maps.google.com/...)"
                          className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                        />
                      </div>
                      <RestaurantLocationPicker
                        city={restCity}
                        lat={restLat}
                        lng={restLng}
                        mapsLink={mapsLink}
                        onLocationPicked={(loc) => {
                          if (loc.address !== undefined) setRestAddress(loc.address);
                          if (loc.city !== undefined) setRestCity(loc.city);
                          if (loc.mapsLink !== undefined) setMapsLink(loc.mapsLink);
                          setRestLat(loc.lat);
                          setRestLng(loc.lng);
                          if ('placeId' in loc) setRestPlaceId(loc.placeId || '');
                        }}
                      />
                      <div>
                        <div className="text-xs font-semibold text-[#1A1A1A] mb-2">
                          Cuisines (Select one or more)
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {CUISINE_OPTIONS.map((c) => {
                            const active = restCuisines.includes(c);
                            return (
                              <button
                                key={c}
                                type="button"
                                onClick={() =>
                                  setRestCuisines((prev) =>
                                    active ? prev.filter((x) => x !== c) : [...prev, c]
                                  )
                                }
                                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                                  active
                                    ? 'bg-[#0B7A45] text-white border-[#0B7A45]'
                                    : 'bg-white text-[#1A1A1A] border-[#E5E7EB]'
                                }`}
                              >
                                {c}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <textarea
                        rows={2}
                        value={restDesc}
                        onChange={(e) => setRestDesc(e.target.value)}
                        placeholder="Short description of your restaurant (approx 100 chars)..."
                        className="w-full p-3.5 rounded-xl border border-[#E5E7EB] text-sm"
                      />
                      <button
                        type="submit"
                        className="min-h-[48px] px-6 rounded-xl bg-[#0B7A45] text-white text-sm font-semibold"
                      >
                        Save Restaurant Profile
                      </button>
                    </form>
                  )}

                  {activeOnboardingStep === 2 && (
                    <div className="border-t border-[#E5E7EB] pt-5 space-y-4">
                      <h3 className="font-display font-bold text-base text-[#1A1A1A]">
                        Step 2 &mdash; Add Dishes ({myMenu.length}/5 dishes added)
                      </h3>
                      <form onSubmit={handleAddOrUpdateDish} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input
                          type="text"
                          value={dishName}
                          onChange={(e) => setDishName(e.target.value)}
                          placeholder="Dish Name *"
                          className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                        />
                        <input
                          type="number"
                          min={50}
                          value={dishPrice}
                          onChange={(e) => setDishPrice(e.target.value)}
                          placeholder="Price PKR (min 50)"
                          className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                        />
                        <select
                          value={dishCat}
                          onChange={(e) => setDishCat(e.target.value as MenuCategory)}
                          className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm bg-white"
                        >
                          {MENU_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={dishDesc}
                          onChange={(e) => setDishDesc(e.target.value)}
                          placeholder="Short dish description"
                          className="sm:col-span-2 h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                        />
                        <button
                          type="submit"
                          className="min-h-[48px] rounded-xl bg-[#0B7A45] text-white text-sm font-semibold"
                        >
                          + Add Dish
                        </button>
                      </form>
                      {myMenu.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {myMenu.map((m) => (
                            <span
                              key={m.id}
                              className="px-3 py-1.5 rounded-xl bg-[#E8F5EE] text-xs font-semibold text-[#065F36]"
                            >
                              {m.name} ({formatPKR(m.pricePKR)})
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {activeOnboardingStep === 3 && (
                    <div className="border-t border-[#E5E7EB] pt-5 space-y-4">
                      <h3 className="font-display font-bold text-base text-[#1A1A1A]">
                        Step 3 &mdash; Add Tables ({myTables.length}/3 minimum)
                      </h3>
                      <form onSubmit={handleAddTable} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <input
                          type="text"
                          value={tableNum}
                          onChange={(e) => setTableNum(e.target.value)}
                          placeholder="Table Number (e.g. T-10)"
                          className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                        />
                        <select
                          value={tableSeats}
                          onChange={(e) => setTableSeats(Number(e.target.value) as 2 | 4 | 6 | 8)}
                          className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm bg-white"
                        >
                          {[2, 4, 6, 8].map((s) => (
                            <option key={s} value={s}>
                              {s} Seats
                            </option>
                          ))}
                        </select>
                        <select
                          value={tableLoc}
                          onChange={(e) => setTableLoc(e.target.value as TableLocation)}
                          className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm bg-white"
                        >
                          {(['Indoor', 'Outdoor', 'Rooftop'] as TableLocation[]).map((l) => (
                            <option key={l} value={l}>
                              {l}
                            </option>
                          ))}
                        </select>
                        <button
                          type="submit"
                          className="min-h-[48px] rounded-xl bg-[#0B7A45] text-white text-sm font-semibold"
                        >
                          + Add Table
                        </button>
                      </form>
                      {myTables.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {myTables.map((t) => (
                            <span
                              key={t.id}
                              className="px-3 py-1.5 rounded-xl bg-[#E8F5EE] text-xs font-semibold text-[#065F36]"
                            >
                              {t.tableNumber} &middot; {t.seats} Seats ({t.location})
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {activeOnboardingStep === 4 && (
                    <form onSubmit={handleSavePaymentNumbers} className="border-t border-[#E5E7EB] pt-5 space-y-4">
                      <h3 className="font-display font-bold text-base text-[#1A1A1A]">
                        Step 4 &mdash; Add Payment Numbers (50% Advance Collection)
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input
                          type="tel"
                          value={easypaisaNum}
                          onChange={(e) => setEasypaisaNum(e.target.value)}
                          placeholder="Easypaisa (03xx-xxxxxxx) *"
                          required
                          className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                        />
                        <input
                          type="tel"
                          value={jazzcashNum}
                          onChange={(e) => setJazzcashNum(e.target.value)}
                          placeholder="JazzCash (03xx-xxxxxxx) *"
                          required
                          className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                        />
                        <input
                          type="text"
                          value={accountTitle}
                          onChange={(e) => setAccountTitle(e.target.value)}
                          placeholder="Account Title *"
                          required
                          className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                        />
                      </div>
                      {(easypaisaNum || jazzcashNum) && (
                        <div className="rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] p-4 text-xs space-y-1">
                          <div className="font-semibold text-[#1A1A1A]">Customer Checkout Preview:</div>
                          <div>Account Title: {accountTitle || '—'}</div>
                          <div>Easypaisa: {easypaisaNum || '—'} &middot; JazzCash: {jazzcashNum || '—'}</div>
                        </div>
                      )}
                      <button
                        type="submit"
                        className="min-h-[48px] px-6 rounded-xl bg-[#0B7A45] text-white text-sm font-semibold"
                      >
                        Save Payment Numbers
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* Stat Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
                  <div className="text-xs text-[#6B7280]">Today&apos;s Bookings</div>
                  <div className="font-display font-extrabold text-2xl text-[#1A1A1A] mt-1 tabular-nums">
                    {todaysBookings.length}
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
                  <div className="text-xs text-[#6B7280]">Pending Verifications</div>
                  <div className="font-display font-extrabold text-2xl text-[#DC2626] mt-1 tabular-nums">
                    {pendingVerifications.length}
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
                  <div className="text-xs text-[#6B7280]">Tables Occupied</div>
                  <div className="font-display font-extrabold text-2xl text-[#1A1A1A] mt-1 tabular-nums">
                    {occupiedCount}/{myTables.length}
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
                  <div className="text-xs text-[#6B7280]">Today&apos;s Revenue</div>
                  <div className="font-display font-extrabold text-xl text-[#0B7A45] mt-1 tabular-nums">
                    {formatPKR(todaysRevenue)}
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
                  <div className="text-xs text-[#6B7280]">No-Show Risk %</div>
                  <div className="font-display font-extrabold text-2xl text-[#1A1A1A] mt-1 tabular-nums">
                    {noShowRisk}%
                  </div>
                </div>
              </div>

              {/* Bookings by Hour Bar Chart */}
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-4">
                <h3 className="font-display font-bold text-lg text-[#1A1A1A]">
                  Bookings by Hour (12 PM &ndash; 10 PM)
                </h3>
                <div className="grid grid-cols-9 gap-2 items-end h-36 pt-4">
                  {hourCounts.map((h) => {
                    const pct = Math.max(8, Math.round((h.count / maxHourCount) * 100));
                    return (
                      <div key={h.slot} className="flex flex-col items-center gap-1 h-full justify-end">
                        <span className="text-[10px] font-mono-num font-semibold text-[#1A1A1A]">
                          {h.count}
                        </span>
                        <div
                          className="w-full rounded-t-lg bg-[#0B7A45] transition-all"
                          style={{ height: `${h.count === 0 ? 6 : pct}%`, opacity: h.count === 0 ? 0.2 : 1 }}
                        />
                        <span className="text-[10px] text-[#6B7280] text-center leading-tight">
                          {h.slot.replace(':00 ', '')}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* VERIFICATION QUEUE */}
          {tab === 'verification' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5">
                <h2 className="font-display font-bold text-xl text-[#1A1A1A]">
                  Payment Verification Queue ({pendingVerifications.length})
                </h2>
                <p className="text-sm text-[#6B7280]">
                  Review Gemini AI screenshot checks and approve bookings to send WhatsApp confirmation.
                </p>
              </div>

              {pendingVerifications.length === 0 ? (
                <EmptyState
                  icon={<ShieldCheck className="w-6 h-6" />}
                  title="Verification queue is clear"
                  description="New customer pre-orders with 50% advance payment screenshots will appear here."
                />
              ) : (
                pendingVerifications.map((b) => {
                  const cust = db.users.find((u) => u.id === b.customerId);
                  const tbl = db.tables.find((t) => t.id === b.tableId);
                  return (
                    <div
                      key={b.id}
                      className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono-num font-bold text-sm text-[#0B7A45]">
                              {b.id}
                            </span>
                            <span className="font-display font-bold text-lg text-[#1A1A1A]">
                              {cust?.name || b.customerName || 'Customer'}
                            </span>
                            {(cust?.phone || b.customerPhone) && (
                              <span className="text-xs text-[#6B7280] tabular-nums">
                                ({cust?.phone || b.customerPhone})
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[#6B7280] mt-0.5 tabular-nums">
                            {b.date} at {b.time} &middot; Table {tbl?.tableNumber || b.tableId} &middot;{' '}
                            {b.guests} guests
                          </div>
                        </div>
                        <StatusBadge
                          label={`Gemini: ${b.geminiStatus} (${b.geminiConfidence}%)`}
                        />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                        <div className="md:col-span-4 space-y-2">
                          <div className="text-xs font-semibold text-[#6B7280]">
                            Payment Screenshot (Click to enlarge)
                          </div>
                          {b.screenshotUrl ? (
                            <img
                              src={b.screenshotUrl}
                              alt="Advance payment screenshot"
                              onClick={() => setEnlargedScreenshot(b.screenshotUrl)}
                              className="w-full h-48 object-contain rounded-xl border border-[#E5E7EB] cursor-pointer bg-[#F9FAFB]"
                            />
                          ) : (
                            <div className="h-48 rounded-xl border border-[#E5E7EB] flex items-center justify-center text-xs text-[#6B7280]">
                              No screenshot attached
                            </div>
                          )}
                          <div className="text-xs space-y-1 pt-1 tabular-nums">
                            <div>
                              Method: <strong>{b.paymentMethod}</strong>
                            </div>
                            <div>
                              TID: <strong className="font-mono-num">{b.transactionId}</strong>
                            </div>
                            <div>
                              Advance: <strong className="text-[#0B7A45]">{formatPKR(b.advancePaid)}</strong>{' '}
                              / Total {formatPKR(b.total)}
                            </div>
                          </div>
                        </div>

                        <div className="md:col-span-8 space-y-3">
                          <div className="text-xs font-semibold text-[#6B7280]">
                            Gemini 5-Point Verification Checks
                          </div>
                          {b.geminiChecks ? (
                            <div className="space-y-2 text-xs">
                              {[
                                { label: 'Amount Matches', chk: b.geminiChecks.amountMatches },
                                { label: 'Transaction ID Found', chk: b.geminiChecks.transactionIdFound },
                                { label: 'Date Check', chk: b.geminiChecks.dateCheck },
                                { label: 'Receiver Check', chk: b.geminiChecks.receiverCheck },
                                { label: 'Authenticity Check', chk: b.geminiChecks.authenticityCheck },
                              ].map((row) => (
                                <div
                                  key={row.label}
                                  className="flex items-start justify-between gap-3 rounded-xl border border-[#E5E7EB] p-2.5"
                                >
                                  <div>
                                    <span className="font-semibold text-[#1A1A1A]">{row.label}:</span>{' '}
                                    <span className="text-[#6B7280]">{row.chk.detail}</span>
                                  </div>
                                  <span
                                    className={`font-bold shrink-0 ${
                                      row.chk.passed ? 'text-[#0B7A45]' : 'text-[#DC2626]'
                                    }`}
                                  >
                                    {row.chk.passed ? 'PASS' : 'FAIL'}
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="rounded-xl border border-[#E5E7EB] p-3 text-xs text-[#6B7280]">
                              Submitted for manual review ({b.geminiStatus}). Verify screenshot matches {b.paymentMethod} TID {b.transactionId} for {formatPKR(b.advancePaid)}.
                            </div>
                          )}

                          <div className="flex flex-col sm:flex-row gap-3 pt-2">
                            <button
                              type="button"
                              onClick={() => {
                                approveBookingPayment(b.id);
                                showToast('Approved and WhatsApp sent', 'success');
                              }}
                              className="min-h-[48px] flex-1 rounded-xl bg-[#0B7A45] hover:bg-[#065F36] text-white text-sm font-semibold"
                            >
                              Approve &amp; Send WhatsApp Confirmation
                            </button>
                            {(() => {
                              const custPhone = cust?.phone || b.customerPhone;
                              const waChatUrl = buildWhatsAppChatUrl(
                                custPhone,
                                `Assalam-o-Alaikum ${cust?.name || b.customerName || 'Customer'}, regarding your WaitZero booking ${b.id} at ${existingRest?.name || 'our restaurant'} (${b.date} at ${b.time}).`
                              );
                              return waChatUrl ? (
                                <a
                                  href={waChatUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="min-h-[48px] px-4 rounded-xl bg-[#25D366] hover:bg-[#1FB858] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5"
                                >
                                  <MessageSquare className="w-4 h-4" />
                                  WhatsApp
                                </a>
                              ) : null;
                            })()}
                            <button
                              type="button"
                              onClick={() => handleRejectBooking(b)}
                              className="min-h-[48px] px-5 rounded-xl bg-[#DC2626] hover:bg-red-700 text-white text-sm font-semibold"
                            >
                              Reject with Reason
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* LIVE ORDERS */}
          {tab === 'orders' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h2 className="font-display font-bold text-xl text-[#1A1A1A]">
                    Live Orders ({myBookings.length})
                  </h2>
                  <div className="flex flex-wrap gap-1.5">
                    {(['All', 'PaymentVerified', 'Confirmed', 'Preparing', 'Served', 'Completed', 'Cancelled'] as const).map(
                      (st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setOrderFilter(st)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                            orderFilter === st
                              ? 'bg-[#0B7A45] text-white'
                              : 'bg-gray-100 text-[#6B7280]'
                          }`}
                        >
                          {st}
                        </button>
                      )
                    )}
                  </div>
                </div>
                <input
                  type="text"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Search by customer name or booking ID..."
                  className="w-full h-11 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                />
              </div>

              {myBookings.length === 0 ? (
                <EmptyState
                  icon={<ListOrdered className="w-6 h-6" />}
                  title="No orders yet"
                  description="Customer pre-orders will appear here once your restaurant is live and receives bookings."
                />
              ) : (
                <div className="space-y-3">
                  {myBookings
                    .filter((b) => (orderFilter === 'All' ? true : b.status === orderFilter))
                    .filter((b) => {
                      if (!orderSearch.trim()) return true;
                      const q = orderSearch.toLowerCase();
                      const cname = (
                        db.users.find((u) => u.id === b.customerId)?.name ||
                        b.customerName ||
                        ''
                      ).toLowerCase();
                      return b.id.toLowerCase().includes(q) || cname.includes(q);
                    })
                    .sort((a, b) => a.time.localeCompare(b.time))
                    .map((b) => {
                      const cust = db.users.find((u) => u.id === b.customerId);
                      const tbl = db.tables.find((t) => t.id === b.tableId);
                      return (
                        <div
                          key={b.id}
                          className="bg-white rounded-2xl border border-[#E5E7EB] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono-num font-bold text-sm text-[#0B7A45]">
                                {b.id}
                              </span>
                              <span className="font-bold text-sm text-[#1A1A1A]">
                                {cust?.name || b.customerName || 'Customer'}
                              </span>
                              <StatusBadge label={b.status} />
                            </div>
                            <div className="text-xs text-[#6B7280] tabular-nums">
                              {b.date} at {b.time} &middot; Table {tbl?.tableNumber || b.tableId} &middot;{' '}
                              {b.items.reduce((s, i) => s + i.qty, 0)} items &middot;{' '}
                              <strong>{formatPKR(b.total)}</strong>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setInspectBooking(b)}
                              className="min-h-[40px] px-3.5 rounded-xl border border-[#E5E7EB] text-xs font-semibold"
                            >
                              View Details
                            </button>
                            {(() => {
                              const custPhone = cust?.phone || b.customerPhone;
                              const waChatUrl = buildWhatsAppChatUrl(
                                custPhone,
                                `Assalam-o-Alaikum ${cust?.name || b.customerName || 'Customer'}, update for WaitZero booking ${b.id} (${b.status}) — Table ${tbl?.tableNumber || b.tableId}, ${b.date} at ${b.time}.`
                              );
                              return waChatUrl ? (
                                <a
                                  href={waChatUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="min-h-[40px] px-3 rounded-xl bg-[#25D366]/15 text-[#065F36] border border-[#25D366]/40 text-xs font-semibold inline-flex items-center gap-1"
                                >
                                  <MessageSquare className="w-3.5 h-3.5 text-[#128C7E]" />
                                  WhatsApp
                                </a>
                              ) : null;
                            })()}
                            <select
                              value={b.status}
                              onChange={(e) => {
                                updateBookingStatusByRestaurant(
                                  b.id,
                                  e.target.value as BookingStatus
                                );
                                showToast(`Order ${b.id} updated to ${e.target.value}.`, 'success');
                              }}
                              className="h-10 px-3 rounded-xl border border-[#E5E7EB] text-xs bg-white font-medium"
                            >
                              {(['Ordered', 'PaymentVerified', 'Confirmed', 'Preparing', 'Served', 'Completed', 'Cancelled', 'NoShow'] as BookingStatus[]).map(
                                (st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                )
                              )}
                            </select>
                            {['Confirmed', 'Preparing'].includes(b.status) && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await confirm({
                                    title: `Mark ${b.id} as No-Show?`,
                                    message: 'This releases the table back to Free.',
                                    confirmLabel: 'Mark No-Show',
                                    variant: 'danger',
                                  });
                                  if (!res.confirmed) return;
                                  updateBookingStatusByRestaurant(b.id, 'NoShow');
                                  showToast('Marked No-Show and table released.', 'info');
                                }}
                                className="min-h-[40px] px-3 rounded-xl border border-[#DC2626] text-[#DC2626] text-xs font-semibold"
                              >
                                Mark No-Show
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          )}

          {/* TABLES */}
          {tab === 'tables' && (
            <div className="space-y-5">
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-4">
                <h2 className="font-display font-bold text-xl text-[#1A1A1A]">
                  Tables Management ({myTables.length})
                </h2>
                <form onSubmit={handleAddTable} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <input
                    type="text"
                    value={tableNum}
                    onChange={(e) => setTableNum(e.target.value)}
                    placeholder="Table No (e.g. T-10)"
                    className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                  />
                  <select
                    value={tableSeats}
                    onChange={(e) => setTableSeats(Number(e.target.value) as 2 | 4 | 6 | 8)}
                    className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm bg-white"
                  >
                    {[2, 4, 6, 8].map((s) => (
                      <option key={s} value={s}>
                        {s} Seats
                      </option>
                    ))}
                  </select>
                  <select
                    value={tableLoc}
                    onChange={(e) => setTableLoc(e.target.value as TableLocation)}
                    className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm bg-white"
                  >
                    {(['Indoor', 'Outdoor', 'Rooftop'] as TableLocation[]).map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="min-h-[48px] rounded-xl bg-[#0B7A45] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    Add New Table
                  </button>
                </form>
              </div>

              {myTables.length === 0 ? (
                <EmptyState
                  icon={<Store className="w-6 h-6" />}
                  title="No tables yet"
                  description="Add at least 3 tables so customers can choose seats during booking."
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {myTables.map((t) => {
                    const activeForTable = myBookings.find(
                      (b) =>
                        b.tableId === t.id &&
                        ['Confirmed', 'Preparing', 'Served'].includes(b.status)
                    );
                    const cust = activeForTable
                      ? db.users.find((u) => u.id === activeForTable.customerId)
                      : undefined;
                    return (
                      <div
                        key={t.id}
                        className="bg-white rounded-2xl border border-[#E5E7EB] p-5 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-display font-bold text-lg text-[#1A1A1A]">
                            {t.tableNumber}
                          </span>
                          <StatusBadge label={t.status} />
                        </div>
                        <div className="text-xs text-[#6B7280]">
                          {t.seats} Seats &middot; {t.location}
                        </div>
                        {activeForTable && (
                          <div className="text-xs bg-[#F9FAFB] rounded-xl p-2.5 text-[#1A1A1A]">
                            Booked: <strong>{cust?.name || activeForTable.customerName || 'Customer'}</strong> ({activeForTable.time})
                          </div>
                        )}
                        <div className="flex flex-wrap gap-2 pt-1">
                          {activeForTable && (
                            <button
                              type="button"
                              onClick={() => setInspectBooking(activeForTable)}
                              className="px-3 py-1.5 rounded-lg border border-[#E5E7EB] text-xs font-semibold"
                            >
                              View Booking
                            </button>
                          )}
                          {t.status !== 'Free' && (
                            <button
                              type="button"
                              onClick={() => {
                                setTableStatus(t.id, 'Free');
                                showToast(`${t.tableNumber} marked Free.`, 'success');
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#E8F5EE] text-[#0B7A45] text-xs font-semibold"
                            >
                              Release Table
                            </button>
                          )}
                          {t.status !== 'Cleaning' && (
                            <button
                              type="button"
                              onClick={() => {
                                setTableStatus(t.id, 'Cleaning');
                                showToast(`${t.tableNumber} marked Cleaning.`, 'info');
                              }}
                              className="px-3 py-1.5 rounded-lg border border-[#E5E7EB] text-xs font-semibold"
                            >
                              Mark Cleaning
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await confirm({
                                title: `Delete ${t.tableNumber}?`,
                                message: 'Are you sure you want to remove this table?',
                                confirmLabel: 'Delete',
                                variant: 'danger',
                              });
                              if (!res.confirmed) return;
                              deleteTable(t.id);
                              showToast('Table deleted.', 'info');
                            }}
                            className="px-2.5 py-1.5 rounded-lg text-[#DC2626] text-xs font-semibold ml-auto"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* MENU MANAGER */}
          {tab === 'menu' && (
            <div className="space-y-5">
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-4">
                <h2 className="font-display font-bold text-xl text-[#1A1A1A]">
                  {editingDishId ? 'Edit Dish' : 'Add New Dish'} ({myMenu.length} total)
                </h2>
                <form onSubmit={handleAddOrUpdateDish} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      value={dishName}
                      onChange={(e) => setDishName(e.target.value)}
                      placeholder="Dish Name *"
                      className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                    />
                    <input
                      type="number"
                      min={50}
                      value={dishPrice}
                      onChange={(e) => setDishPrice(e.target.value)}
                      placeholder="Price PKR *"
                      className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                    />
                    <select
                      value={dishCat}
                      onChange={(e) => setDishCat(e.target.value as MenuCategory)}
                      className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm bg-white"
                    >
                      {MENU_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    type="text"
                    value={dishDesc}
                    onChange={(e) => setDishDesc(e.target.value)}
                    placeholder="Description"
                    className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                  />
                  <div className="flex flex-wrap items-center gap-6 text-sm">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={dishVeg}
                        onChange={(e) => setDishVeg(e.target.checked)}
                        className="w-4 h-4 accent-[#0B7A45]"
                      />
                      Vegetarian
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={dishAvail}
                        onChange={(e) => setDishAvail(e.target.checked)}
                        className="w-4 h-4 accent-[#0B7A45]"
                      />
                      Available (In Stock)
                    </label>
                    <div className="flex gap-2 ml-auto">
                      {editingDishId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingDishId(null);
                            setDishName('');
                            setDishDesc('');
                          }}
                          className="min-h-[44px] px-4 rounded-xl border border-[#E5E7EB] text-xs font-semibold"
                        >
                          Cancel Edit
                        </button>
                      )}
                      <button
                        type="submit"
                        className="min-h-[44px] px-6 rounded-xl bg-[#0B7A45] text-white text-sm font-semibold"
                      >
                        {editingDishId ? 'Update Dish' : '+ Add Dish'}
                      </button>
                    </div>
                  </div>
                </form>
              </div>

              {myMenu.length === 0 ? (
                <EmptyState
                  icon={<UtensilsCrossed className="w-6 h-6" />}
                  title="No menu items yet"
                  description="Add at least 5 dishes across your categories so customers can pre-order."
                />
              ) : (
                MENU_CATEGORIES.map((cat) => {
                  const items = myMenu.filter((m) => m.category === cat);
                  if (items.length === 0) return null;
                  return (
                    <div key={cat} className="bg-white rounded-2xl border border-[#E5E7EB] p-5 space-y-3">
                      <h3 className="font-display font-bold text-base text-[#1A1A1A]">{cat}</h3>
                      <div className="divide-y divide-[#E5E7EB]">
                        {items.map((item) => (
                          <div
                            key={item.id}
                            className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-sm text-[#1A1A1A]">
                                  {item.name}
                                </span>
                                <span className="text-xs font-mono-num font-bold text-[#0B7A45]">
                                  {formatPKR(item.pricePKR)}
                                </span>
                                <span className="text-xs text-[#6B7280]">
                                  {item.isVeg ? 'Veg' : 'Non-Veg'}
                                </span>
                              </div>
                              <div className="text-xs text-[#6B7280]">{item.description}</div>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  upsertMenuItem(existingRest!.id, {
                                    ...item,
                                    isAvailable: !item.isAvailable,
                                  });
                                  showToast(
                                    item.isAvailable ? 'Marked Out of Stock' : 'Marked Available',
                                    'info'
                                  );
                                }}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                                  item.isAvailable
                                    ? 'bg-[#E8F5EE] text-[#0B7A45]'
                                    : 'bg-red-50 text-[#DC2626]'
                                }`}
                              >
                                {item.isAvailable ? 'Available' : 'Out of Stock'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingDishId(item.id);
                                  setDishName(item.name);
                                  setDishPrice(String(item.pricePKR));
                                  setDishCat(item.category);
                                  setDishVeg(item.isVeg);
                                  setDishDesc(item.description);
                                  setDishAvail(item.isAvailable);
                                }}
                                className="p-2 rounded-lg border border-[#E5E7EB]"
                                aria-label="Edit dish"
                              >
                                <Edit3 className="w-4 h-4 text-[#1A1A1A]" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await confirm({
                                    title: `Delete ${item.name}?`,
                                    message: 'Are you sure you want to delete this dish?',
                                    confirmLabel: 'Delete',
                                    variant: 'danger',
                                  });
                                  if (!res.confirmed) return;
                                  deleteMenuItem(item.id);
                                  showToast('Dish deleted.', 'info');
                                }}
                                className="p-2 rounded-lg border border-[#E5E7EB]"
                                aria-label="Delete dish"
                              >
                                <Trash2 className="w-4 h-4 text-[#DC2626]" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* KITCHEN QUEUE */}
          {tab === 'kitchen' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5">
                <h2 className="font-display font-bold text-xl text-[#1A1A1A]">
                  Kitchen Queue ({kitchenQueue.length} Preparing)
                </h2>
                <p className="text-sm text-[#6B7280]">
                  Only orders confirmed by customers at T-3h appear here so food is never wasted.
                </p>
              </div>

              {kitchenQueue.length === 0 ? (
                <EmptyState
                  icon={<ChefHat className="w-6 h-6" />}
                  title="Kitchen queue is empty"
                  description="Orders appear here as soon as a customer confirms YES at the T-3 hour reminder."
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {kitchenQueue.map((b) => {
                    const cust = db.users.find((u) => u.id === b.customerId);
                    const tbl = db.tables.find((t) => t.id === b.tableId);
                    const sumMins = b.items.reduce(
                      (s, i) => s + estimateItemPrepMinutes(i.name, i.category),
                      0
                    );
                    const totalPrepMins = prepOverrides[b.id] ?? sumMins;
                    const elapsedMins = b.prepStartedAt
                      ? Math.floor((Date.now() - new Date(b.prepStartedAt).getTime()) / 60000)
                      : 0;
                    const overdue = elapsedMins > totalPrepMins;

                    return (
                      <div
                        key={b.id}
                        className={`bg-white rounded-2xl border p-5 space-y-4 ${
                          overdue ? 'border-[#DC2626] bg-red-50/40' : 'border-[#E5E7EB]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="font-mono-num font-bold text-sm text-[#0B7A45]">
                              {b.id} &middot; Table {tbl?.tableNumber || b.tableId}
                            </div>
                            <div className="font-bold text-base text-[#1A1A1A]">
                              {cust?.name || b.customerName || 'Customer'} &middot; {b.time}
                            </div>
                          </div>
                          <span
                            className={`text-xs font-mono-num font-bold px-2.5 py-1 rounded-full ${
                              overdue
                                ? 'bg-[#DC2626] text-white'
                                : 'bg-[#E8F5EE] text-[#0B7A45]'
                            }`}
                          >
                            Est. {totalPrepMins} mins
                          </span>
                        </div>

                        <div className="space-y-1.5 text-sm">
                          {b.items.map((i) => (
                            <div key={i.menuId} className="flex justify-between tabular-nums">
                              <span>
                                {i.qty}x {i.name}
                              </span>
                              <span className="text-xs text-[#6B7280]">
                                ~{estimateItemPrepMinutes(i.name, i.category)}m
                              </span>
                            </div>
                          ))}
                        </div>

                        <div className="flex flex-wrap gap-2 pt-2">
                          <button
                            type="button"
                            disabled={loadingPrepId === b.id}
                            onClick={() => handleGeminiPrepEstimate(b)}
                            className="min-h-[42px] px-3 rounded-xl border border-[#0B7A45] text-[#0B7A45] text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            {loadingPrepId === b.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="w-3.5 h-3.5" />
                            )}
                            Gemini Prep Est.
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              updateBookingStatusByRestaurant(b.id, 'Served');
                              showToast(`Order ${b.id} marked Ready to Serve!`, 'success');
                            }}
                            className="min-h-[42px] flex-1 px-4 rounded-xl bg-[#0B7A45] text-white text-xs font-semibold"
                          >
                            Ready to Serve
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* PAYMENTS */}
          {tab === 'payments' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
                  <div className="text-xs text-[#6B7280]">Advance Received Today</div>
                  <div className="font-display font-extrabold text-xl text-[#0B7A45] mt-1">
                    {formatPKR(
                      myBookings
                        .filter((b) => b.createdAt.slice(0, 10) === todayISO)
                        .reduce((s, b) => s + b.advancePaid, 0)
                    )}
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
                  <div className="text-xs text-[#6B7280]">Remaining to Collect</div>
                  <div className="font-display font-extrabold text-xl text-[#1A1A1A] mt-1">
                    {formatPKR(
                      myBookings
                        .filter((b) => ['Confirmed', 'Preparing', 'Served'].includes(b.status))
                        .reduce((s, b) => s + b.remaining, 0)
                    )}
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
                  <div className="text-xs text-[#6B7280]">Total Settled</div>
                  <div className="font-display font-extrabold text-xl text-[#1A1A1A] mt-1">
                    {formatPKR(
                      myBookings
                        .filter((b) => b.status === 'Completed')
                        .reduce((s, b) => s + b.total, 0)
                    )}
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
                  <div className="text-xs text-[#6B7280]">Pending Approvals</div>
                  <div className="font-display font-extrabold text-xl text-[#F59E0B] mt-1">
                    {pendingVerifications.length}
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h2 className="font-display font-bold text-lg text-[#1A1A1A]">
                    Payment Transactions
                  </h2>
                  <button
                    type="button"
                    onClick={handleDownloadPaymentsCSV}
                    className="min-h-[42px] px-4 rounded-xl border border-[#0B7A45] text-[#0B7A45] text-xs font-semibold inline-flex items-center gap-1.5 w-fit"
                  >
                    <Download className="w-4 h-4" />
                    Download CSV
                  </button>
                </div>

                {myBookings.length === 0 ? (
                  <EmptyState
                    icon={<CreditCard className="w-6 h-6" />}
                    title="No payments yet"
                    description="Advance payments from customer bookings will appear here."
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-xs text-[#6B7280]">
                        <tr>
                          <th className="py-3 px-4">Date</th>
                          <th className="py-3 px-4">Booking ID</th>
                          <th className="py-3 px-4">Customer</th>
                          <th className="py-3 px-4">Method</th>
                          <th className="py-3 px-4">TID</th>
                          <th className="py-3 px-4">Amount</th>
                          <th className="py-3 px-4">Gemini</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E7EB] tabular-nums">
                        {myBookings.map((b) => {
                          const cust = db.users.find((u) => u.id === b.customerId);
                          return (
                            <tr key={b.id}>
                              <td className="py-3 px-4 text-xs">{b.date}</td>
                              <td className="py-3 px-4 font-mono-num font-bold text-xs">{b.id}</td>
                              <td className="py-3 px-4 text-xs">{cust?.name || b.customerName || 'Customer'}</td>
                              <td className="py-3 px-4 text-xs">{b.paymentMethod}</td>
                              <td className="py-3 px-4 font-mono-num text-xs">{b.transactionId}</td>
                              <td className="py-3 px-4 font-semibold text-xs">
                                {formatPKR(b.advancePaid)}
                              </td>
                              <td className="py-3 px-4">
                                <StatusBadge label={b.geminiStatus} />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Editable Wallet Numbers */}
              <form
                onSubmit={handleSavePaymentNumbers}
                className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-4"
              >
                <h3 className="font-display font-bold text-lg text-[#1A1A1A]">
                  Easypaisa &amp; JazzCash Collection Numbers
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="tel"
                    value={easypaisaNum}
                    onChange={(e) => setEasypaisaNum(e.target.value)}
                    placeholder="Easypaisa 03xx-xxxxxxx"
                    className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                  />
                  <input
                    type="tel"
                    value={jazzcashNum}
                    onChange={(e) => setJazzcashNum(e.target.value)}
                    placeholder="JazzCash 03xx-xxxxxxx"
                    className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                  />
                  <input
                    type="text"
                    value={accountTitle}
                    onChange={(e) => setAccountTitle(e.target.value)}
                    placeholder="Account Title"
                    className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 rounded-xl bg-[#0B7A45] text-white text-sm font-semibold"
                >
                  Update Payment Numbers
                </button>
              </form>
            </div>
          )}

          {/* CUSTOMERS */}
          {tab === 'customers' && (
            <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="font-display font-bold text-xl text-[#1A1A1A]">
                  Customers ({customerDirectory.length})
                </h2>
                <input
                  type="text"
                  value={custSearch}
                  onChange={(e) => setCustSearch(e.target.value)}
                  placeholder="Search customer..."
                  className="h-11 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                />
              </div>

              {customerDirectory.length === 0 ? (
                <EmptyState
                  icon={<Users className="w-6 h-6" />}
                  title="No customers yet"
                  description="Customers who pre-order at your restaurant will appear here."
                />
              ) : (
                <div className="space-y-3">
                  {customerDirectory.map((c) => (
                    <div
                      key={c.userId}
                      className="rounded-xl border border-[#E5E7EB] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm tabular-nums"
                    >
                      <div>
                        <div className="font-bold text-[#1A1A1A]">
                          {c.name}{' '}
                          <span className="text-xs font-normal text-[#6B7280]">({c.phone})</span>
                        </div>
                        <div className="text-xs text-[#6B7280] mt-0.5">
                          Visits: {c.visits} &middot; Spent: {formatPKR(c.spent)} &middot; Last:{' '}
                          {c.lastVisit} &middot; Points: {c.points} &middot; Avg Rating: {c.avgRating}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setOfferTargetId(c.userId)}
                        className="min-h-[40px] px-4 rounded-xl border border-[#0B7A45] text-[#0B7A45] text-xs font-semibold shrink-0"
                      >
                        Send Offer
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {offerTargetId && (() => {
                const offerCustomer = customerDirectory.find((c) => c.userId === offerTargetId);
                const offerWaUrl = buildWhatsAppChatUrl(offerCustomer?.phone, offerText);
                return (
                  <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 max-w-md w-full space-y-4">
                      <h3 className="font-display font-bold text-lg text-[#1A1A1A]">
                        Send WhatsApp Offer{offerCustomer ? ` to ${offerCustomer.name}` : ''}
                      </h3>
                      <textarea
                        rows={3}
                        value={offerText}
                        onChange={(e) => setOfferText(e.target.value)}
                        className="w-full p-3 rounded-xl border border-[#E5E7EB] text-sm"
                      />
                      <div className="flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setOfferTargetId(null)}
                          className="min-h-[42px] px-4 rounded-xl border border-[#E5E7EB] text-xs font-semibold"
                        >
                          Cancel
                        </button>
                        {offerWaUrl && (
                          <a
                            href={offerWaUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => {
                              if (existingRest) {
                                sendCustomerOfferNotification(existingRest.id, offerTargetId, offerText);
                              }
                              setOfferTargetId(null);
                              showToast('Opening WhatsApp & saved notification!', 'success');
                            }}
                            className="min-h-[42px] px-4 rounded-xl bg-[#25D366] hover:bg-[#1FB858] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Send via WhatsApp
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (!existingRest) return;
                            sendCustomerOfferNotification(existingRest.id, offerTargetId, offerText);
                            setOfferTargetId(null);
                            showToast('Offer sent to customer notifications!', 'success');
                          }}
                          className="min-h-[42px] px-5 rounded-xl bg-[#0B7A45] text-white text-xs font-semibold"
                        >
                          Send In-App
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* ANALYTICS */}
          {tab === 'analytics' && (
            <div className="space-y-6">
              {myBookings.length === 0 ? (
                <EmptyState
                  icon={<BarChart3 className="w-6 h-6" />}
                  title="Analytics will appear after your first bookings"
                  description="Once customers place pre-orders, revenue trends, peak hours, top dishes, and Gemini AI insights will populate here."
                />
              ) : (
                <>
                  <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 tabular-nums">
                    <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
                      <div className="text-xs text-[#6B7280]">Total Revenue</div>
                      <div className="font-display font-extrabold text-xl text-[#0B7A45] mt-1">
                        {formatPKR(
                          myBookings
                            .filter((b) => b.status !== 'Cancelled')
                            .reduce((s, b) => s + (b.status === 'Completed' ? b.total : b.advancePaid), 0)
                        )}
                      </div>
                    </div>
                    <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
                      <div className="text-xs text-[#6B7280]">Total Bookings</div>
                      <div className="font-display font-extrabold text-2xl text-[#1A1A1A] mt-1">
                        {myBookings.length}
                      </div>
                    </div>
                    <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
                      <div className="text-xs text-[#6B7280]">Avg Order Value</div>
                      <div className="font-display font-extrabold text-xl text-[#1A1A1A] mt-1">
                        {formatPKR(
                          myBookings.reduce((s, b) => s + b.total, 0) / myBookings.length
                        )}
                      </div>
                    </div>
                    <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
                      <div className="text-xs text-[#6B7280]">No-Show Rate</div>
                      <div className="font-display font-extrabold text-2xl text-[#1A1A1A] mt-1">
                        {noShowRisk}%
                      </div>
                    </div>
                    <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
                      <div className="text-xs text-[#6B7280]">Repeat Customer %</div>
                      <div className="font-display font-extrabold text-2xl text-[#1A1A1A] mt-1">
                        {customerDirectory.length
                          ? Math.round(
                              (customerDirectory.filter((c) => c.visits > 1).length /
                                customerDirectory.length) *
                                100
                            )
                          : 0}
                        %
                      </div>
                    </div>
                  </div>

                  {/* Gemini AI Insights Box */}
                  <div className="bg-[#E8F5EE] rounded-2xl border border-[#0B7A45]/25 p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-5 h-5 text-[#0B7A45]" />
                        <h3 className="font-display font-bold text-lg text-[#1A1A1A]">
                          Gemini AI Operational Insights
                        </h3>
                      </div>
                      <button
                        type="button"
                        disabled={loadingInsights}
                        onClick={handleFetchAiInsights}
                        className="min-h-[42px] px-4 rounded-xl bg-[#0B7A45] text-white text-xs font-semibold inline-flex items-center gap-2 w-fit"
                      >
                        {loadingInsights && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        Generate AI Insights
                      </button>
                    </div>
                    {aiInsights.length > 0 ? (
                      <ul className="space-y-2 text-sm text-[#065F36]">
                        {aiInsights.map((ins, i) => (
                          <li key={i} className="bg-white rounded-xl p-3 border border-[#0B7A45]/15">
                            {ins}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-sm text-[#065F36]">
                        Click &ldquo;Generate AI Insights&rdquo; to analyze your real booking volume, peak slots, and top dishes with Gemini.
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* REVIEWS */}
          {tab === 'reviews' && (
            <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-5">
              <h2 className="font-display font-bold text-xl text-[#1A1A1A]">
                Customer Reviews ({myReviews.length})
              </h2>
              {myReviews.length === 0 ? (
                <EmptyState
                  icon={<Star className="w-6 h-6" />}
                  title="No reviews yet"
                  description="Verified customer ratings and comments will appear here after completed meals."
                />
              ) : (
                <div className="space-y-4">
                  {myReviews.map((rev) => (
                    <div key={rev.id} className="border border-[#E5E7EB] rounded-xl p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="font-bold text-sm text-[#1A1A1A]">
                            {rev.customerName}
                          </span>
                          <span className="text-xs text-[#6B7280] ml-2">{rev.bookingId}</span>
                        </div>
                        <span className="font-semibold text-xs inline-flex items-center gap-1">
                          <Star className="w-4 h-4 text-[#F59E0B] fill-[#F59E0B]" />
                          {rev.rating}/5
                        </span>
                      </div>
                      <p className="text-sm text-[#6B7280]">{rev.comment}</p>
                      {rev.reply ? (
                        <div className="bg-[#E8F5EE] rounded-lg p-3 text-xs text-[#065F36]">
                          <strong>Your Reply:</strong> {rev.reply}
                        </div>
                      ) : (
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={replyDrafts[rev.id] || ''}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({ ...prev, [rev.id]: e.target.value }))
                            }
                            placeholder="Write a reply..."
                            className="flex-1 h-10 px-3 rounded-xl border border-[#E5E7EB] text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const txt = replyDrafts[rev.id]?.trim();
                              if (!txt) return;
                              replyReview(rev.id, txt);
                              showToast('Reply saved!', 'success');
                            }}
                            className="px-4 h-10 rounded-xl bg-[#0B7A45] text-white text-xs font-semibold"
                          >
                            Save Reply
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* WHATSAPP SETTINGS */}
          {tab === 'whatsapp' && (
            <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E5E7EB] pb-4">
                <div>
                  <h2 className="font-display font-bold text-xl text-[#1A1A1A]">
                    Connect WhatsApp Business &mdash; Instant Number or Cloud API
                  </h2>
                  <p className="text-xs text-[#6B7280] mt-1">
                    Connect your restaurant&apos;s WhatsApp number in 1 click for direct customer chats &amp; confirmations, or link Meta WhatsApp Cloud API for automated sending.
                  </p>
                </div>
                <StatusBadge
                  label={
                    existingWa?.connectionError
                      ? 'Error'
                      : existingWa?.isConnected
                      ? 'Connected'
                      : 'Not Connected'
                  }
                />
              </div>

              {existingWa?.isConnected && (
                <div className="rounded-xl bg-[#E8F5EE] border border-[#0B7A45]/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-sm text-[#065F36]">
                    <CheckCircle2 className="w-5 h-5 text-[#0B7A45] shrink-0" />
                    <span>
                      WhatsApp Connected: <strong>{existingWa.businessPhone}</strong> ({existingWa.provider})
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {buildWhatsAppChatUrl(
                      existingWa.businessPhone,
                      `Assalam-o-Alaikum! Testing ${existingRest?.name || 'WaitZero'} WhatsApp connection.`
                    ) && (
                      <a
                        href={
                          buildWhatsAppChatUrl(
                            existingWa.businessPhone,
                            `Assalam-o-Alaikum! Testing ${existingRest?.name || 'WaitZero'} WhatsApp connection.`
                          ) || '#'
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3.5 py-2 rounded-lg bg-[#25D366] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Open WhatsApp
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={handleDisconnectWhatsApp}
                      className="px-3.5 py-2 rounded-lg border border-[#DC2626]/30 text-[#DC2626] bg-white text-xs font-semibold"
                    >
                      Disconnect
                    </button>
                  </div>
                </div>
              )}

              {existingWa?.connectionError && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-[#DC2626]">
                  {existingWa.connectionError}
                </div>
              )}

              {/* Connection Mode Switcher */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setWaConnectMode('quick')}
                  className={`text-left rounded-2xl p-4 border-2 transition-colors ${
                    waConnectMode === 'quick'
                      ? 'border-[#0B7A45] bg-[#E8F5EE]/50'
                      : 'border-[#E5E7EB] bg-white hover:border-[#0B7A45]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-sm text-[#1A1A1A] flex items-center gap-2">
                      <Phone className="w-4 h-4 text-[#0B7A45]" />
                      Quick Connect (WhatsApp Number)
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#E8F5EE] text-[#065F36]">
                      No API needed
                    </span>
                  </div>
                  <p className="text-xs text-[#6B7280] mt-1">
                    Connect using only your WhatsApp number (e.g. 0300-8552472). Customers &amp; staff get 1-click WhatsApp links for confirmations and offers.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setWaConnectMode('api')}
                  className={`text-left rounded-2xl p-4 border-2 transition-colors ${
                    waConnectMode === 'api'
                      ? 'border-[#0B7A45] bg-[#E8F5EE]/50'
                      : 'border-[#E5E7EB] bg-white hover:border-[#0B7A45]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-sm text-[#1A1A1A] flex items-center gap-2">
                      <MessageSquare className="w-4 h-4 text-[#0B7A45]" />
                      Cloud API Connect (Meta / Twilio)
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-[#1A1A1A]">
                      Automated
                    </span>
                  </div>
                  <p className="text-xs text-[#6B7280] mt-1">
                    Connect Meta Phone Number ID, WABA ID, and Access Token to dispatch automated WhatsApp messages on booking approval.
                  </p>
                </button>
              </div>

              {waConnectMode === 'quick' ? (
                <div className="rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-5 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                    <div>
                      <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">
                        Your WhatsApp Business Number (03xx-xxxxxxx)
                      </label>
                      <input
                        type="tel"
                        value={waBusinessPhone}
                        onChange={(e) => setWaBusinessPhone(e.target.value)}
                        placeholder="0300-8552472"
                        className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] bg-white text-sm tabular-nums"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        onClick={handleQuickConnectWhatsApp}
                        className="min-h-[48px] px-6 rounded-xl bg-[#25D366] hover:bg-[#1EB958] text-white text-sm font-semibold inline-flex items-center gap-2"
                      >
                        <MessageSquare className="w-4 h-4" />
                        {existingWa?.isConnected && existingWa.provider === 'WhatsApp Direct'
                          ? 'Update Connected WhatsApp'
                          : 'Connect WhatsApp'}
                      </button>
                      {buildWhatsAppChatUrl(
                        waBusinessPhone,
                        `Assalam-o-Alaikum! Testing ${existingRest?.name || 'WaitZero'} WhatsApp.`
                      ) && (
                        <a
                          href={
                            buildWhatsAppChatUrl(
                              waBusinessPhone,
                              `Assalam-o-Alaikum! Testing ${existingRest?.name || 'WaitZero'} WhatsApp.`
                            ) || '#'
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[48px] px-4 rounded-xl border border-[#E5E7EB] bg-white hover:bg-gray-50 text-[#1A1A1A] text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <ExternalLink className="w-4 h-4 text-[#0B7A45]" />
                          Test on WhatsApp
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">
                        Provider
                      </label>
                      <select
                        value={waProvider === 'WhatsApp Direct' ? 'Meta WhatsApp Business API' : waProvider}
                        onChange={(e) => setWaProvider(e.target.value as WhatsAppProvider)}
                        className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm bg-white"
                      >
                        <option value="Meta WhatsApp Business API">
                          Meta WhatsApp Business API (recommended)
                        </option>
                        <option value="Twilio">Twilio</option>
                        <option value="360dialog">360dialog</option>
                        <option value="WATI">WATI</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">
                        Business Phone Number (03xx-xxxxxxx)
                      </label>
                      <input
                        type="tel"
                        value={waBusinessPhone}
                        onChange={(e) => setWaBusinessPhone(e.target.value)}
                        placeholder="0300-1234567"
                        className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">
                        Phone Number ID
                      </label>
                      <input
                        type="text"
                        value={waPhoneId}
                        onChange={(e) => setWaPhoneId(e.target.value)}
                        placeholder="e.g. 123456789012345"
                        className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm font-mono-num"
                      />
                      <p className="text-[11px] text-[#6B7280] mt-1">
                        Found in Meta Business Manager &gt; WhatsApp &gt; API Setup
                      </p>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">
                        WhatsApp Business Account ID (WABA ID)
                      </label>
                      <input
                        type="text"
                        value={waWabaId}
                        onChange={(e) => setWaWabaId(e.target.value)}
                        placeholder="e.g. 987654321098765"
                        className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm font-mono-num"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">
                      Access Token
                    </label>
                    <div className="relative">
                      <input
                        type={showWaToken ? 'text' : 'password'}
                        value={waToken}
                        onChange={(e) => setWaToken(e.target.value)}
                        placeholder="EAA..."
                        className="w-full h-12 pl-4 pr-12 rounded-xl border border-[#E5E7EB] text-sm font-mono-num"
                      />
                      <button
                        type="button"
                        onClick={() => setShowWaToken((s) => !s)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center text-[#6B7280]"
                      >
                        {showWaToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <p className="text-[11px] text-[#DC2626] mt-1">
                      Keep your token secret, never share it.
                    </p>
                  </div>
                </div>
              )}

              {/* Templates */}
              <div className="space-y-3 pt-2 border-t border-[#E5E7EB]">
                <div className="text-sm font-bold text-[#1A1A1A]">
                  Message Templates (Variables: {'{{1}}'} Customer, {'{{2}}'} Restaurant, {'{{3}}'} Date, {'{{4}}'} Time, {'{{5}}'} Table)
                </div>
                {(
                  [
                    ['booking_confirmed', 'booking_confirmed'],
                    ['reminder_3h', 'reminder_3h'],
                    ['arrived_alert', 'arrived_alert'],
                    ['bill_ready', 'bill_ready'],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key}>
                    <label className="block text-xs font-semibold text-[#0B7A45] mb-1">
                      {label}
                    </label>
                    <textarea
                      rows={2}
                      value={waTemplates[key]}
                      onChange={(e) =>
                        setWaTemplates((prev) => ({ ...prev, [key]: e.target.value }))
                      }
                      className="w-full p-3 rounded-xl border border-[#E5E7EB] text-xs"
                    />
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-3">
                {waConnectMode === 'api' ? (
                  <>
                    <button
                      type="button"
                      disabled={testingWa}
                      onClick={() => void handleSaveWhatsAppApi(true)}
                      className="min-h-[48px] px-5 rounded-xl bg-[#0B7A45] text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
                    >
                      {testingWa && <Loader2 className="w-4 h-4 animate-spin" />}
                      Connect &amp; Verify API
                    </button>
                    <button
                      type="button"
                      disabled={testingWa}
                      onClick={() => void handleSaveWhatsAppApi(false)}
                      className="min-h-[48px] px-5 rounded-xl border border-[#0B7A45] text-[#0B7A45] text-sm font-semibold"
                    >
                      Save Draft
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={handleQuickConnectWhatsApp}
                    className="min-h-[48px] px-5 rounded-xl bg-[#0B7A45] text-white text-sm font-semibold"
                  >
                    Save WhatsApp &amp; Templates
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowTestChat((s) => !s)}
                  className="min-h-[48px] px-5 rounded-xl bg-[#25D366] text-white text-sm font-semibold inline-flex items-center gap-2"
                >
                  <Send className="w-4 h-4" />
                  Preview Test WhatsApp
                </button>
              </div>

              {existingWa?.lastTestedAt && (
                <p className="text-xs text-[#6B7280]">
                  Last verified: {new Date(existingWa.lastTestedAt).toLocaleString()}
                </p>
              )}

              {showTestChat && (
                <WhatsAppPanel
                  restaurantName={existingRest?.name || 'Your Restaurant'}
                  customerName={currentUser.name}
                  messages={[
                    {
                      id: 'test_msg',
                      template: 'custom',
                      senderLabel: existingRest?.name || 'WaitZero',
                      recipientRole: 'customer',
                      text: `This is a test message from ${
                        existingRest?.name || 'Your Restaurant'
                      } via WaitZero. Your WhatsApp is ready!`,
                      time: new Date().toISOString(),
                      viaLabel: existingWa?.isConnected
                        ? existingWa.provider === 'WhatsApp Direct'
                          ? `Sent via: WhatsApp Connected (${existingWa.businessPhone})`
                          : `Sent via: Restaurant's WhatsApp API - Connected (${existingWa.provider})`
                        : 'Sent via: WaitZero Demo',
                    },
                  ]}
                />
              )}
            </div>
          )}

          {/* PROFILE & PLAN */}
          {tab === 'profile' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 flex items-center justify-between flex-wrap gap-4">
                <div>
                  <div className="text-xs text-[#6B7280]">Current Plan</div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="font-display font-bold text-xl text-[#1A1A1A]">
                      {currentUser.plan} Plan
                    </span>
                    <StatusBadge label={currentUser.plan} tone="green" />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    showToast(
                      `Pro Plan (${formatPKR(db.adminSettings.proPrice)}/mo) is ${db.adminSettings.proStatus}.`,
                      'info'
                    )
                  }
                  className="min-h-[44px] px-5 rounded-xl border border-[#E5E7EB] text-sm font-semibold text-[#1A1A1A]"
                >
                  Upgrade to Pro ({db.adminSettings.proStatus})
                </button>
              </div>

              <form
                onSubmit={handleSaveProfile}
                className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-4"
              >
                <h3 className="font-display font-bold text-lg text-[#1A1A1A]">
                  Edit Restaurant Profile
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <input
                    type="text"
                    value={restName}
                    onChange={(e) => setRestName(e.target.value)}
                    placeholder="Restaurant Name"
                    className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                  />
                  <input
                    type="text"
                    value={restAddress}
                    onChange={(e) => setRestAddress(e.target.value)}
                    placeholder="Address"
                    className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                  />
                  <input
                    type="url"
                    value={mapsLink}
                    onChange={(e) => setMapsLink(e.target.value)}
                    placeholder="Google Maps Link"
                    className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                  />
                  <input
                    type="tel"
                    value={restPhone}
                    onChange={(e) => setRestPhone(e.target.value)}
                    placeholder="Phone"
                    className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                  />
                </div>
                <RestaurantLocationPicker
                  city={restCity}
                  lat={restLat}
                  lng={restLng}
                  mapsLink={mapsLink}
                  onLocationPicked={(loc) => {
                    if (loc.address !== undefined) setRestAddress(loc.address);
                    if (loc.city !== undefined) setRestCity(loc.city);
                    if (loc.mapsLink !== undefined) setMapsLink(loc.mapsLink);
                    setRestLat(loc.lat);
                    setRestLng(loc.lng);
                    if ('placeId' in loc) setRestPlaceId(loc.placeId || '');
                  }}
                />
                <textarea
                  rows={2}
                  value={restDesc}
                  onChange={(e) => setRestDesc(e.target.value)}
                  placeholder="Description"
                  className="w-full p-3.5 rounded-xl border border-[#E5E7EB] text-sm"
                />
                <button
                  type="submit"
                  className="min-h-[48px] px-6 rounded-xl bg-[#0B7A45] text-white text-sm font-semibold"
                >
                  Save Profile Changes
                </button>
              </form>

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
                          Verify your email address for smoother account recovery.
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await resendVerificationEmail();
                            if (res.ok) showToast('Verification email sent!', 'success');
                            else showToast(res.error || 'Could not send email.', 'error');
                          }}
                          className="px-3.5 py-2 rounded-lg bg-amber-900 text-white text-xs font-semibold shrink-0"
                        >
                          Resend Verification Email
                        </button>
                      </div>
                    )}
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!curPass) {
                          showToast('Enter current password.', 'error');
                          return;
                        }
                        const pErr = validatePassword(newPass);
                        if (pErr) {
                          showToast(pErr, 'error');
                          return;
                        }
                        if (newPass !== confirmPass) {
                          showToast('New passwords do not match.', 'error');
                          return;
                        }
                        setSavingPass(true);
                        const res = await changeAccountPassword(curPass, newPass);
                        setSavingPass(false);
                        if (!res.ok) {
                          showToast(res.error || 'Could not update password.', 'error');
                          return;
                        }
                        setCurPass('');
                        setNewPass('');
                        setConfirmPass('');
                        showToast('Password updated!', 'success');
                      }}
                      className="space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-[#1A1A1A] flex items-center gap-1.5">
                          <Lock className="w-4 h-4 text-[#0B7A45]" />
                          Change Password
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowPass((s) => !s)}
                          className="text-xs font-semibold text-[#0B7A45] flex items-center gap-1"
                        >
                          {showPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          {showPass ? 'Hide' : 'Show'}
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input
                          type={showPass ? 'text' : 'password'}
                          value={curPass}
                          onChange={(e) => setCurPass(e.target.value)}
                          placeholder="Current Password"
                          autoComplete="current-password"
                          className="h-11 px-3.5 rounded-xl border border-[#E5E7EB] text-sm"
                        />
                        <input
                          type={showPass ? 'text' : 'password'}
                          value={newPass}
                          onChange={(e) => setNewPass(e.target.value)}
                          placeholder="New Password (8+ chars)"
                          autoComplete="new-password"
                          className="h-11 px-3.5 rounded-xl border border-[#E5E7EB] text-sm"
                        />
                        <input
                          type={showPass ? 'text' : 'password'}
                          value={confirmPass}
                          onChange={(e) => setConfirmPass(e.target.value)}
                          placeholder="Confirm New Password"
                          autoComplete="new-password"
                          className="h-11 px-3.5 rounded-xl border border-[#E5E7EB] text-sm"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={savingPass}
                        className="min-h-[44px] px-5 rounded-xl bg-[#0B7A45] text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
                      >
                        {savingPass && <Loader2 className="w-4 h-4 animate-spin" />}
                        Update Password
                      </button>
                    </form>
                  </div>
                ) : (
                  <p className="text-sm text-[#6B7280]">
                    Your restaurant account is authenticated via Google (<strong className="text-[#1A1A1A]">{currentUser.email}</strong>).
                  </p>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Inspect Booking Modal */}
      {inspectBooking && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 max-w-lg w-full space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-[#1A1A1A]">
                Booking {inspectBooking.id}
              </h3>
              <StatusBadge label={inspectBooking.status} />
            </div>
            <div className="text-xs text-[#6B7280] tabular-nums">
              {inspectBooking.date} at {inspectBooking.time} &middot; {inspectBooking.guests} guests
            </div>
            <div className="space-y-1 text-sm border-y border-[#E5E7EB] py-3">
              {inspectBooking.items.map((i) => (
                <div key={i.menuId} className="flex justify-between tabular-nums">
                  <span>
                    {i.qty}x {i.name}
                  </span>
                  <span>{formatPKR(i.qty * i.price)}</span>
                </div>
              ))}
            </div>
            <div className="text-sm font-bold flex justify-between tabular-nums">
              <span>Total / Advance Paid</span>
              <span>
                {formatPKR(inspectBooking.total)} / {formatPKR(inspectBooking.advancePaid)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setInspectBooking(null)}
              className="min-h-[44px] w-full rounded-xl bg-[#0B7A45] text-white text-sm font-semibold"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Enlarged Screenshot Modal */}
      {enlargedScreenshot && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setEnlargedScreenshot(null)}
        >
          <img
            src={enlargedScreenshot}
            alt="Enlarged payment proof"
            className="max-w-full max-h-[85vh] rounded-2xl object-contain bg-white"
          />
        </div>
      )}

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E5E7EB] grid grid-cols-5 h-16">
        {(
          [
            { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
            {
              id: 'verification',
              label: 'Verify',
              icon: <ShieldCheck className="w-4 h-4" />,
              badge: pendingVerifications.length,
            },
            { id: 'orders', label: 'Orders', icon: <ListOrdered className="w-4 h-4" /> },
            {
              id: 'kitchen',
              label: 'Kitchen',
              icon: <ChefHat className="w-4 h-4" />,
              badge: kitchenQueue.length,
            },
            { id: 'menu', label: 'Menu', icon: <UtensilsCrossed className="w-4 h-4" /> },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
              tab === item.id ? 'text-[#0B7A45]' : 'text-[#6B7280]'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
            {'badge' in item && item.badge !== undefined && item.badge > 0 && (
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
