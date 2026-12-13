import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  CreditCard,
  DollarSign,
  Eye,
  EyeOff,
  LayoutDashboard,
  Loader2,
  Lock,
  Mail,
  Megaphone,
  MessageSquare,
  Settings,
  Shield,
  ShieldCheck,
  Store,
  Trash2,
  Users,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import { EmptyState } from '../components/EmptyState';
import { StatusBadge } from '../components/StatusBadge';
import { WhatsAppPanel } from '../components/WhatsAppPanel';
import type { Booking, BookingStatus, Restaurant } from '../types/waitzero';
import {
  formatPKR,
  PAKISTAN_CITIES,
  validateEmail,
  validateFullName,
  validatePakPhone,
} from '../utils/validators';

type AdminTab =
  | 'dashboard'
  | 'restaurants'
  | 'customers'
  | 'bookings'
  | 'payments'
  | 'whatsapp'
  | 'pricing'
  | 'announcements'
  | 'audit'
  | 'settings';

export const AdminPanel: React.FC<{ navigate: (hash: string) => void }> = ({ navigate }) => {
  const {
    db,
    currentUser,
    firebaseUser,
    authReady,
    hasAdmin,
    completeAdminSetup,
    signInWithGoogle,
    loginWithEmail,
    resetPassword,
    logout,
    approveRestaurant,
    suspendRestaurant,
    unsuspendRestaurant,
    deleteRestaurant,
    toggleBlockCustomer,
    updateAdminSettings,
    addAnnouncement,
    updateAnnouncement,
    deleteAnnouncement,
  } = useStore();
  const { showToast, confirm } = useToast();

  // Setup Wizard State (when !hasAdmin)
  const [wizStep, setWizStep] = useState<1 | 2 | 3>(1);
  const [admName, setAdmName] = useState('');
  const [admPhone, setAdmPhone] = useState('');
  const [platName, setPlatName] = useState('WaitZero');
  const [supEmail, setSupEmail] = useState('');
  const [supWa, setSupWa] = useState('');
  const [commPct, setCommPct] = useState('5');
  const [defCity, setDefCity] = useState('Islamabad');
  const [submittingSetup, setSubmittingSetup] = useState(false);

  // Admin Login State
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [admEmail, setAdmEmail] = useState('');
  const [admPassword, setAdmPassword] = useState('');
  const [showAdmPassword, setShowAdmPassword] = useState(false);

  // Admin Dashboard State
  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [viewRest, setViewRest] = useState<Restaurant | null>(null);
  const [viewCustId, setViewCustId] = useState<string | null>(null);
  const [inspectBooking, setInspectBooking] = useState<Booking | null>(null);

  // Filters
  const [bkFilter, setBkFilter] = useState<'All' | 'Today' | BookingStatus>('All');
  const [bkSearch, setBkSearch] = useState('');
  const [payMethodFilter, setPayMethodFilter] = useState<'All' | 'Easypaisa' | 'JazzCash'>('All');
  const [payStatusFilter, setPayStatusFilter] = useState<'All' | 'Verified' | 'Failed' | 'Pending'>('All');

  // Pricing control state
  const [editFreePrice, setEditFreePrice] = useState(String(db.adminSettings.freePrice));
  const [editProPrice, setEditProPrice] = useState(String(db.adminSettings.proPrice));
  const [editProStatus, setEditProStatus] = useState<'Coming Soon' | 'Live'>(
    db.adminSettings.proStatus
  );
  const [editComm, setEditComm] = useState(String(db.adminSettings.commissionPercent));

  // Announcement form state
  const [annTitle, setAnnTitle] = useState('');
  const [annMsg, setAnnMsg] = useState('');
  const [annShowOn, setAnnShowOn] = useState<'Landing Page' | 'Customer Dashboard' | 'Both'>('Both');
  const [annStart, setAnnStart] = useState(new Date().toISOString().slice(0, 10));
  const [annEnd, setAnnEnd] = useState('');

  // Settings state
  const [cfgPlatName, setCfgPlatName] = useState(db.adminSettings.platformName);
  const [cfgSupEmail, setCfgSupEmail] = useState(db.adminSettings.supportEmail);
  const [cfgSupWa, setCfgSupWa] = useState(db.adminSettings.supportWhatsApp);
  const [cfgComm, setCfgComm] = useState(String(db.adminSettings.commissionPercent));

  useEffect(() => {
    setEditFreePrice(String(db.adminSettings.freePrice));
    setEditProPrice(String(db.adminSettings.proPrice));
    setEditProStatus(db.adminSettings.proStatus);
    setEditComm(String(db.adminSettings.commissionPercent));
    setCfgPlatName(db.adminSettings.platformName);
    setCfgSupEmail(db.adminSettings.supportEmail);
    setCfgSupWa(db.adminSettings.supportWhatsApp);
    setCfgComm(String(db.adminSettings.commissionPercent));
  }, [db.adminSettings]);

  if (!authReady) {
    return (
      <div className="min-h-[calc(100vh-140px)] bg-[#F9FAFB] flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm text-[#6B7280]">
          <Loader2 className="w-5 h-5 animate-spin text-[#0B7A45]" />
          Loading Admin Panel...
        </div>
      </div>
    );
  }

  // 1. FIRST VISIT SETUP WIZARD
  if (!hasAdmin) {
    const handleWizStep1 = async (e: React.FormEvent) => {
      e.preventDefault();
      const nErr = validateFullName(admName);
      const pErr = validatePakPhone(admPhone);
      if (nErr || pErr) {
        showToast(nErr || pErr || 'Fix validation errors.', 'error');
        return;
      }
      if (!firebaseUser) {
        const gRes = await signInWithGoogle();
        if (!gRes.ok) {
          showToast(gRes.error || 'Please sign in with Google to continue.', 'error');
          return;
        }
      }
      setWizStep(2);
    };

    const handleWizStep2 = async (e: React.FormEvent) => {
      e.preventDefault();
      if (validateEmail(supEmail)) {
        showToast('Please enter a valid Support Email you own.', 'error');
        return;
      }
      if (validatePakPhone(supWa)) {
        showToast('Please enter a valid Support WhatsApp number (03xx-xxxxxxx).', 'error');
        return;
      }
      setSubmittingSetup(true);
      try {
        const res = await completeAdminSetup({
          adminName: admName,
          adminPhone: admPhone,
          platformName: platName,
          supportEmail: supEmail,
          supportWhatsApp: supWa,
          commissionPercent: Math.min(20, Math.max(0, Number(commPct) || 5)),
          defaultCity: defCity,
        });
        if (!res.ok) {
          showToast(res.error || 'Setup error.', 'error');
          return;
        }
        setCfgPlatName(platName);
        setCfgSupEmail(supEmail);
        setCfgSupWa(supWa);
        setCfgComm(commPct);
        setWizStep(3);
        showToast('Platform setup completed!', 'success');
      } finally {
        setSubmittingSetup(false);
      }
    };

    return (
      <div className="min-h-[calc(100vh-140px)] bg-[#F9FAFB] py-12 px-4">
        <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-[#E5E7EB] p-6 sm:p-8 shadow-xs space-y-6">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-[#0B7A45]">
              <span>WaitZero Admin Setup Wizard</span>
              <span className="tabular-nums">Step {wizStep} of 3</span>
            </div>
            <div className="w-full h-2 rounded-full bg-gray-100 overflow-hidden">
              <div
                className="h-full bg-[#0B7A45] transition-all"
                style={{ width: `${(wizStep / 3) * 100}%` }}
              />
            </div>
          </div>

          {wizStep === 1 && (
            <form onSubmit={handleWizStep1} className="space-y-4">
              <h1 className="font-display font-bold text-2xl text-[#1A1A1A]">
                Step 1 &mdash; Verify Super Admin Google Account
              </h1>
              <p className="text-sm text-[#6B7280]">
                No admin exists yet. Connect your Google account and enter your name and Pakistani phone number to claim Super Admin access.
              </p>

              {firebaseUser ? (
                <div className="rounded-xl bg-[#E8F5EE] border border-[#0B7A45]/25 p-3.5 text-sm text-[#065F36] flex items-center justify-between gap-2">
                  <span>
                    Connected Google Account: <strong>{firebaseUser.email}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => void logout()}
                    className="text-xs font-semibold text-[#0B7A45] hover:underline"
                  >
                    Switch
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  className="min-h-[48px] w-full rounded-xl border border-[#0B7A45] text-[#0B7A45] hover:bg-[#E8F5EE] font-semibold text-sm"
                >
                  Connect Google Account First
                </button>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <input
                  type="text"
                  value={admName}
                  onChange={(e) => setAdmName(e.target.value)}
                  placeholder="Full Name *"
                  required
                  className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                />
                <input
                  type="tel"
                  value={admPhone}
                  onChange={(e) => setAdmPhone(e.target.value)}
                  placeholder="Phone (03xx-xxxxxxx) *"
                  required
                  className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                />
              </div>
              <button
                type="submit"
                className="min-h-[48px] w-full rounded-xl bg-[#0B7A45] text-white font-semibold text-sm"
              >
                Continue to Platform Setup
              </button>
            </form>
          )}

          {wizStep === 2 && (
            <form onSubmit={handleWizStep2} className="space-y-4">
              <h1 className="font-display font-bold text-2xl text-[#1A1A1A]">
                Step 2 &mdash; Platform Setup
              </h1>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#1A1A1A] mb-1">
                    Platform Name
                  </label>
                  <input
                    type="text"
                    value={platName}
                    onChange={(e) => setPlatName(e.target.value)}
                    className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1A1A1A] mb-1">
                    Commission % (0&ndash;20)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={commPct}
                    onChange={(e) => setCommPct(e.target.value)}
                    className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1A1A1A] mb-1">
                  Support Email (Required)
                </label>
                <input
                  type="email"
                  value={supEmail}
                  onChange={(e) => setSupEmail(e.target.value)}
                  placeholder="Enter your support email, e.g. yourname@gmail.com"
                  required
                  className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                />
                <p className="text-xs text-[#6B7280] mt-1">
                  This email will be shown in the footer and contact page. You can change it later in Admin Settings. No domain is required.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-1">
                  <label className="block text-xs font-semibold text-[#1A1A1A] mb-1">
                    Support WhatsApp *
                  </label>
                  <input
                    type="tel"
                    value={supWa}
                    onChange={(e) => setSupWa(e.target.value)}
                    placeholder="0300-1234567"
                    required
                    className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1A1A1A] mb-1">
                    Default Currency
                  </label>
                  <input
                    type="text"
                    value="PKR"
                    disabled
                    className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] bg-gray-100 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1A1A1A] mb-1">
                    Default City
                  </label>
                  <select
                    value={defCity}
                    onChange={(e) => setDefCity(e.target.value)}
                    className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm bg-white"
                  >
                    {PAKISTAN_CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setWizStep(1)}
                  className="min-h-[48px] px-5 rounded-xl border border-[#E5E7EB] text-sm font-semibold"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={submittingSetup}
                  className="min-h-[48px] flex-1 rounded-xl bg-[#0B7A45] text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {submittingSetup && <Loader2 className="w-4 h-4 animate-spin" />}
                  Finish Setup
                </button>
              </div>
            </form>
          )}

          {wizStep === 3 && (
            <div className="text-center space-y-5 py-4">
              <CheckCircle2 className="w-14 h-14 text-[#0B7A45] mx-auto" />
              <h1 className="font-display font-bold text-2xl text-[#1A1A1A]">
                WaitZero Platform Ready!
              </h1>
              <div className="bg-[#E8F5EE] rounded-2xl p-5 text-left text-sm space-y-1.5 text-[#065F36]">
                <div>
                  <strong>Platform:</strong> {db.adminSettings.platformName}
                </div>
                <div>
                  <strong>Support Email:</strong> {db.adminSettings.supportEmail}
                </div>
                <div>
                  <strong>Support WhatsApp:</strong> {db.adminSettings.supportWhatsApp}
                </div>
                <div>
                  <strong>Commission:</strong> {db.adminSettings.commissionPercent}%
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setWizStep(1);
                }}
                className="min-h-[48px] px-8 rounded-xl bg-[#0B7A45] text-white font-semibold text-sm"
              >
                Open Admin Panel
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // 2. ADMIN LOGIN GATE
  if (!currentUser || currentUser.role !== 'admin') {
    const handleAdminGoogleLogin = async () => {
      setLoginError('');
      setLoggingIn(true);
      try {
        if (currentUser && currentUser.role !== 'admin') {
          await logout();
        }
        const res = await signInWithGoogle('admin');
        if (!res.ok) {
          setLoginError(res.error || 'Authorized Super Admin Google account required.');
          return;
        }
        if (res.needsProfile) {
          setLoginError('This Google account is not registered as a WaitZero Super Admin.');
          return;
        }
        showToast('Logged in to Super Admin Panel.', 'success');
      } finally {
        setLoggingIn(false);
      }
    };

    const handleAdminEmailLogin = async (e: React.FormEvent) => {
      e.preventDefault();
      setLoginError('');
      if (validateEmail(admEmail)) {
        setLoginError('Please enter a valid admin email address.');
        return;
      }
      if (!admPassword) {
        setLoginError('Please enter your admin password.');
        return;
      }
      setLoggingIn(true);
      try {
        if (currentUser && currentUser.role !== 'admin') {
          await logout();
        }
        const res = await loginWithEmail(admEmail, admPassword, 'admin');
        if (!res.ok) {
          setLoginError(res.error || 'Invalid admin email or password.');
          return;
        }
        if (res.needsProfile) {
          setLoginError('This account is not registered as a WaitZero Super Admin.');
          return;
        }
        showToast('Logged in to Super Admin Panel.', 'success');
      } finally {
        setLoggingIn(false);
      }
    };

    const handleAdminResetPassword = async () => {
      setLoginError('');
      if (validateEmail(admEmail)) {
        setLoginError('Enter your admin email address first to reset your password.');
        return;
      }
      setLoggingIn(true);
      try {
        const res = await resetPassword(admEmail);
        if (!res.ok) {
          setLoginError(res.error || 'Could not send reset email.');
          return;
        }
        showToast(`Password reset link sent to ${admEmail.trim()}.`, 'success');
      } finally {
        setLoggingIn(false);
      }
    };

    return (
      <div className="min-h-[calc(100vh-140px)] bg-[#F9FAFB] py-12 px-4 flex items-center justify-center">
        <div className="max-w-md w-full bg-white rounded-2xl border border-[#E5E7EB] p-6 sm:p-8 shadow-xs space-y-5">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#E8F5EE] text-[#0B7A45] flex items-center justify-center">
              <Shield className="w-5 h-5" />
            </span>
            <div>
              <h1 className="font-display font-bold text-xl text-[#1A1A1A]">Admin Login</h1>
              <p className="text-xs text-[#6B7280]">Authorized Super Admin access only</p>
            </div>
          </div>

          {currentUser && currentUser.role !== 'admin' && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              You are currently signed in as {currentUser.role} ({currentUser.email}). Switch to your Super Admin account below.
            </div>
          )}

          {loginError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-[#DC2626] font-medium">
              {loginError}
            </div>
          )}

          <button
            type="button"
            onClick={handleAdminGoogleLogin}
            disabled={loggingIn}
            className="min-h-[48px] w-full rounded-xl bg-[#0B7A45] hover:bg-[#065F36] text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {loggingIn && <Loader2 className="w-4 h-4 animate-spin" />}
            {currentUser ? 'Switch to Admin Google Account' : 'Sign in with Admin Google Account'}
          </button>

          <div className="relative flex items-center py-0.5">
            <div className="grow border-t border-[#E5E7EB]" />
            <span className="shrink mx-3 text-xs text-[#6B7280]">or admin email &amp; password</span>
            <div className="grow border-t border-[#E5E7EB]" />
          </div>

          <form onSubmit={handleAdminEmailLogin} className="space-y-3">
            <div className="relative">
              <Mail className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                value={admEmail}
                onChange={(e) => setAdmEmail(e.target.value)}
                placeholder="Admin Email"
                autoComplete="email"
                className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#E5E7EB] text-sm focus:outline-none focus:border-[#0B7A45]"
              />
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showAdmPassword ? 'text' : 'password'}
                value={admPassword}
                onChange={(e) => setAdmPassword(e.target.value)}
                placeholder="Admin Password"
                autoComplete="current-password"
                className="w-full h-11 pl-10 pr-10 rounded-xl border border-[#E5E7EB] text-sm focus:outline-none focus:border-[#0B7A45]"
              />
              <button
                type="button"
                onClick={() => setShowAdmPassword((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7280]"
                aria-label={showAdmPassword ? 'Hide password' : 'Show password'}
              >
                {showAdmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleAdminResetPassword}
                className="text-xs font-semibold text-[#0B7A45] hover:underline"
              >
                Forgot password?
              </button>
            </div>
            <button
              type="submit"
              disabled={loggingIn}
              className="min-h-[46px] w-full rounded-xl border border-[#E5E7EB] hover:bg-gray-50 text-[#1A1A1A] font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {loggingIn && <Loader2 className="w-4 h-4 animate-spin text-[#0B7A45]" />}
              Sign In with Admin Email
            </button>
          </form>
        </div>
      </div>
    );
  }

  // 3. ADMIN DASHBOARD
  const customers = db.users.filter((u) => u.role === 'customer');
  const totalRevenue = db.bookings
    .filter((b) => b.status === 'Completed')
    .reduce((s, b) => s + b.total, 0);
  const advanceCollected = db.bookings
    .filter((b) => b.status !== 'Cancelled')
    .reduce((s, b) => s + b.advancePaid, 0);
  const noShowCount = db.bookings.filter(
    (b) => b.status === 'Cancelled' || b.status === 'NoShow'
  ).length;
  const noShowRate = db.bookings.length
    ? Math.round((noShowCount / db.bookings.length) * 100)
    : 0;
  const activeRestaurantsToday = db.restaurants.filter((r) => r.status === 'Approved' && r.isLive).length;
  const pendingRestaurantsCount = db.restaurants.filter((r) => r.status === 'Pending').length;

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    {
      id: 'restaurants',
      label: 'Restaurants',
      icon: <Store className="w-4 h-4" />,
      badge: pendingRestaurantsCount,
    },
    { id: 'customers', label: 'Customers', icon: <Users className="w-4 h-4" /> },
    { id: 'bookings', label: 'All Bookings', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'payments', label: 'Payments', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'whatsapp', label: 'WhatsApp Health', icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'pricing', label: 'Pricing Control', icon: <DollarSign className="w-4 h-4" /> },
    { id: 'announcements', label: 'Announcements', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'audit', label: 'Audit Log', icon: <Activity className="w-4 h-4" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <div className="bg-[#F9FAFB] min-h-[calc(100vh-140px)] pb-20 md:pb-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Sidebar */}
        <aside className="hidden md:block md:col-span-3">
          <div className="bg-white rounded-2xl border border-[#E5E7EB] p-3 space-y-1 sticky top-20">
            <div className="px-3 py-2 border-b border-[#E5E7EB] mb-2">
              <div className="font-display font-bold text-sm text-[#1A1A1A]">
                Super Admin Panel
              </div>
              <div className="text-xs text-[#6B7280] truncate">{currentUser.email}</div>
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
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  {item.label}
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      tab === item.id ? 'bg-white text-[#0B7A45]' : 'bg-[#F59E0B] text-white'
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
          {/* OVERVIEW */}
          {tab === 'dashboard' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5">
                  <div className="text-xs text-[#6B7280]">Total Customers</div>
                  <div className="font-display font-extrabold text-2xl text-[#1A1A1A] mt-1">
                    {customers.length}
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5">
                  <div className="text-xs text-[#6B7280]">Total Restaurants</div>
                  <div className="font-display font-extrabold text-2xl text-[#1A1A1A] mt-1">
                    {db.restaurants.length}
                  </div>
                  <div className="text-xs text-[#0B7A45] mt-0.5">
                    {activeRestaurantsToday} Live &middot; {pendingRestaurantsCount} Pending
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5">
                  <div className="text-xs text-[#6B7280]">Total Bookings</div>
                  <div className="font-display font-extrabold text-2xl text-[#1A1A1A] mt-1">
                    {db.bookings.length}
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5">
                  <div className="text-xs text-[#6B7280]">Total Revenue</div>
                  <div className="font-display font-extrabold text-xl text-[#0B7A45] mt-1">
                    {formatPKR(totalRevenue)}
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5">
                  <div className="text-xs text-[#6B7280]">Advance Collected</div>
                  <div className="font-display font-extrabold text-xl text-[#1A1A1A] mt-1">
                    {formatPKR(advanceCollected)}
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5">
                  <div className="text-xs text-[#6B7280]">No-Show Rate %</div>
                  <div className="font-display font-extrabold text-2xl text-[#1A1A1A] mt-1">
                    {noShowRate}%
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5 col-span-2">
                  <div className="text-xs text-[#6B7280]">Support Contact Active</div>
                  <div className="text-sm font-semibold text-[#1A1A1A] mt-1 truncate">
                    {db.adminSettings.supportEmail || 'Not set'} &middot;{' '}
                    {db.adminSettings.supportWhatsApp || 'Not set'}
                  </div>
                </div>
              </div>

              {/* Recent Activity */}
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-3">
                <h2 className="font-display font-bold text-lg text-[#1A1A1A]">
                  Recent Audit Activity
                </h2>
                {db.auditLogs.length === 0 ? (
                  <p className="text-sm text-[#6B7280]">No admin activity logged yet.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {db.auditLogs.slice(0, 6).map((log) => (
                      <div
                        key={log.id}
                        className="flex items-center justify-between border-b border-[#E5E7EB] pb-2"
                      >
                        <div>
                          <strong className="text-[#1A1A1A]">{log.action}</strong> &mdash;{' '}
                          <span className="text-[#6B7280]">{log.details}</span>
                        </div>
                        <span className="text-[#6B7280] shrink-0">
                          {new Date(log.time).toLocaleTimeString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MANAGE RESTAURANTS */}
          {tab === 'restaurants' && (
            <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-4">
              <h2 className="font-display font-bold text-xl text-[#1A1A1A]">
                Manage Restaurants ({db.restaurants.length})
              </h2>

              {db.restaurants.length === 0 ? (
                <EmptyState
                  icon={<Store className="w-6 h-6" />}
                  title="No restaurants registered yet"
                  description="When restaurant owners sign up and submit Go Live, they will appear here for approval."
                />
              ) : (
                <div className="space-y-3">
                  {db.restaurants.map((r) => {
                    const owner = db.users.find((u) => u.id === r.ownerId);
                    const totalBk = db.bookings.filter((b) => b.restaurantId === r.id).length;
                    return (
                      <div
                        key={r.id}
                        className="rounded-xl border border-[#E5E7EB] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-display font-bold text-base text-[#1A1A1A]">
                              {r.name}
                            </span>
                            <StatusBadge label={r.status} />
                            <StatusBadge label={owner?.plan || 'Free'} />
                          </div>
                          <div className="text-xs text-[#6B7280] tabular-nums">
                            Owner: {owner?.name} &middot; {r.city} &middot; {r.phone} &middot; Created:{' '}
                            {r.createdAt.slice(0, 10)} &middot; Bookings: {totalBk}
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setViewRest(r)}
                            className="min-h-[40px] px-3 rounded-xl border border-[#E5E7EB] text-xs font-semibold"
                          >
                            View Details
                          </button>
                          {r.status === 'Pending' && (
                            <button
                              type="button"
                              onClick={() => {
                                approveRestaurant(r.id);
                                showToast(`${r.name} approved and is now live!`, 'success');
                              }}
                              className="min-h-[40px] px-4 rounded-xl bg-[#0B7A45] text-white text-xs font-semibold"
                            >
                              Approve
                            </button>
                          )}
                          {r.status !== 'Suspended' ? (
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await confirm({
                                  title: `Suspend ${r.name}?`,
                                  message: 'The restaurant will be hidden from the landing page while existing bookings stay intact.',
                                  confirmLabel: 'Suspend',
                                  variant: 'danger',
                                  inputLabel: 'Suspension Reason',
                                  inputPlaceholder: 'Enter reason...',
                                  inputRequired: true,
                                });
                                if (!res.confirmed || !res.inputValue) return;
                                suspendRestaurant(r.id, res.inputValue);
                                showToast(`${r.name} suspended.`, 'info');
                              }}
                              className="min-h-[40px] px-3 rounded-xl border border-[#F59E0B] text-amber-700 text-xs font-semibold"
                            >
                              Suspend
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                unsuspendRestaurant(r.id);
                                showToast(`${r.name} unsuspended and live.`, 'success');
                              }}
                              className="min-h-[40px] px-3 rounded-xl bg-[#0B7A45] text-white text-xs font-semibold"
                            >
                              Unsuspend
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await confirm({
                                title: `Delete ${r.name}?`,
                                message: 'This permanently deletes the restaurant, its menu, and tables.',
                                confirmLabel: 'Delete',
                                variant: 'danger',
                              });
                              if (!res.confirmed) return;
                              const del = deleteRestaurant(r.id);
                              if (!del.ok) {
                                showToast(del.error || 'Cannot delete.', 'error');
                                return;
                              }
                              showToast('Restaurant deleted.', 'info');
                            }}
                            className="min-h-[40px] px-3 rounded-xl border border-[#DC2626] text-[#DC2626] text-xs font-semibold"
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

          {/* MANAGE CUSTOMERS */}
          {tab === 'customers' && (
            <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-4">
              <h2 className="font-display font-bold text-xl text-[#1A1A1A]">
                Manage Customers ({customers.length})
              </h2>
              {customers.length === 0 ? (
                <EmptyState
                  icon={<Users className="w-6 h-6" />}
                  title="No customers signed up yet"
                  description="Real customer signups will appear here."
                />
              ) : (
                <div className="space-y-3">
                  {customers.map((c) => {
                    const cBookings = db.bookings.filter((b) => b.customerId === c.id);
                    const cSpent = cBookings
                      .filter((b) => b.status === 'Completed')
                      .reduce((s, b) => s + b.total, 0);
                    return (
                      <div
                        key={c.id}
                        className="rounded-xl border border-[#E5E7EB] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm tabular-nums"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[#1A1A1A]">{c.name}</span>
                            <StatusBadge label={c.isBlocked ? 'Blocked' : 'Active'} />
                          </div>
                          <div className="text-xs text-[#6B7280] mt-0.5">
                            {c.phone} &middot; {c.email} &middot; {c.city} &middot; Bookings:{' '}
                            {cBookings.length} &middot; Spent: {formatPKR(cSpent)} &middot; Points:{' '}
                            {c.loyaltyPoints}
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setViewCustId(c.id)}
                            className="min-h-[40px] px-3 rounded-xl border border-[#E5E7EB] text-xs font-semibold"
                          >
                            View
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await confirm({
                                title: `${c.isBlocked ? 'Unblock' : 'Block'} ${c.name}?`,
                                message: c.isBlocked
                                  ? 'Allow this customer to log in again.'
                                  : 'Blocked customers cannot log in to WaitZero.',
                                confirmLabel: c.isBlocked ? 'Unblock' : 'Block',
                                variant: c.isBlocked ? 'primary' : 'danger',
                              });
                              if (!res.confirmed) return;
                              toggleBlockCustomer(c.id);
                              showToast(
                                `Customer ${c.isBlocked ? 'unblocked' : 'blocked'}.`,
                                'info'
                              );
                            }}
                            className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold ${
                              c.isBlocked
                                ? 'bg-[#0B7A45] text-white'
                                : 'border border-[#DC2626] text-[#DC2626]'
                            }`}
                          >
                            {c.isBlocked ? 'Unblock' : 'Block'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ALL BOOKINGS */}
          {tab === 'bookings' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5 space-y-3">
                <h2 className="font-display font-bold text-xl text-[#1A1A1A]">
                  All Bookings ({db.bookings.length})
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {(['All', 'Today', 'Ordered', 'PaymentVerified', 'Confirmed', 'Preparing', 'Served', 'Completed', 'Cancelled', 'NoShow'] as const).map(
                    (f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setBkFilter(f)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                          bkFilter === f
                            ? 'bg-[#0B7A45] text-white'
                            : 'bg-gray-100 text-[#6B7280]'
                        }`}
                      >
                        {f}
                      </button>
                    )
                  )}
                </div>
                <input
                  type="text"
                  value={bkSearch}
                  onChange={(e) => setBkSearch(e.target.value)}
                  placeholder="Search by customer name, phone, booking ID, or restaurant..."
                  className="w-full h-11 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                />
              </div>

              {db.bookings.length === 0 ? (
                <EmptyState
                  icon={<BookOpen className="w-6 h-6" />}
                  title="No bookings yet"
                  description="All platform bookings will appear here."
                />
              ) : (
                <div className="space-y-3">
                  {db.bookings
                    .filter((b) => {
                      if (bkFilter === 'Today') {
                        return b.date === new Date().toISOString().slice(0, 10);
                      }
                      if (bkFilter !== 'All') return b.status === bkFilter;
                      return true;
                    })
                    .filter((b) => {
                      if (!bkSearch.trim()) return true;
                      const q = bkSearch.toLowerCase();
                      const c = db.users.find((u) => u.id === b.customerId);
                      const r = db.restaurants.find((x) => x.id === b.restaurantId);
                      return (
                        b.id.toLowerCase().includes(q) ||
                        (c?.name.toLowerCase().includes(q) ?? false) ||
                        (c?.phone.includes(q) ?? false) ||
                        (r?.name.toLowerCase().includes(q) ?? false)
                      );
                    })
                    .map((b) => {
                      const c = db.users.find((u) => u.id === b.customerId);
                      const r = db.restaurants.find((x) => x.id === b.restaurantId);
                      return (
                        <div
                          key={b.id}
                          onClick={() => setInspectBooking(b)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') setInspectBooking(b);
                          }}
                          className="bg-white rounded-2xl border border-[#E5E7EB] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer hover:border-[#0B7A45]"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono-num font-bold text-sm text-[#0B7A45]">
                                {b.id}
                              </span>
                              <span className="font-bold text-sm text-[#1A1A1A]">{r?.name}</span>
                              <span className="text-xs text-[#6B7280]">&middot; {c?.name}</span>
                            </div>
                            <div className="text-xs text-[#6B7280] tabular-nums mt-0.5">
                              {b.date} at {b.time} &middot; Total {formatPKR(b.total)} &middot;
                              Advance {formatPKR(b.advancePaid)}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <StatusBadge label={b.geminiStatus} />
                            <StatusBadge label={b.status} />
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
            <div className="space-y-4">
              <div className="bg-[#E8F5EE] rounded-2xl border border-[#0B7A45]/20 p-5 flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-[#065F36]">Total Advance Collected</div>
                  <div className="font-display font-extrabold text-2xl text-[#0B7A45] tabular-nums">
                    {formatPKR(advanceCollected)}
                  </div>
                </div>
                <div className="flex gap-2">
                  <select
                    value={payMethodFilter}
                    onChange={(e) =>
                      setPayMethodFilter(e.target.value as 'All' | 'Easypaisa' | 'JazzCash')
                    }
                    className="h-10 px-3 rounded-xl border border-[#E5E7EB] text-xs bg-white"
                  >
                    <option value="All">All Methods</option>
                    <option value="Easypaisa">Easypaisa</option>
                    <option value="JazzCash">JazzCash</option>
                  </select>
                  <select
                    value={payStatusFilter}
                    onChange={(e) =>
                      setPayStatusFilter(
                        e.target.value as 'All' | 'Verified' | 'Failed' | 'Pending'
                      )
                    }
                    className="h-10 px-3 rounded-xl border border-[#E5E7EB] text-xs bg-white"
                  >
                    <option value="All">All Gemini Status</option>
                    <option value="Verified">Verified</option>
                    <option value="Failed">Failed</option>
                    <option value="Pending">Pending</option>
                  </select>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5 overflow-x-auto">
                {db.bookings.length === 0 ? (
                  <EmptyState
                    icon={<CreditCard className="w-6 h-6" />}
                    title="No payment records yet"
                    description="Customer advance payments will show here."
                  />
                ) : (
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#6B7280]">
                      <tr>
                        <th className="py-3 px-3">Date</th>
                        <th className="py-3 px-3">Booking</th>
                        <th className="py-3 px-3">Customer</th>
                        <th className="py-3 px-3">Restaurant</th>
                        <th className="py-3 px-3">Method</th>
                        <th className="py-3 px-3">TID</th>
                        <th className="py-3 px-3">Amount</th>
                        <th className="py-3 px-3">Gemini</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB] tabular-nums">
                      {db.bookings
                        .filter((b) =>
                          payMethodFilter === 'All' ? true : b.paymentMethod === payMethodFilter
                        )
                        .filter((b) =>
                          payStatusFilter === 'All' ? true : b.geminiStatus === payStatusFilter
                        )
                        .map((b) => {
                          const c = db.users.find((u) => u.id === b.customerId);
                          const r = db.restaurants.find((x) => x.id === b.restaurantId);
                          return (
                            <tr key={b.id}>
                              <td className="py-3 px-3">{b.date}</td>
                              <td className="py-3 px-3 font-mono-num font-bold">{b.id}</td>
                              <td className="py-3 px-3">{c?.name}</td>
                              <td className="py-3 px-3">{r?.name}</td>
                              <td className="py-3 px-3">{b.paymentMethod}</td>
                              <td className="py-3 px-3 font-mono-num">{b.transactionId}</td>
                              <td className="py-3 px-3 font-semibold">{formatPKR(b.advancePaid)}</td>
                              <td className="py-3 px-3">
                                <StatusBadge label={b.geminiStatus} />
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* WHATSAPP HEALTH */}
          {tab === 'whatsapp' && (
            <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-4">
              <h2 className="font-display font-bold text-xl text-[#1A1A1A]">
                WhatsApp API Health
              </h2>
              {db.restaurants.length === 0 ? (
                <p className="text-sm text-[#6B7280]">No restaurants registered yet.</p>
              ) : (
                <div className="space-y-3">
                  {db.restaurants.map((r) => {
                    const wa = db.whatsappSettings.find((w) => w.restaurantId === r.id);
                    return (
                      <div
                        key={r.id}
                        className="rounded-xl border border-[#E5E7EB] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <div className="font-bold text-sm text-[#1A1A1A]">{r.name}</div>
                          <div className="text-xs text-[#6B7280] mt-0.5">
                            Provider: {wa?.provider || 'Not configured'} &middot; Business Phone:{' '}
                            {wa?.businessPhone || '—'} &middot; Messages Sent:{' '}
                            {wa?.messagesSentCount || 0}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {!wa?.isConnected && (
                            <span className="inline-flex items-center gap-1 text-xs text-amber-700 font-medium">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              Using WaitZero Demo
                            </span>
                          )}
                          <StatusBadge label={wa?.isConnected ? 'Connected' : 'Not Connected'} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* PRICING CONTROL */}
          {tab === 'pricing' && (
            <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-5">
              <h2 className="font-display font-bold text-xl text-[#1A1A1A]">Pricing Control</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">
                    Free Plan Price (PKR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editFreePrice}
                    onChange={(e) => setEditFreePrice(e.target.value)}
                    className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">
                    Pro Plan Price (PKR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editProPrice}
                    onChange={(e) => setEditProPrice(e.target.value)}
                    className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">
                    Pro Plan Status
                  </label>
                  <select
                    value={editProStatus}
                    onChange={(e) => setEditProStatus(e.target.value as 'Coming Soon' | 'Live')}
                    className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm bg-white"
                  >
                    <option value="Coming Soon">Coming Soon</option>
                    <option value="Live">Live</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">
                    Commission % (0&ndash;20)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={editComm}
                    onChange={(e) => setEditComm(e.target.value)}
                    className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  updateAdminSettings({
                    freePrice: Math.max(0, Number(editFreePrice) || 0),
                    proPrice: Math.max(0, Number(editProPrice) || 4999),
                    proStatus: editProStatus,
                    commissionPercent: Math.min(20, Math.max(0, Number(editComm) || 0)),
                  });
                  showToast('Pricing updated', 'success');
                }}
                className="min-h-[48px] px-6 rounded-xl bg-[#0B7A45] text-white text-sm font-semibold"
              >
                Save Pricing Changes
              </button>
            </div>
          )}

          {/* ANNOUNCEMENTS */}
          {tab === 'announcements' && (
            <div className="space-y-5">
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-4">
                <h2 className="font-display font-bold text-xl text-[#1A1A1A]">
                  Add Announcement
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                    placeholder="Title"
                    className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                  />
                  <select
                    value={annShowOn}
                    onChange={(e) =>
                      setAnnShowOn(
                        e.target.value as 'Landing Page' | 'Customer Dashboard' | 'Both'
                      )
                    }
                    className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm bg-white"
                  >
                    <option value="Landing Page">Landing Page</option>
                    <option value="Customer Dashboard">Customer Dashboard</option>
                    <option value="Both">Both</option>
                  </select>
                  <input
                    type="date"
                    value={annStart}
                    onChange={(e) => setAnnStart(e.target.value)}
                    className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                  />
                  <input
                    type="date"
                    value={annEnd}
                    onChange={(e) => setAnnEnd(e.target.value)}
                    className="h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                  />
                </div>
                <textarea
                  rows={2}
                  value={annMsg}
                  onChange={(e) => setAnnMsg(e.target.value)}
                  placeholder="Announcement message..."
                  className="w-full p-3.5 rounded-xl border border-[#E5E7EB] text-sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!annTitle.trim() || !annMsg.trim()) {
                      showToast('Enter announcement title and message.', 'error');
                      return;
                    }
                    addAnnouncement({
                      title: annTitle.trim(),
                      message: annMsg.trim(),
                      showOn: annShowOn,
                      startDate: annStart,
                      endDate: annEnd,
                      isActive: true,
                    });
                    setAnnTitle('');
                    setAnnMsg('');
                    showToast('Announcement published!', 'success');
                  }}
                  className="min-h-[48px] px-6 rounded-xl bg-[#0B7A45] text-white text-sm font-semibold"
                >
                  Publish Announcement
                </button>
              </div>

              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-3">
                <h3 className="font-display font-bold text-lg text-[#1A1A1A]">
                  Announcements ({db.announcements.length})
                </h3>
                {db.announcements.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-xl border border-[#E5E7EB] p-4 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-[#1A1A1A]">{a.title}</span>
                        <StatusBadge
                          label={a.isActive ? 'Active' : 'Inactive'}
                          tone={a.isActive ? 'green' : 'grey'}
                        />
                      </div>
                      <p className="text-xs text-[#6B7280] mt-0.5">
                        {a.message} &middot; Show on: {a.showOn}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => updateAnnouncement(a.id, { isActive: !a.isActive })}
                        className="px-3 py-1.5 rounded-lg border border-[#E5E7EB] text-xs font-semibold"
                      >
                        {a.isActive ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteAnnouncement(a.id)}
                        className="p-2 rounded-lg text-[#DC2626]"
                        aria-label="Delete announcement"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* AUDIT LOG */}
          {tab === 'audit' && (
            <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-4">
              <h2 className="font-display font-bold text-xl text-[#1A1A1A]">
                Audit Log ({db.auditLogs.length})
              </h2>
              {db.auditLogs.length === 0 ? (
                <p className="text-sm text-[#6B7280]">No audit log entries yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#6B7280]">
                      <tr>
                        <th className="py-3 px-4">Time</th>
                        <th className="py-3 px-4">Admin Name</th>
                        <th className="py-3 px-4">Action</th>
                        <th className="py-3 px-4">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB]">
                      {db.auditLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="py-3 px-4 tabular-nums">
                            {new Date(log.time).toLocaleString()}
                          </td>
                          <td className="py-3 px-4 font-semibold">{log.adminName}</td>
                          <td className="py-3 px-4 font-semibold text-[#0B7A45]">{log.action}</td>
                          <td className="py-3 px-4 text-[#6B7280]">{log.details}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ADMIN SETTINGS (SUPPORT EMAIL EDITABLE HERE) */}
          {tab === 'settings' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-4">
                <h2 className="font-display font-bold text-xl text-[#1A1A1A]">
                  Platform Settings
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">
                      Platform Name
                    </label>
                    <input
                      type="text"
                      value={cfgPlatName}
                      onChange={(e) => setCfgPlatName(e.target.value)}
                      className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">
                      Commission % (0&ndash;20)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      value={cfgComm}
                      onChange={(e) => setCfgComm(e.target.value)}
                      className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">
                    Support Email *
                  </label>
                  <input
                    type="email"
                    value={cfgSupEmail}
                    onChange={(e) => setCfgSupEmail(e.target.value)}
                    placeholder="yourname@gmail.com"
                    required
                    className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                  />
                  <p className="text-xs text-[#6B7280] mt-1">
                    This email is shown in the footer, contact page, and support page. Change it whenever you want, no domain purchase needed.
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">
                    Support WhatsApp
                  </label>
                  <input
                    type="tel"
                    value={cfgSupWa}
                    onChange={(e) => setCfgSupWa(e.target.value)}
                    placeholder="0300-1234567"
                    className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (validateEmail(cfgSupEmail)) {
                      showToast('Enter a valid Support Email.', 'error');
                      return;
                    }
                    if (cfgSupWa.trim() && validatePakPhone(cfgSupWa)) {
                      showToast('Enter a valid Pakistani WhatsApp number.', 'error');
                      return;
                    }
                    updateAdminSettings({
                      platformName: cfgPlatName.trim() || 'WaitZero',
                      supportEmail: cfgSupEmail.trim(),
                      supportWhatsApp: cfgSupWa.trim(),
                      commissionPercent: Math.min(20, Math.max(0, Number(cfgComm) || 5)),
                    });
                    showToast('Settings saved - Updated everywhere', 'success');
                  }}
                  className="min-h-[48px] px-6 rounded-xl bg-[#0B7A45] text-white text-sm font-semibold"
                >
                  Save Settings
                </button>
              </div>

              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-3">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-[#0B7A45]" />
                  <h3 className="font-display font-bold text-lg text-[#1A1A1A]">
                    Super Admin Authentication
                  </h3>
                </div>
                <p className="text-sm text-[#6B7280]">
                  Signed in as <strong className="text-[#1A1A1A]">{currentUser.email}</strong> via Firebase Google Sign-In. Account passwords and multi-factor security are managed directly by Google.
                </p>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* View Restaurant Modal */}
      {viewRest && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 max-w-lg w-full space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-[#1A1A1A]">{viewRest.name}</h3>
              <StatusBadge label={viewRest.status} />
            </div>
            <div className="text-xs text-[#6B7280] space-y-1">
              <div>Address: {viewRest.address}, {viewRest.city}</div>
              <div>Cuisines: {viewRest.cuisine.join(', ')}</div>
              <div>Hours: {viewRest.openingHours}</div>
              <div>Easypaisa: {viewRest.easypaisaNumber} &middot; JazzCash: {viewRest.jazzcashNumber}</div>
              <div>Menu Dishes: {db.menus.filter((m) => m.restaurantId === viewRest.id).length}</div>
              <div>Tables: {db.tables.filter((t) => t.restaurantId === viewRest.id).length}</div>
            </div>
            <button
              type="button"
              onClick={() => setViewRest(null)}
              className="min-h-[44px] w-full rounded-xl bg-[#0B7A45] text-white text-sm font-semibold"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* View Customer Modal */}
      {viewCustId && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 max-w-lg w-full space-y-4 max-h-[85vh] overflow-y-auto">
            <h3 className="font-display font-bold text-lg text-[#1A1A1A]">
              Customer Bookings ({db.bookings.filter((b) => b.customerId === viewCustId).length})
            </h3>
            <div className="space-y-2 text-xs">
              {db.bookings
                .filter((b) => b.customerId === viewCustId)
                .map((b) => (
                  <div key={b.id} className="border border-[#E5E7EB] rounded-xl p-3 flex justify-between">
                    <span>
                      <strong>{b.id}</strong> &middot; {b.date} &middot; {formatPKR(b.total)}
                    </span>
                    <StatusBadge label={b.status} />
                  </div>
                ))}
            </div>
            <button
              type="button"
              onClick={() => setViewCustId(null)}
              className="min-h-[44px] w-full rounded-xl bg-[#0B7A45] text-white text-sm font-semibold"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Inspect Booking Modal */}
      {inspectBooking && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 max-w-xl w-full space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-[#1A1A1A]">
                Booking {inspectBooking.id}
              </h3>
              <StatusBadge label={inspectBooking.status} />
            </div>
            <div className="text-xs text-[#6B7280]">
              Gemini: {inspectBooking.geminiStatus} ({inspectBooking.geminiConfidence}%) &middot; TID:{' '}
              {inspectBooking.transactionId}
            </div>
            {inspectBooking.screenshotUrl && (
              <img
                src={inspectBooking.screenshotUrl}
                alt="Payment proof"
                className="max-h-56 mx-auto rounded-xl border border-[#E5E7EB] object-contain"
              />
            )}
            <WhatsAppPanel
              restaurantName={
                db.restaurants.find((r) => r.id === inspectBooking.restaurantId)?.name || 'Restaurant'
              }
              customerName={
                db.users.find((u) => u.id === inspectBooking.customerId)?.name || 'Customer'
              }
              messages={inspectBooking.whatsappLog}
            />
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

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E5E7EB] grid grid-cols-5 h-16">
        {(
          [
            { id: 'dashboard', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
            {
              id: 'restaurants',
              label: 'Rest.',
              icon: <Store className="w-4 h-4" />,
              badge: pendingRestaurantsCount,
            },
            { id: 'bookings', label: 'Bookings', icon: <BookOpen className="w-4 h-4" /> },
            { id: 'pricing', label: 'Pricing', icon: <DollarSign className="w-4 h-4" /> },
            { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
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
              <span className="absolute top-1.5 right-3 w-4 h-4 rounded-full bg-[#F59E0B] text-white text-[9px] flex items-center justify-center">
                {item.badge}
              </span>
            )}
          </button>
        ))}
      </nav>
    </div>
  );
};
