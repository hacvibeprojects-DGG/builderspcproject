import React, { useState } from 'react';
import { Menu, X, LogOut, LayoutDashboard } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';

interface NavbarProps {
  currentRoute: string;
  navigate: (hash: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ currentRoute, navigate }) => {
  const { currentUser, db, logout } = useStore();
  const { showToast } = useToast();
  const [mobileOpen, setMobileOpen] = useState(false);

  const platformName = db.adminSettings.platformName || 'WaitZero';

  const getDashboardRoute = () => {
    if (!currentUser) return '#/login';
    if (currentUser.role === 'restaurant') return '#/restaurant';
    if (currentUser.role === 'admin') return '#/ad-bs';
    return '#/customer';
  };

  const handleHowItWorks = () => {
    setMobileOpen(false);
    if (currentRoute !== '#/') {
      navigate('#/');
      setTimeout(() => {
        document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' });
      }, 120);
    } else {
      document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleNav = (hash: string) => {
    setMobileOpen(false);
    navigate(hash);
  };

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    showToast('Logged out successfully.', 'info');
    navigate('#/');
  };

  const roleLabel =
    currentUser?.role === 'restaurant'
      ? 'Restaurant'
      : currentUser?.role === 'admin'
      ? 'Admin'
      : 'Customer';

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#E5E7EB]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Brand Wordmark */}
        <a
          href="#/"
          onClick={(e) => {
            e.preventDefault();
            handleNav('#/');
          }}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A45] rounded-lg"
        >
          <span className="w-9 h-9 rounded-full bg-[#0B7A45] text-white font-display font-extrabold text-base flex items-center justify-center shrink-0">
            W
          </span>
          <span className="font-display font-bold text-xl tracking-tight text-[#1A1A1A]">
            {platformName}
          </span>
        </a>

        {/* Zone 2: Desktop Navigation Links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#6B7280]">
          <button
            type="button"
            onClick={() => handleNav('#/restaurants')}
            className={`hover:text-[#0B7A45] transition-colors whitespace-nowrap shrink-0 py-1 ${
              currentRoute === '#/restaurants' ? 'text-[#0B7A45] font-semibold' : ''
            }`}
          >
            Restaurants
          </button>
          <button
            type="button"
            onClick={handleHowItWorks}
            className="hover:text-[#0B7A45] transition-colors whitespace-nowrap shrink-0 py-1"
          >
            How It Works
          </button>
          <button
            type="button"
            onClick={() => handleNav('#/pricing')}
            className={`hover:text-[#0B7A45] transition-colors whitespace-nowrap shrink-0 py-1 ${
              currentRoute === '#/pricing' ? 'text-[#0B7A45] font-semibold' : ''
            }`}
          >
            Pricing
          </button>
        </nav>

        {/* Zone 3: Desktop Auth / User Actions */}
        <div className="hidden md:flex items-center gap-3 shrink-0">
          {!currentUser ? (
            <>
              <button
                type="button"
                onClick={() => handleNav('#/login')}
                className="px-4 py-2 text-sm font-semibold text-[#1A1A1A] hover:text-[#0B7A45] transition-colors whitespace-nowrap shrink-0"
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => handleNav('#/signup')}
                className="min-h-[44px] px-5 rounded-xl bg-[#0B7A45] hover:bg-[#065F36] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                Sign Up
              </button>
            </>
          ) : (
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2 text-sm text-[#1A1A1A]">
                <span className="font-semibold truncate max-w-[140px]">{currentUser.name}</span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#E8F5EE] text-[#0B7A45] whitespace-nowrap">
                  {roleLabel}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleNav(getDashboardRoute())}
                className="min-h-[42px] px-4 rounded-xl bg-[#0B7A45] hover:bg-[#065F36] text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <LayoutDashboard className="w-4 h-4" />
                Dashboard
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="min-h-[42px] px-3.5 rounded-xl border border-[#E5E7EB] hover:bg-gray-50 text-[#1A1A1A] text-sm font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-4 h-4" />
                Logout
              </button>
            </div>
          )}
        </div>

        {/* Mobile Hamburger */}
        <button
          type="button"
          onClick={() => setMobileOpen((o) => !o)}
          className="md:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-[#E5E7EB] text-[#1A1A1A]"
          aria-label="Toggle menu"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Menu Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#E5E7EB] bg-white px-4 py-4 space-y-3">
          <div className="flex flex-col space-y-1">
            <button
              type="button"
              onClick={() => handleNav('#/restaurants')}
              className="text-left px-3 py-3 rounded-xl text-base font-medium text-[#1A1A1A] hover:bg-[#E8F5EE]"
            >
              Restaurants
            </button>
            <button
              type="button"
              onClick={handleHowItWorks}
              className="text-left px-3 py-3 rounded-xl text-base font-medium text-[#1A1A1A] hover:bg-[#E8F5EE]"
            >
              How It Works
            </button>
            <button
              type="button"
              onClick={() => handleNav('#/pricing')}
              className="text-left px-3 py-3 rounded-xl text-base font-medium text-[#1A1A1A] hover:bg-[#E8F5EE]"
            >
              Pricing
            </button>
          </div>

          <div className="pt-3 border-t border-[#E5E7EB] flex flex-col gap-2.5">
            {!currentUser ? (
              <>
                <button
                  type="button"
                  onClick={() => handleNav('#/login')}
                  className="min-h-[48px] w-full rounded-xl border border-[#0B7A45] text-[#0B7A45] font-semibold text-sm"
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('#/signup')}
                  className="min-h-[48px] w-full rounded-xl bg-[#0B7A45] text-white font-semibold text-sm"
                >
                  Create Free Account
                </button>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between px-2 py-1">
                  <span className="font-semibold text-sm text-[#1A1A1A]">{currentUser.name}</span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#E8F5EE] text-[#0B7A45]">
                    {roleLabel}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleNav(getDashboardRoute())}
                  className="min-h-[48px] w-full rounded-xl bg-[#0B7A45] text-white font-semibold text-sm flex items-center justify-center gap-2"
                >
                  <LayoutDashboard className="w-4 h-4" />
                  Dashboard
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="min-h-[48px] w-full rounded-xl border border-[#E5E7EB] text-[#1A1A1A] font-semibold text-sm flex items-center justify-center gap-2"
                >
                  <LogOut className="w-4 h-4" />
                  Logout
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
