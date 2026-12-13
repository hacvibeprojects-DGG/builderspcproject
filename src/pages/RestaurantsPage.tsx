import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  ExternalLink,
  Heart,
  List,
  Map as MapIcon,
  MapPin,
  Navigation,
  Search,
  Star,
  Store,
  Utensils,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import { EmptyState } from '../components/EmptyState';
import { RestaurantsMapView } from '../components/maps/RestaurantsMapView';
import { RestaurantDetailMap } from '../components/maps/RestaurantDetailMap';
import { calculateHaversineKm } from '../components/maps/pakistanCities';
import {
  CUISINE_OPTIONS,
  formatPKR,
  getCategoryVisual,
  MENU_CATEGORIES,
  PAKISTAN_CITIES,
} from '../utils/validators';

export const RestaurantsPage: React.FC<{ navigate: (hash: string) => void }> = ({ navigate }) => {
  const { db, currentUser } = useStore();
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [city, setCity] = useState('All');
  const [cuisine, setCuisine] = useState('All');
  const [sortBy, setSortBy] = useState<'rating' | 'distance' | 'price'>('rating');
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);

  const liveRestaurants = useMemo(
    () => db.restaurants.filter((r) => r.status === 'Approved' && r.isLive),
    [db.restaurants]
  );

  const reviewsByRestaurant = useMemo(() => {
    const acc: Record<string, { avg: number; count: number }> = {};
    for (const r of liveRestaurants) {
      const revs = db.reviews.filter((rv) => rv.restaurantId === r.id);
      acc[r.id] = {
        count: revs.length,
        avg: revs.length ? revs.reduce((s, x) => s + x.rating, 0) / revs.length : 0,
      };
    }
    return acc;
  }, [liveRestaurants, db.reviews]);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      showToast('Geolocation is not supported by your browser.', 'error');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setSortBy('distance');
        showToast('Sorted by distance from your location.', 'success');
      },
      () => {
        showToast('Unable to read your location. Please check browser permissions.', 'error');
      },
      { enableHighAccuracy: false, timeout: 10000 }
    );
  };

  const filtered = useMemo(() => {
    return liveRestaurants
      .filter((r) => {
        if (city !== 'All' && r.city !== city) return false;
        if (cuisine !== 'All' && !r.cuisine.includes(cuisine)) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          if (
            !r.name.toLowerCase().includes(q) &&
            !r.cuisine.some((c) => c.toLowerCase().includes(q))
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        const revA = db.reviews.filter((rv) => rv.restaurantId === a.id);
        const revB = db.reviews.filter((rv) => rv.restaurantId === b.id);
        const avgA = revA.length ? revA.reduce((s, x) => s + x.rating, 0) / revA.length : 0;
        const avgB = revB.length ? revB.reduce((s, x) => s + x.rating, 0) / revB.length : 0;
        if (sortBy === 'rating') return avgB - avgA;
        if (sortBy === 'distance') {
          if (userLocation) {
            const distA =
              typeof a.lat === 'number' && typeof a.lng === 'number'
                ? calculateHaversineKm(userLocation, { lat: a.lat, lng: a.lng })
                : Number.MAX_SAFE_INTEGER;
            const distB =
              typeof b.lat === 'number' && typeof b.lng === 'number'
                ? calculateHaversineKm(userLocation, { lat: b.lat, lng: b.lng })
                : Number.MAX_SAFE_INTEGER;
            return distA - distB;
          }
          return a.id.localeCompare(b.id);
        }
        const menuA = db.menus.filter((m) => m.restaurantId === a.id);
        const menuB = db.menus.filter((m) => m.restaurantId === b.id);
        const minA = menuA.length ? Math.min(...menuA.map((m) => m.pricePKR)) : 500;
        const minB = menuB.length ? Math.min(...menuB.map((m) => m.pricePKR)) : 500;
        return minA - minB;
      });
  }, [liveRestaurants, city, cuisine, search, sortBy, userLocation, db.reviews, db.menus]);

  return (
    <div className="bg-[#F9FAFB] min-h-[calc(100vh-140px)] py-10 px-4 sm:px-6">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h1 className="font-display font-bold text-[24px] sm:text-[28px] text-[#1A1A1A]">
              All Live Restaurants
            </h1>
            <p className="text-sm sm:text-base text-[#6B7280] mt-1">
              Browse verified partner restaurants, inspect menus, and book 2 days ahead.
            </p>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={handleUseMyLocation}
              className="min-h-[40px] px-3.5 rounded-xl border border-[#0B7A45] text-[#0B7A45] bg-white hover:bg-[#E8F5EE] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Navigation className="w-3.5 h-3.5" />
              {userLocation ? 'Location Active' : 'Sort Near Me'}
            </button>
            <div className="inline-flex rounded-xl border border-[#E5E7EB] bg-white p-1">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  viewMode === 'list' ? 'bg-[#0B7A45] text-white' : 'text-[#6B7280] hover:text-[#1A1A1A]'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                List View
              </button>
              <button
                type="button"
                onClick={() => setViewMode('map')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  viewMode === 'map' ? 'bg-[#0B7A45] text-white' : 'text-[#6B7280] hover:text-[#1A1A1A]'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" />
                Map View
              </button>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4 mb-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or cuisine..."
              className="w-full h-12 pl-10 pr-3 rounded-xl border border-[#E5E7EB] text-sm focus:outline-none focus:border-[#0B7A45]"
            />
          </div>
          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="h-12 px-3 rounded-xl border border-[#E5E7EB] text-sm bg-white focus:outline-none focus:border-[#0B7A45]"
          >
            <option value="All">All Cities</option>
            {PAKISTAN_CITIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={cuisine}
            onChange={(e) => setCuisine(e.target.value)}
            className="h-12 px-3 rounded-xl border border-[#E5E7EB] text-sm bg-white focus:outline-none focus:border-[#0B7A45]"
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
          >
            <option value="rating">Sort by Rating</option>
            <option value="distance">Sort by Distance</option>
            <option value="price">Sort by Price</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Store className="w-7 h-7" />}
            title="No restaurants live yet - Be the first restaurant on WaitZero"
            description="Sign up as a restaurant owner, complete your profile, menu, tables, and payment numbers, and go live after approval."
            actionLabel="Register Your Restaurant"
            onAction={() => navigate('#/signup?role=restaurant')}
          />
        ) : viewMode === 'map' ? (
          <RestaurantsMapView
            restaurants={filtered}
            selectedCity={city}
            reviewsByRestaurant={reviewsByRestaurant}
            userLocation={userLocation}
            onViewMenu={(id) => navigate(`#/restaurant/${id}`)}
            onBookTable={(id) =>
              currentUser?.role === 'customer'
                ? navigate(`#/customer/book/${id}`)
                : navigate('#/signup')
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((rest) => {
              const revs = db.reviews.filter((rv) => rv.restaurantId === rest.id);
              const avg = revs.length
                ? (revs.reduce((s, x) => s + x.rating, 0) / revs.length).toFixed(1)
                : 'New';
              const restMenu = db.menus.filter((m) => m.restaurantId === rest.id);
              const minP = restMenu.length ? Math.min(...restMenu.map((m) => m.pricePKR)) : 500;
              const maxP = restMenu.length ? Math.max(...restMenu.map((m) => m.pricePKR)) : 2000;
              return (
                <div
                  key={rest.id}
                  className="bg-white rounded-2xl border border-[#E5E7EB] p-5 flex flex-col justify-between shadow-xs"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="min-w-0">
                        <h2 className="font-display font-bold text-lg text-[#1A1A1A] truncate">
                          {rest.name}
                        </h2>
                        <p className="text-xs text-[#6B7280] truncate">
                          {rest.cuisine.join(' · ')} &middot; {rest.city}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 text-xs font-semibold tabular-nums">
                        <Star className="w-4 h-4 text-[#F59E0B] fill-[#F59E0B]" />
                        {avg} ({revs.length})
                      </div>
                    </div>
                    <div className="space-y-1.5 text-sm text-[#6B7280] mb-5">
                      <div className="flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-[#0B7A45] shrink-0" />
                        <span className="truncate">{rest.address}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-[#0B7A45] shrink-0" />
                        <span>{rest.openingHours}</span>
                      </div>
                      <div className="text-xs font-medium text-[#1A1A1A] pt-1 tabular-nums">
                        {formatPKR(minP)} &ndash; {formatPKR(Math.max(maxP, 2000))} per person
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-[#E5E7EB]">
                    <button
                      type="button"
                      onClick={() => navigate(`#/restaurant/${rest.id}`)}
                      className="min-h-[48px] rounded-xl border border-[#0B7A45] text-[#0B7A45] hover:bg-[#E8F5EE] text-sm font-semibold"
                    >
                      View Menu
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        currentUser?.role === 'customer'
                          ? navigate(`#/customer/book/${rest.id}`)
                          : navigate('#/signup')
                      }
                      className="min-h-[48px] rounded-xl bg-[#0B7A45] hover:bg-[#065F36] text-white text-sm font-semibold"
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
    </div>
  );
};

export const SingleRestaurantPage: React.FC<{
  restaurantId: string;
  navigate: (hash: string) => void;
}> = ({ restaurantId, navigate }) => {
  const { db, currentUser, toggleFavoriteRestaurant, toggleFavoriteDish } = useStore();
  const { showToast } = useToast();

  const restaurant = db.restaurants.find((r) => r.id === restaurantId);
  const menu = db.menus.filter((m) => m.restaurantId === restaurantId);
  const reviews = db.reviews.filter((rv) => rv.restaurantId === restaurantId);
  const tables = db.tables.filter((t) => t.restaurantId === restaurantId);

  const favRecord = currentUser
    ? db.favorites.find((f) => f.userId === currentUser.id)
    : undefined;
  const isFavRest = Boolean(favRecord?.restaurantIds.includes(restaurantId));

  if (!restaurant) {
    return (
      <div className="py-16 px-4">
        <EmptyState
          icon={<Store className="w-7 h-7" />}
          title="Restaurant Not Found"
          description="This restaurant profile may have been removed or is not yet live."
          actionLabel="Browse Restaurants"
          onAction={() => navigate('#/restaurants')}
        />
      </div>
    );
  }

  const avgRating = reviews.length
    ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)
    : 'New';

  const handleFavRestaurant = () => {
    if (!currentUser || currentUser.role !== 'customer') {
      showToast('Please login as a Customer to save favourites.', 'info');
      return;
    }
    toggleFavoriteRestaurant(currentUser.id, restaurant.id);
    showToast(isFavRest ? 'Removed from favourites.' : 'Saved to favourites!', 'success');
  };

  const handleBookNow = () => {
    if (!currentUser) {
      navigate('#/signup');
      return;
    }
    if (currentUser.role !== 'customer') {
      showToast('Only Customer accounts can book tables.', 'error');
      return;
    }
    navigate(`#/customer/book/${restaurant.id}`);
  };

  return (
    <div className="bg-[#F9FAFB] min-h-[calc(100vh-140px)] py-8 px-4 sm:px-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <button
          type="button"
          onClick={() => navigate('#/restaurants')}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B7A45] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Restaurants
        </button>

        {/* Restaurant Header */}
        <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-2">
              <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#1A1A1A]">
                {restaurant.name}
              </h1>
              <p className="text-sm text-[#6B7280]">
                {restaurant.cuisine.join(' · ')} &middot; {restaurant.city}
              </p>
              <p className="text-sm text-[#1A1A1A] max-w-2xl">{restaurant.description}</p>
              <div className="flex flex-wrap items-center gap-4 pt-2 text-sm text-[#6B7280]">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#0B7A45]" />
                  {restaurant.address}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#0B7A45]" />
                  {restaurant.openingHours}
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-[#1A1A1A] tabular-nums">
                  <Star className="w-4 h-4 text-[#F59E0B] fill-[#F59E0B]" />
                  {avgRating} ({reviews.length} reviews)
                </span>
                {restaurant.mapsLink && (
                  <a
                    href={restaurant.mapsLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#0B7A45] font-semibold hover:underline"
                  >
                    View on Google Maps
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={handleFavRestaurant}
                className={`min-h-[48px] px-4 rounded-xl border inline-flex items-center gap-2 text-sm font-semibold transition-colors ${
                  isFavRest
                    ? 'border-[#DC2626] bg-red-50 text-[#DC2626]'
                    : 'border-[#E5E7EB] text-[#1A1A1A] hover:bg-gray-50'
                }`}
              >
                <Heart className={`w-4 h-4 ${isFavRest ? 'fill-[#DC2626]' : ''}`} />
                {isFavRest ? 'Saved' : 'Save'}
              </button>
              <button
                type="button"
                onClick={handleBookNow}
                className="min-h-[48px] px-6 rounded-xl bg-[#0B7A45] hover:bg-[#065F36] text-white text-sm font-semibold whitespace-nowrap"
              >
                Book Table &amp; Pre-Order
              </button>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-[#E5E7EB] flex flex-wrap gap-6 text-xs text-[#6B7280] tabular-nums">
            <span>Tables Configured: {tables.length}</span>
            <span>Menu Items: {menu.length}</span>
            <span>Advance Accepted: Easypaisa &amp; JazzCash (50%)</span>
          </div>
        </div>

        {/* Interactive Google Map & Route ETA */}
        <RestaurantDetailMap restaurant={restaurant} />

        {/* Menu Section */}
        <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-xl text-[#1A1A1A]">Menu</h2>
            <span className="text-xs text-[#6B7280]">{menu.length} dishes</span>
          </div>

          {menu.length === 0 ? (
            <EmptyState
              icon={<Utensils className="w-6 h-6" />}
              title="No menu items yet"
              description="The restaurant has not published dishes yet."
            />
          ) : (
            MENU_CATEGORIES.map((cat) => {
              const items = menu.filter((m) => m.category === cat);
              if (items.length === 0) return null;
              const vis = getCategoryVisual(cat);
              return (
                <div key={cat} className="space-y-3">
                  <h3 className="font-display font-semibold text-base text-[#1A1A1A] flex items-center gap-2">
                    <span>{vis.emoji}</span>
                    {cat}
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {items.map((item) => {
                      const isDishFav = Boolean(favRecord?.dishIds.includes(item.id));
                      return (
                        <div
                          key={item.id}
                          className="rounded-xl border border-[#E5E7EB] p-4 flex items-start justify-between gap-3"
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
                                <span className="text-[11px] font-medium text-[#6B7280]">
                                  {item.isVeg ? 'Veg' : 'Non-Veg'}
                                </span>
                                {!item.isAvailable && (
                                  <span className="text-[11px] font-semibold text-[#DC2626]">
                                    Out of Stock
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-[#6B7280] mt-0.5 line-clamp-2">
                                {item.description}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-col items-end gap-1.5 shrink-0">
                            <span className="font-mono-num font-bold text-sm text-[#0B7A45]">
                              {formatPKR(item.pricePKR)}
                            </span>
                            {currentUser?.role === 'customer' && (
                              <button
                                type="button"
                                onClick={() => {
                                  toggleFavoriteDish(currentUser.id, item.id);
                                  showToast(
                                    isDishFav ? 'Dish removed from favourites.' : 'Dish saved!',
                                    'success'
                                  );
                                }}
                                className="text-xs text-[#6B7280] hover:text-[#DC2626] inline-flex items-center gap-1"
                              >
                                <Heart
                                  className={`w-3.5 h-3.5 ${
                                    isDishFav ? 'fill-[#DC2626] text-[#DC2626]' : ''
                                  }`}
                                />
                              </button>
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

        {/* Reviews Section */}
        <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 sm:p-8 space-y-4">
          <h2 className="font-display font-bold text-xl text-[#1A1A1A]">
            Customer Reviews ({reviews.length})
          </h2>
          {reviews.length === 0 ? (
            <p className="text-sm text-[#6B7280]">
              No reviews yet. Be the first to dine and share your experience!
            </p>
          ) : (
            <div className="space-y-4">
              {reviews.map((rev) => (
                <div key={rev.id} className="border border-[#E5E7EB] rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-[#1A1A1A]">
                      {rev.customerName}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold tabular-nums">
                      <Star className="w-3.5 h-3.5 text-[#F59E0B] fill-[#F59E0B]" />
                      {rev.rating}/5
                    </span>
                  </div>
                  <p className="text-sm text-[#6B7280]">{rev.comment}</p>
                  {rev.reply && (
                    <div className="bg-[#E8F5EE] rounded-lg p-3 text-xs text-[#065F36]">
                      <span className="font-semibold">Restaurant Reply:</span> {rev.reply}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
