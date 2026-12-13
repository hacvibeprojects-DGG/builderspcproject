import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Store,
  User as UserIcon,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import {
  getPasswordStrength,
  PAKISTAN_CITIES,
  validateEmail,
  validateFullName,
  validatePakPhone,
  validatePassword,
} from '../utils/validators';

interface AuthPagesProps {
  mode: 'login' | 'signup';
  initialRole?: 'customer' | 'restaurant';
  navigate: (hash: string) => void;
}

function GoogleIcon() {
  return (
    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export const AuthPage: React.FC<AuthPagesProps> = ({ mode, initialRole, navigate }) => {
  const {
    currentUser,
    firebaseUser,
    authReady,
    needsProfileSetup,
    signInWithGoogle,
    completeGoogleSignup,
    signupWithEmail,
    loginWithEmail,
    resetPassword,
    logout,
  } = useStore();
  const { showToast } = useToast();

  const [role, setRole] = useState<'customer' | 'restaurant'>(initialRole || 'customer');
  const [authMethod, setAuthMethod] = useState<'email' | 'google'>('email');

  // Shared / Signup fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState<string>(PAKISTAN_CITIES[0]);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [authError, setAuthError] = useState('');

  // Forgot Password state
  const [forgotMode, setForgotMode] = useState(false);
  const [resetSentMsg, setResetSentMsg] = useState('');

  useEffect(() => {
    if (initialRole) setRole(initialRole);
  }, [initialRole]);

  useEffect(() => {
    if (firebaseUser?.displayName && !name.trim()) {
      setName(firebaseUser.displayName);
    }
  }, [firebaseUser?.displayName]);

  useEffect(() => {
    if (currentUser) {
      if (currentUser.role === 'customer') navigate('#/customer');
      else if (currentUser.role === 'restaurant') navigate('#/restaurant');
      else navigate('#/ad-bs');
    }
  }, [currentUser, navigate]);

  const nameErr = validateFullName(name);
  const emailErr = validateEmail(email);
  const phoneErr = validatePakPhone(phone);
  const passwordErr = validatePassword(password);
  const confirmErr =
    confirmPassword && confirmPassword !== password
      ? 'Passwords do not match.'
      : !confirmPassword
      ? 'Please confirm your password.'
      : null;
  const strength = getPasswordStrength(password);

  const isGoogleProfileValid = !nameErr && !phoneErr && Boolean(city) && termsAccepted;
  const isEmailSignupValid =
    !nameErr &&
    !emailErr &&
    !phoneErr &&
    !passwordErr &&
    !confirmErr &&
    Boolean(city) &&
    termsAccepted;

  const routeSignedInUser = (uRole: 'customer' | 'restaurant' | 'admin') => {
    if (uRole === 'restaurant') navigate('#/restaurant');
    else if (uRole === 'admin') navigate('#/ad-bs');
    else navigate('#/customer');
  };

  const handleGoogleLogin = async () => {
    setAuthError('');
    setSubmitting(true);
    try {
      const res = await signInWithGoogle();
      if (!res.ok) {
        setAuthError(res.error || 'Could not sign in with Google.');
        return;
      }
      if (res.needsProfile) {
        showToast('Google verified! Complete your WaitZero profile below.', 'info');
        return;
      }
      if (res.user) {
        showToast(`Welcome back, ${res.user.name}!`, 'success');
        routeSignedInUser(res.user.role);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const eErr = validateEmail(email);
    if (eErr) {
      setAuthError(eErr);
      return;
    }
    if (!password) {
      setAuthError('Please enter your password.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await loginWithEmail(email, password);
      if (!res.ok) {
        setAuthError(res.error || 'Invalid email or password.');
        return;
      }
      if (res.needsProfile) {
        showToast('Signed in! Finish completing your WaitZero profile.', 'info');
        return;
      }
      if (res.user) {
        showToast(`Welcome back, ${res.user.name}!`, 'success');
        routeSignedInUser(res.user.role);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setResetSentMsg('');
    const eErr = validateEmail(email);
    if (eErr) {
      setAuthError(eErr);
      return;
    }
    setSubmitting(true);
    try {
      const res = await resetPassword(email);
      if (!res.ok) {
        setAuthError(res.error || 'Could not send reset email.');
        return;
      }
      setResetSentMsg(
        `Password reset link sent to ${email.trim()}. Check your inbox (and spam folder).`
      );
      showToast('Password reset link sent!', 'success');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');

    const useGoogleFlow = Boolean(firebaseUser) || authMethod === 'google';

    if (useGoogleFlow) {
      setTouched({ name: true, phone: true, terms: true });
      if (!isGoogleProfileValid) return;

      setSubmitting(true);
      try {
        let needsCompletion = Boolean(firebaseUser);
        if (!firebaseUser) {
          const gRes = await signInWithGoogle();
          if (!gRes.ok) {
            setAuthError(gRes.error || 'Google verification failed.');
            return;
          }
          if (!gRes.needsProfile && gRes.user) {
            showToast(`Signed in to existing account (${gRes.user.name}).`, 'success');
            routeSignedInUser(gRes.user.role);
            return;
          }
          needsCompletion = true;
        }

        if (needsCompletion) {
          const res = await completeGoogleSignup({ name, phone, role, city });
          if (!res.ok) {
            setAuthError(res.error || 'Could not save your profile.');
            showToast(res.error || 'Could not save your profile.', 'error');
            return;
          }
          showToast('Account created successfully!', 'success');
          navigate(role === 'restaurant' ? '#/restaurant' : '#/customer');
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Email & Password Signup Flow
    setTouched({
      name: true,
      email: true,
      phone: true,
      password: true,
      confirmPassword: true,
      terms: true,
    });
    if (!isEmailSignupValid) return;

    setSubmitting(true);
    try {
      const res = await signupWithEmail({
        name,
        email,
        password,
        phone,
        role,
        city,
      });
      if (!res.ok) {
        setAuthError(res.error || 'Could not create your account.');
        showToast(res.error || 'Could not create your account.', 'error');
        return;
      }
      showToast('Account created successfully! Verification email sent.', 'success');
      navigate(role === 'restaurant' ? '#/restaurant' : '#/customer');
    } finally {
      setSubmitting(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-[calc(100vh-140px)] bg-[#F9FAFB] flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm font-medium text-[#6B7280]">
          <Loader2 className="w-5 h-5 animate-spin text-[#0B7A45]" />
          Checking WaitZero session...
        </div>
      </div>
    );
  }

  // LOGIN VIEW
  if (mode === 'login' && !needsProfileSetup) {
    return (
      <div className="min-h-[calc(100vh-140px)] bg-[#F9FAFB] py-10 px-4 flex items-center justify-center">
        <div className="max-w-md w-full bg-white rounded-2xl border border-[#E5E7EB] p-6 sm:p-8 shadow-xs space-y-5">
          <div>
            <h1 className="font-display font-bold text-2xl text-[#1A1A1A]">
              {forgotMode ? 'Reset Your Password' : 'Login to WaitZero'}
            </h1>
            <p className="text-sm text-[#6B7280] mt-1">
              {forgotMode
                ? 'Enter your registered email and we will send you a Firebase password reset link.'
                : 'Sign in with Google or your email and password to access your dashboard.'}
            </p>
          </div>

          {authError && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-[#DC2626] font-medium">
              {authError}
            </div>
          )}

          {resetSentMsg && (
            <div className="p-3.5 rounded-xl bg-[#E8F5EE] border border-[#0B7A45]/25 text-sm text-[#065F36] font-medium">
              {resetSentMsg}
            </div>
          )}

          {forgotMode ? (
            <form onSubmit={handleForgotSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                    className="w-full h-12 pl-10 pr-4 rounded-xl border border-[#E5E7EB] text-sm focus:outline-none focus:border-[#0B7A45]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="min-h-[48px] w-full rounded-xl bg-[#0B7A45] hover:bg-[#065F36] text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Send Reset Link
              </button>

              <button
                type="button"
                onClick={() => {
                  setForgotMode(false);
                  setAuthError('');
                  setResetSentMsg('');
                }}
                className="w-full text-sm font-semibold text-[#0B7A45] hover:underline"
              >
                Back to Login
              </button>
            </form>
          ) : (
            <>
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={submitting}
                className="min-h-[50px] w-full rounded-xl border border-[#E5E7EB] bg-white hover:bg-gray-50 text-[#1A1A1A] font-semibold text-sm flex items-center justify-center gap-3 transition-colors shadow-xs disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="w-5 h-5 animate-spin text-[#0B7A45]" />
                ) : (
                  <GoogleIcon />
                )}
                Continue with Google
              </button>

              <div className="relative flex items-center py-1">
                <div className="grow border-t border-[#E5E7EB]" />
                <span className="shrink mx-3 text-xs font-medium text-[#6B7280]">
                  or sign in with email
                </span>
                <div className="grow border-t border-[#E5E7EB]" />
              </div>

              <form onSubmit={handleEmailLoginSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      autoComplete="email"
                      required
                      className="w-full h-12 pl-10 pr-4 rounded-xl border border-[#E5E7EB] text-sm focus:outline-none focus:border-[#0B7A45]"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-sm font-medium text-[#1A1A1A]">Password</label>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotMode(true);
                        setAuthError('');
                        setResetSentMsg('');
                      }}
                      className="text-xs font-semibold text-[#0B7A45] hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      autoComplete="current-password"
                      required
                      className="w-full h-12 pl-10 pr-11 rounded-xl border border-[#E5E7EB] text-sm focus:outline-none focus:border-[#0B7A45]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#1A1A1A]"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[50px] w-full rounded-xl bg-[#0B7A45] hover:bg-[#065F36] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  Sign In with Email
                </button>
              </form>

              <div className="rounded-xl bg-[#E8F5EE] p-3.5 flex items-start gap-2.5 text-xs text-[#065F36]">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[#0B7A45]" />
                <span>
                  Secured by Firebase Authentication. Use Google Sign-In or your email &amp; password anytime.
                </span>
              </div>
            </>
          )}

          <p className="text-center text-sm text-[#6B7280]">
            New to WaitZero?{' '}
            <button
              type="button"
              onClick={() => navigate('#/signup')}
              className="text-[#0B7A45] font-semibold hover:underline"
            >
              Create free account
            </button>
          </p>
        </div>
      </div>
    );
  }

  // SIGNUP / PROFILE COMPLETION VIEW
  return (
    <div className="min-h-[calc(100vh-140px)] bg-[#F9FAFB] py-10 px-4">
      <div className="max-w-3xl mx-auto bg-white rounded-2xl border border-[#E5E7EB] p-6 sm:p-8 shadow-xs">
        <div className="mb-6">
          <h1 className="font-display font-bold text-2xl sm:text-[28px] text-[#1A1A1A]">
            {needsProfileSetup ? 'Finish Setting Up Your Account' : 'Create Your Free WaitZero Account'}
          </h1>
          <p className="text-sm text-[#6B7280] mt-1">
            Step A: Choose Customer or Restaurant &middot; Step B: Sign up via Email/Password or Google
          </p>
        </div>

        {firebaseUser && (
          <div className="mb-6 rounded-xl bg-[#E8F5EE] border border-[#0B7A45]/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm text-[#065F36]">
              <CheckCircle2 className="w-5 h-5 text-[#0B7A45] shrink-0" />
              <span>
                Signed in as <strong>{firebaseUser.email}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="text-xs font-semibold text-[#0B7A45] hover:underline self-start sm:self-auto"
            >
              Use another account
            </button>
          </div>
        )}

        {authError && (
          <div className="mb-6 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-[#DC2626] font-medium">
            {authError}
          </div>
        )}

        {/* Step A: Choose Account Type */}
        <div className="mb-8">
          <div className="text-sm font-semibold text-[#1A1A1A] mb-3">
            Step A &mdash; Choose Account Type
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => setRole('customer')}
              className={`text-left rounded-2xl p-5 border-2 transition-colors relative ${
                role === 'customer'
                  ? 'border-[#0B7A45] bg-[#E8F5EE]/50'
                  : 'border-[#E5E7EB] bg-white hover:border-[#0B7A45]/40'
              }`}
            >
              {role === 'customer' && (
                <span className="absolute top-4 right-4 w-6 h-6 rounded-full bg-[#0B7A45] text-white flex items-center justify-center">
                  <Check className="w-4 h-4" />
                </span>
              )}
              <div className="w-10 h-10 rounded-xl bg-[#E8F5EE] text-[#0B7A45] flex items-center justify-center mb-3">
                <UserIcon className="w-5 h-5" />
              </div>
              <div className="font-display font-bold text-base text-[#1A1A1A] mb-1">
                Customer Account
              </div>
              <p className="text-xs text-[#6B7280] mb-3">
                Book tables, pre-order food, pay advance, no waiting
              </p>
              <ul className="space-y-1 text-xs text-[#1A1A1A]">
                <li>&bull; Pre-order 2 days in advance</li>
                <li>&bull; Instant Gemini payment check</li>
                <li>&bull; Earn loyalty points on every meal</li>
              </ul>
            </button>

            <button
              type="button"
              onClick={() => setRole('restaurant')}
              className={`text-left rounded-2xl p-5 border-2 transition-colors relative ${
                role === 'restaurant'
                  ? 'border-[#0B7A45] bg-[#E8F5EE]/50'
                  : 'border-[#E5E7EB] bg-white hover:border-[#0B7A45]/40'
              }`}
            >
              {role === 'restaurant' && (
                <span className="absolute top-4 right-4 w-6 h-6 rounded-full bg-[#0B7A45] text-white flex items-center justify-center">
                  <Check className="w-4 h-4" />
                </span>
              )}
              <div className="w-10 h-10 rounded-xl bg-[#E8F5EE] text-[#0B7A45] flex items-center justify-center mb-3">
                <Store className="w-5 h-5" />
              </div>
              <div className="font-display font-bold text-base text-[#1A1A1A] mb-1">
                Restaurant Account
              </div>
              <p className="text-xs text-[#6B7280] mb-3">
                Get confirmed bookings, reduce no-shows, collect advance payments
              </p>
              <ul className="space-y-1 text-xs text-[#1A1A1A]">
                <li>&bull; 50% Easypaisa/JazzCash advance upfront</li>
                <li>&bull; Kitchen queue &amp; Gemini prep timer</li>
                <li>&bull; Connect Google Maps &amp; WhatsApp API</li>
              </ul>
            </button>
          </div>
        </div>

        {/* Step B: Choose Sign-Up Method + Form */}
        <form onSubmit={handleSignupSubmit} className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-sm font-semibold text-[#1A1A1A]">
              Step B &mdash; Account Details
            </div>

            {!firebaseUser && (
              <div className="grid grid-cols-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-1 gap-1 sm:w-auto">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMethod('email');
                    setAuthError('');
                  }}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                    authMethod === 'email'
                      ? 'bg-white text-[#0B7A45] shadow-xs border border-[#E5E7EB]'
                      : 'text-[#6B7280] hover:text-[#1A1A1A]'
                  }`}
                >
                  <Mail className="w-3.5 h-3.5" />
                  Email &amp; Password
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMethod('google');
                    setAuthError('');
                  }}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                    authMethod === 'google'
                      ? 'bg-white text-[#0B7A45] shadow-xs border border-[#E5E7EB]'
                      : 'text-[#6B7280] hover:text-[#1A1A1A]'
                  }`}
                >
                  <GoogleIcon />
                  Google Account
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">Full Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, name: true }))}
                placeholder="e.g. Ayesha Khan"
                className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm focus:outline-none focus:border-[#0B7A45]"
              />
              {touched.name && nameErr && (
                <p className="text-xs text-[#DC2626] mt-1">{nameErr}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">
                Pakistani Phone (03xx-xxxxxxx)
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, phone: true }))}
                placeholder="0300-1234567"
                className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm focus:outline-none focus:border-[#0B7A45] tabular-nums"
              />
              {touched.phone && phoneErr && (
                <p className="text-xs text-[#DC2626] mt-1">{phoneErr}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">City</label>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm bg-white focus:outline-none focus:border-[#0B7A45]"
              >
                {PAKISTAN_CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!firebaseUser && authMethod === 'email' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
              <div>
                <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                  placeholder="you@example.com"
                  autoComplete="email"
                  className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm focus:outline-none focus:border-[#0B7A45]"
                />
                {touched.email && emailErr && (
                  <p className="text-xs text-[#DC2626] mt-1">{emailErr}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                    placeholder="Min 8 chars + 1 number"
                    autoComplete="new-password"
                    className="w-full h-12 pl-4 pr-10 rounded-xl border border-[#E5E7EB] text-sm focus:outline-none focus:border-[#0B7A45]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#1A1A1A]"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {password && (
                  <div className="flex items-center gap-2 mt-1">
                    <span
                      className={`text-[11px] font-semibold ${
                        strength === 'Strong'
                          ? 'text-[#0B7A45]'
                          : strength === 'Medium'
                          ? 'text-amber-600'
                          : 'text-[#DC2626]'
                      }`}
                    >
                      Strength: {strength}
                    </span>
                  </div>
                )}
                {touched.password && passwordErr && (
                  <p className="text-xs text-[#DC2626] mt-1">{passwordErr}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">
                  Confirm Password
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  onBlur={() => setTouched((t) => ({ ...t, confirmPassword: true }))}
                  placeholder="Re-enter password"
                  autoComplete="new-password"
                  className="w-full h-12 px-4 rounded-xl border border-[#E5E7EB] text-sm focus:outline-none focus:border-[#0B7A45]"
                />
                {touched.confirmPassword && confirmErr && (
                  <p className="text-xs text-[#DC2626] mt-1">{confirmErr}</p>
                )}
              </div>
            </div>
          )}

          <label className="flex items-start gap-2.5 text-sm text-[#1A1A1A] cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={termsAccepted}
              onChange={(e) => setTermsAccepted(e.target.checked)}
              className="w-4 h-4 mt-0.5 accent-[#0B7A45] rounded"
            />
            <span>I agree to WaitZero Terms and Privacy Policy</span>
          </label>

          <button
            type="submit"
            disabled={
              submitting ||
              (Boolean(firebaseUser) || authMethod === 'google'
                ? !isGoogleProfileValid
                : !isEmailSignupValid)
            }
            className="min-h-[52px] w-full rounded-xl bg-[#0B7A45] hover:bg-[#065F36] disabled:bg-gray-300 disabled:text-gray-500 text-white font-semibold text-base flex items-center justify-center gap-3 transition-colors"
          >
            {submitting ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : !firebaseUser && authMethod === 'google' ? (
              <GoogleIcon />
            ) : !firebaseUser && authMethod === 'email' ? (
              <Mail className="w-5 h-5" />
            ) : null}
            {firebaseUser
              ? 'Complete Account Setup'
              : authMethod === 'google'
              ? 'Sign Up & Verify with Google'
              : 'Create Account with Email'}
          </button>
        </form>

        {!firebaseUser && (
          <p className="text-center text-sm text-[#6B7280] mt-6">
            Already have an account?{' '}
            <button
              type="button"
              onClick={() => navigate('#/login')}
              className="text-[#0B7A45] font-semibold hover:underline"
            >
              Login
            </button>
          </p>
        )}
      </div>
    </div>
  );
};
