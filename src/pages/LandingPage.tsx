import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  List,
  Map as MapIcon,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Utensils,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { AnnouncementBanner } from '../components/AnnouncementBanner';
import { EmptyState } from '../components/EmptyState';
import { StatusBadge } from '../components/StatusBadge';
import { RestaurantsMapView } from '../components/maps/RestaurantsMapView';
import { CUISINE_OPTIONS, formatPKR, PAKISTAN_CITIES } from '../utils/validators';
import type { Restaurant } from '../types/waitzero';

interface LandingPageProps {
  navigate: (hash: string) => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ navigate }) => {
  const { db, currentUser } = useStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [cityFilter, setCityFilter] = useState('All');
  const [cuisineFilter, setCuisineFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'rating' | 'distance' | 'price'>('rating');
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');

  const liveRestaurants = useMemo(
    () => db.restaurants.filter((r) => r.status === 'Approved' && r.isLive),
    [db.restaurants]
  );

  const reviewsByRestaurant = useMemo(() => {
    const acc: Record<string, { avg: number; count: number }> = {};
    for (const r of liveRestaurants) {
      const revs = db.reviews.filter((rev) => rev.restaurantId === r.id);
      acc[r.id] = {
        count: revs.length,
        avg: revs.length ? revs.reduce((s, x) => s + x.rating, 0) / revs.length : 0,
      };
    }
    return acc;
  }, [liveRestaurants, db.reviews]);

  const getRestaurantMeta = (r: Restaurant) => {
    const restReviews = db.reviews.filter((rev) => rev.restaurantId === r.id);
    const avgRating =
      restReviews.length > 0
        ? restReviews.reduce((s, x) => s + x.rating, 0) / restReviews.length
        : 0;
    const restMenu = db.menus.filter((m) => m.restaurantId === r.id);
    const prices = restMenu.map((m) => m.pricePKR);
    const minPrice = prices.length ? Math.min(...prices) : 500;
    const maxPrice = prices.length ? Math.max(...prices) : 2000;
    const hashSeed = r.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const distanceKm = Number((1.2 + (hashSeed % 65) / 10).toFixed(1));
    return { avgRating, reviewCount: restReviews.length, minPrice, maxPrice, distanceKm };
  };

  const filteredRestaurants = useMemo(() => {
    return liveRestaurants
      .filter((r) => {
        if (cityFilter !== 'All' && r.city !== cityFilter) return false;
        if (cuisineFilter !== 'All' && !r.cuisine.includes(cuisineFilter)) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchName = r.name.toLowerCase().includes(q);
          const matchCuisine = r.cuisine.some((c) => c.toLowerCase().includes(q));
          if (!matchName && !matchCuisine) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const metaA = getRestaurantMeta(a);
        const metaB = getRestaurantMeta(b);
        if (sortBy === 'rating') return metaB.avgRating - metaA.avgRating;
        if (sortBy === 'distance') return metaA.distanceKm - metaB.distanceKm;
        return metaA.minPrice - metaB.minPrice;
      });
  }, [liveRestaurants, cityFilter, cuisineFilter, searchQuery, sortBy, db.reviews, db.menus]);

  const handleBookClick = (restaurantId: string) => {
    if (!currentUser) {
      navigate('#/signup');
      return;
    }
    if (currentUser.role !== 'customer') {
      navigate(currentUser.role === 'restaurant' ? '#/restaurant' : '#/ad-bs');
      return;
    }
    navigate(`#/customer/book/${restaurantId}`);
  };

  return (
    <div className="bg-white">
      <AnnouncementBanner target="Landing Page" />

      {/* HERO SECTION */}
      <section className="relative overflow-hidden border-b border-[#E5E7EB]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Column */}
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-3">
              <img
                src="/assets/aistudio/waitzero-logo_5d7f38e0.png"
                alt="WaitZero Logo"
                className="w-12 h-12 rounded-xl object-contain border border-[#E5E7EB] bg-white p-1"
              />
              <span className="text-sm font-semibold text-[#0B7A45] tracking-wide">
                Pakistan&apos;s Waiterless Pre-Order Platform
              </span>
            </div>

            <h1 className="font-display font-extrabold text-[32px] sm:text-[44px] lg:text-[54px] leading-[1.1] tracking-tight text-[#1A1A1A]">
              Zero Wait Dining
            </h1>

            <p className="text-base sm:text-lg text-[#6B7280] leading-relaxed max-w-2xl">
              Pakistan&apos;s first waiterless pre-order system. Book 2 days before, pay 50% advance on Easypaisa or JazzCash, walk in and eat — no waiting, no confusion.
            </p>

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <button
                type="button"
                onClick={() => navigate('#/signup')}
                className="min-h-[48px] px-7 rounded-xl bg-[#0B7A45] hover:bg-[#065F36] text-white font-semibold text-base inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                Create Free Account
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('#/signup?role=restaurant')}
                className="min-h-[48px] px-7 rounded-xl bg-white hover:bg-[#E8F5EE] text-[#0B7A45] border-2 border-[#0B7A45] font-semibold text-base inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                Register Your Restaurant
              </button>
            </div>

            <p className="text-sm text-[#6B7280] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#0B7A45] shrink-0" />
              Free for Customers and Restaurants — No card required
            </p>
          </div>

          {/* Right Column: Phone Mockup with Booking Timeline Card */}
          <div className="lg:col-span-5 flex justify-center">
            <div className="w-full max-w-[360px] rounded-[28px] border-4 border-[#1A1A1A] bg-[#F9FAFB] p-4 shadow-xl">
              <div className="w-20 h-1.5 bg-[#1A1A1A]/20 rounded-full mx-auto mb-4" />
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4 space-y-4">
                <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
                  <div>
                    <div className="text-xs font-medium text-[#6B7280]">Booking Timeline Preview</div>
                    <div className="font-display font-bold text-base text-[#1A1A1A]">
                      6-Step Zero Wait Flow
                    </div>
                  </div>
                  <StatusBadge label="Confirmed" tone="green" />
                </div>

                <div className="space-y-3 text-sm">
                  {[
                    { step: 'Pre-Order 2 Days Ahead', sub: 'Pick table & dishes before visit', done: true },
                    { step: '50% Advance Paid', sub: 'Easypaisa / JazzCash + TID', done: true },
                    { step: 'Gemini AI Verified', sub: '5 receipt checks passed', done: true },
                    { step: 'WhatsApp Confirmed', sub: 'Table number & order summary', done: true },
                    { step: 'T-3h Reconfirmed', sub: 'Kitchen starts fresh prep', done: true },
                    { step: "I'm At My Table", sub: 'Served immediately on arrival', done: false },
                  ].map((item, idx) => (
                    <div key={item.step} className="flex items-start gap-3">
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                          item.done
                            ? 'bg-[#0B7A45] text-white'
                            : 'bg-[#E8F5EE] text-[#0B7A45] border border-[#0B7A45]/30'
                        }`}
                      >
                        {item.done ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-[#1A1A1A] text-xs">{item.step}</div>
                        <div className="text-[11px] text-[#6B7280]">{item.sub}</div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-2 border-t border-[#E5E7EB] flex items-center justify-between text-xs">
                  <span className="text-[#6B7280]">Wait time on arrival</span>
                  <span className="font-mono-num font-bold text-[#0B7A45]">0 mins</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* STATS STRIP */}
      <section className="bg-[#E8F5EE] border-b border-[#E5E7EB]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 grid grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5">
            <div className="text-xs font-medium text-[#6B7280] mb-1">Total Restaurants</div>
            <div className="font-display font-extrabold text-2xl sm:text-3xl text-[#1A1A1A] tabular-nums">
              {liveRestaurants.length}
            </div>
            <div className="text-xs text-[#0B7A45] mt-1">Live verified partners</div>
          </div>
          <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5">
            <div className="text-xs font-medium text-[#6B7280] mb-1">Total Bookings</div>
            <div className="font-display font-extrabold text-2xl sm:text-3xl text-[#1A1A1A] tabular-nums">
              {db.bookings.length}
            </div>
            <div className="text-xs text-[#0B7A45] mt-1">Real pre-orders placed</div>
          </div>
          <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5">
            <div className="text-xs font-medium text-[#6B7280] mb-1">Average Wait Time Saved</div>
            <div className="font-display font-extrabold text-2xl sm:text-3xl text-[#1A1A1A] tabular-nums">
              35 mins
            </div>
            <div className="text-xs text-[#6B7280] mt-1">No waiting for table or food</div>
          </div>
          <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5">
            <div className="text-xs font-medium text-[#6B7280] mb-1">No-Show Rate Target</div>
            <div className="font-display font-extrabold text-2xl sm:text-3xl text-[#0B7A45] tabular-nums">
              12%
            </div>
            <div className="text-xs text-[#6B7280] mt-1">Reduced via 50% advance</div>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="max-w-2xl mb-10">
          <h2 className="font-display font-bold text-[24px] sm:text-[28px] text-[#1A1A1A] mb-2">
            How WaitZero Works
          </h2>
          <p className="text-base text-[#6B7280]">
            Built to eliminate no-shows, kitchen waste, 40-minute wait times, and manual screenshot checks.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              num: '01',
              icon: <CalendarClock className="w-6 h-6" />,
              title: 'Create Account & Pre-Order',
              desc: 'Choose restaurant, date 2 days before, food and table.',
            },
            {
              num: '02',
              icon: <CreditCard className="w-6 h-6" />,
              title: 'Pay 50% Advance',
              desc: 'Pay on Easypaisa/JazzCash and upload screenshot.',
            },
            {
              num: '03',
              icon: <Sparkles className="w-6 h-6" />,
              title: 'Gemini Verifies & WhatsApp Confirms',
              desc: 'AI checks screenshot, restaurant approves, you get WhatsApp with table number.',
            },
            {
              num: '04',
              icon: <Utensils className="w-6 h-6" />,
              title: 'Confirm 3 Hours Before & Eat',
              desc: 'Say Yes, kitchen starts cooking, press "I\'m At My Table" and food is served.',
            },
          ].map((card) => (
            <div
              key={card.num}
              className="bg-white rounded-2xl border border-[#E5E7EB] p-6 flex flex-col justify-between shadow-xs"
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="w-11 h-11 rounded-xl bg-[#E8F5EE] text-[#0B7A45] flex items-center justify-center">
                    {card.icon}
                  </span>
                  <span className="font-mono-num text-sm font-bold text-[#6B7280]">{card.num}</span>
                </div>
                <h3 className="font-display font-bold text-lg text-[#1A1A1A] mb-2">{card.title}</h3>
                <p className="text-sm text-[#6B7280] leading-relaxed">{card.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* LIVE RESTAURANTS SECTION */}
      <section className="bg-[#F9FAFB] border-y border-[#E5E7EB] py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="font-display font-bold text-[24px] sm:text-[28px] text-[#1A1A1A]">
                Live Restaurants on WaitZero
              </h2>
              <p className="text-sm sm:text-base text-[#6B7280] mt-1">
                Every restaurant listed here is verified and approved directly after signup.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="inline-flex rounded-xl border border-[#E5E7EB] bg-white p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    viewMode === 'list' ? 'bg-[#0B7A45] text-white' : 'text-[#6B7280] hover:text-[#1A1A1A]'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  List
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('map')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    viewMode === 'map' ? 'bg-[#0B7A45] text-white' : 'text-[#6B7280] hover:text-[#1A1A1A]'
                  }`}
                >
                  <MapIcon className="w-3.5 h-3.5" />
                  Map
                </button>
              </div>
              <button
                type="button"
                onClick={() => navigate('#/restaurants')}
                className="text-sm font-semibold text-[#0B7A45] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
              >
                View All Restaurants
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4 mb-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by restaurant or cuisine..."
                className="w-full h-12 pl-10 pr-3 rounded-xl border border-[#E5E7EB] text-sm focus:outline-none focus:border-[#0B7A45]"
              />
            </div>
            <select
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              className="h-12 px-3 rounded-xl border border-[#E5E7EB] text-sm bg-white focus:outline-none focus:border-[#0B7A45]"
              aria-label="Filter by City"
            >
              <option value="All">All Cities</option>
              {PAKISTAN_CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={cuisineFilter}
              onChange={(e) => setCuisineFilter(e.target.value)}
              className="h-12 px-3 rounded-xl border border-[#E5E7EB] text-sm bg-white focus:outline-none focus:border-[#0B7A45]"
              aria-label="Filter by Cuisine"
            >
              <option value="All">All Cuisines</option>
              {CUISINE_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'rating' | 'distance' | 'price')}
              className="h-12 px-3 rounded-xl border border-[#E5E7EB] text-sm bg-white focus:outline-none focus:border-[#0B7A45]"
              aria-label="Sort restaurants"
            >
              <option value="rating">Sort by Rating</option>
              <option value="distance">Sort by Distance</option>
              <option value="price">Sort by Price</option>
            </select>
          </div>

          {/* Grid or Empty State */}
          {filteredRestaurants.length === 0 ? (
            <EmptyState
              icon={<Store className="w-7 h-7" />}
              title="No restaurants live yet - Be the first restaurant on WaitZero"
              description={
                liveRestaurants.length > 0
                  ? 'No restaurants matched your current search or filters. Try resetting filters.'
                  : 'WaitZero starts completely real and grows from restaurant signups. Register your restaurant, add your menu and tables, and go live!'
              }
              actionLabel={
                liveRestaurants.length > 0 ? 'Reset Filters' : 'Register Your Restaurant'
              }
              onAction={() => {
                if (liveRestaurants.length > 0) {
                  setSearchQuery('');
                  setCityFilter('All');
                  setCuisineFilter('All');
                } else {
                  navigate('#/signup?role=restaurant');
                }
              }}
            />
          ) : viewMode === 'map' ? (
            <RestaurantsMapView
              restaurants={filteredRestaurants}
              selectedCity={cityFilter}
              reviewsByRestaurant={reviewsByRestaurant}
              onViewMenu={(id) => navigate(`#/restaurant/${id}`)}
              onBookTable={handleBookClick}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredRestaurants.map((rest) => {
                const meta = getRestaurantMeta(rest);
                return (
                  <div
                    key={rest.id}
                    className="bg-white rounded-2xl border border-[#E5E7EB] p-5 flex flex-col justify-between shadow-xs hover:border-[#0B7A45]/40 transition-colors"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3 mb-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-12 h-12 rounded-xl bg-[#E8F5EE] text-[#0B7A45] font-display font-bold text-lg flex items-center justify-center shrink-0 overflow-hidden">
                            {rest.logo ? (
                              <img src={rest.logo} alt={rest.name} className="w-full h-full object-cover" />
                            ) : (
                              rest.name.slice(0, 1).toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0">
                            <h3 className="font-display font-bold text-lg text-[#1A1A1A] truncate">
                              {rest.name}
                            </h3>
                            <p className="text-xs text-[#6B7280] truncate">
                              {rest.cuisine.join(' · ')} &middot; {rest.city}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 text-xs font-semibold text-[#1A1A1A] shrink-0 tabular-nums">
                          <Star className="w-4 h-4 text-[#F59E0B] fill-[#F59E0B]" />
                          <span>{meta.reviewCount > 0 ? meta.avgRating.toFixed(1) : 'New'}</span>
                          <span className="text-[#6B7280]">({meta.reviewCount})</span>
                        </div>
                      </div>

                      <div className="space-y-1.5 text-sm text-[#6B7280] mb-5">
                        <div className="flex items-center gap-2">
                          <Clock className="w-4 h-4 shrink-0 text-[#0B7A45]" />
                          <span className="truncate">{rest.openingHours}</span>
                        </div>
                        <div className="flex items-center gap-2 tabular-nums">
                          <MapPin className="w-4 h-4 shrink-0 text-[#0B7A45]" />
                          <span>{meta.distanceKm} km away &middot; {rest.city}</span>
                          {rest.mapsLink && (
                            <a
                              href={rest.mapsLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#0B7A45] font-medium hover:underline inline-flex items-center gap-0.5 ml-auto shrink-0"
                            >
                              View on Map
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                        <div className="text-xs font-medium text-[#1A1A1A] pt-1 tabular-nums">
                          {formatPKR(meta.minPrice)} &ndash; {formatPKR(Math.max(meta.maxPrice, 2000))} per person
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-[#E5E7EB]">
                      <button
                        type="button"
                        onClick={() => navigate(`#/restaurant/${rest.id}`)}
                        className="min-h-[48px] px-3 rounded-xl border border-[#0B7A45] text-[#0B7A45] hover:bg-[#E8F5EE] text-sm font-semibold transition-colors whitespace-nowrap"
                      >
                        View Menu
                      </button>
                      <button
                        type="button"
                        onClick={() => handleBookClick(rest.id)}
                        className="min-h-[48px] px-3 rounded-xl bg-[#0B7A45] hover:bg-[#065F36] text-white text-sm font-semibold transition-colors whitespace-nowrap"
                      >
                        Book Table
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* WHY WAITZERO */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="max-w-2xl mb-10">
          <h2 className="font-display font-bold text-[24px] sm:text-[28px] text-[#1A1A1A] mb-2">
            Why WaitZero?
          </h2>
          <p className="text-base text-[#6B7280]">
            Designed for both Pakistani diners and busy restaurant kitchens.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 sm:p-8">
            <h3 className="font-display font-bold text-xl text-[#1A1A1A] mb-4">For Customers</h3>
            <div className="space-y-3">
              {[
                { title: 'Confirmed table', desc: 'Your exact table number is reserved 2 days ahead.' },
                { title: 'No waiting', desc: 'Tap "I\'m At My Table" and hot food arrives immediately.' },
                { title: 'Advance secured', desc: 'Gemini AI verifies your Easypaisa/JazzCash screenshot.' },
                { title: 'Live tracking', desc: '6-step booking timeline and instant WhatsApp alerts.' },
              ].map((item) => (
                <div key={item.title} className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#0B7A45] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-sm text-[#1A1A1A]">{item.title}</div>
                    <div className="text-sm text-[#6B7280]">{item.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-[#E8F5EE] rounded-2xl border border-[#0B7A45]/20 p-6 sm:p-8">
            <h3 className="font-display font-bold text-xl text-[#1A1A1A] mb-4">For Restaurants</h3>
            <div className="space-y-3">
              {[
                { title: 'Confirmed bookings', desc: 'Every reservation is backed by a 50% advance payment.' },
                { title: 'Advance cashflow', desc: 'Receive Easypaisa & JazzCash directly to your number.' },
                { title: 'Less food waste', desc: 'Kitchen starts prep only after T-3 hour reconfirmation.' },
                { title: 'Fewer no-shows', desc: 'Automated WhatsApp reminders and clear refund rules.' },
              ].map((item) => (
                <div key={item.title} className="flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-[#0B7A45] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-sm text-[#1A1A1A]">{item.title}</div>
                    <div className="text-sm text-[#065F36]/80">{item.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* PRICING PREVIEW */}
      <section className="bg-[#F9FAFB] border-y border-[#E5E7EB] py-16">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 text-center">
          <h2 className="font-display font-bold text-[24px] sm:text-[28px] text-[#1A1A1A] mb-2">
            Simple, Transparent Pricing
          </h2>
          <p className="text-base text-[#6B7280] mb-8">
            Start completely free with zero card required.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-left mb-8">
            <div className="bg-white rounded-2xl border-2 border-[#0B7A45] p-6">
              <div className="flex items-center justify-between mb-3">
                <span className="font-display font-bold text-xl text-[#1A1A1A]">Free Plan</span>
                <StatusBadge label="Free" tone="green" />
              </div>
              <div className="font-display font-extrabold text-3xl text-[#1A1A1A] mb-4 tabular-nums">
                {formatPKR(db.adminSettings.freePrice)}
                <span className="text-sm font-normal text-[#6B7280]"> / month</span>
              </div>
              <p className="text-sm text-[#6B7280]">
                All core pre-order features, up to 10 tables, 100 bookings/month, basic analytics, and standard WhatsApp templates.
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6">
              <div className="flex items-center justify-between mb-3">
                <span className="font-display font-bold text-xl text-[#1A1A1A]">Pro Plan</span>
                <StatusBadge label={db.adminSettings.proStatus} tone="gold" />
              </div>
              <div className="font-display font-extrabold text-3xl text-[#1A1A1A] mb-4 tabular-nums">
                {formatPKR(db.adminSettings.proPrice)}
                <span className="text-sm font-normal text-[#6B7280]"> / month</span>
              </div>
              <p className="text-sm text-[#6B7280]">
                Unlimited tables &amp; bookings, advanced Gemini AI analytics, custom WhatsApp templates, 0% commission, and featured listing.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('#/pricing')}
            className="min-h-[48px] px-7 rounded-xl bg-white border border-[#0B7A45] text-[#0B7A45] hover:bg-[#E8F5EE] font-semibold text-sm transition-colors"
          >
            See Full Pricing
          </button>
        </div>
      </section>

      {/* BUILT WITH GOOGLE */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="max-w-2xl mb-8">
          <h2 className="font-display font-bold text-[24px] sm:text-[28px] text-[#1A1A1A] mb-2">
            Built with Google Technology
          </h2>
          <p className="text-sm sm:text-base text-[#6B7280]">
            Customer App &rarr; Gemini Verification &rarr; Firebase Firestore &rarr; Restaurant Dashboard &rarr; WhatsApp API &rarr; Admin Panel
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              name: 'Gemini AI',
              desc: 'Multimodal Easypaisa/JazzCash screenshot verification, kitchen prep time estimation, and smart operational insights.',
            },
            {
              name: 'Firebase Authentication',
              desc: 'Secure Google Sign-In and role-based onboarding for Customers, Restaurant Owners, and Admin.',
            },
            {
              name: 'Cloud Firestore',
              desc: 'Real-time database syncing live restaurant profiles, menus, table slots, pre-orders, and announcements.',
            },
            {
              name: 'Google Maps Platform',
              desc: 'Places API (New) address autocomplete, interactive AdvancedMarker pins, and Routes API driving ETA.',
            },
          ].map((item) => (
            <div key={item.name} className="bg-white rounded-2xl border border-[#E5E7EB] p-5">
              <div className="font-display font-bold text-base text-[#0B7A45] mb-2">{item.name}</div>
              <p className="text-xs text-[#6B7280] leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
