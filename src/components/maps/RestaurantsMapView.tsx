import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import { Clock, MapPin, Star } from 'lucide-react';
import type { Restaurant } from '../../types/waitzero';
import {
  calculateHaversineKm,
  getCityCenter,
  GMP_ATTRIBUTION_ID,
  GMP_MAP_ID,
} from './pakistanCities';

interface RestaurantsMapViewProps {
  restaurants: Restaurant[];
  selectedCity: string;
  reviewsByRestaurant: Record<string, { avg: number; count: number }>;
  userLocation?: { lat: number; lng: number } | null;
  onViewMenu: (restaurantId: string) => void;
  onBookTable: (restaurantId: string) => void;
}

const MapBoundsSync: React.FC<{
  pinnedRestaurants: Array<{ id: string; lat: number; lng: number }>;
  selectedCity: string;
}> = ({ pinnedRestaurants, selectedCity }) => {
  const map = useMap();
  const prevKeyRef = useRef<string>('');

  const boundsKey = useMemo(
    () =>
      `${selectedCity}|${pinnedRestaurants
        .map((r) => `${r.id}:${r.lat.toFixed(4)},${r.lng.toFixed(4)}`)
        .join(';')}`,
    [pinnedRestaurants, selectedCity]
  );

  useEffect(() => {
    if (!map) return;
    if (prevKeyRef.current === boundsKey) return;
    prevKeyRef.current = boundsKey;

    if (pinnedRestaurants.length === 0) {
      const center = getCityCenter(selectedCity);
      map.panTo({ lat: center.lat, lng: center.lng });
      map.setZoom(center.zoom);
      return;
    }

    if (pinnedRestaurants.length === 1) {
      map.panTo({ lat: pinnedRestaurants[0].lat, lng: pinnedRestaurants[0].lng });
      map.setZoom(14);
      return;
    }

    const bounds = new google.maps.LatLngBounds();
    pinnedRestaurants.forEach((r) => bounds.extend({ lat: r.lat, lng: r.lng }));
    map.fitBounds(bounds, 48);
  }, [map, boundsKey, pinnedRestaurants, selectedCity]);

  return null;
};

const RestaurantPinMarker: React.FC<{
  restaurant: Restaurant & { lat: number; lng: number };
  ratingInfo?: { avg: number; count: number };
  distanceKm?: number;
  isSelected: boolean;
  onSelect: () => void;
  onClose: () => void;
  onViewMenu: () => void;
  onBookTable: () => void;
}> = ({
  restaurant,
  ratingInfo,
  distanceKm,
  isSelected,
  onSelect,
  onClose,
  onViewMenu,
  onBookTable,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: restaurant.lat, lng: restaurant.lng }}
        title={restaurant.name}
        onClick={onSelect}
      >
        <Pin
          background={isSelected ? '#065F36' : '#0B7A45'}
          borderColor="#FFFFFF"
          glyphColor="#FFFFFF"
          scale={isSelected ? 1.2 : 1.0}
        />
      </AdvancedMarker>
      {isSelected && marker && (
        <InfoWindow anchor={marker} maxWidth={280} onCloseClick={onClose}>
          <div className="p-1 space-y-2 text-[#1A1A1A]">
            <div>
              <div className="font-display font-bold text-sm">{restaurant.name}</div>
              <div className="text-[11px] text-[#6B7280]">
                {restaurant.cuisine.join(' · ')} &middot; {restaurant.city}
              </div>
            </div>
            <div className="space-y-1 text-xs text-[#6B7280]">
              <div className="flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#0B7A45] shrink-0" />
                <span className="truncate">{restaurant.address}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#0B7A45] shrink-0" />
                <span>{restaurant.openingHours}</span>
              </div>
              <div className="flex items-center justify-between pt-0.5 text-[#1A1A1A] font-semibold">
                <span className="inline-flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 text-[#F59E0B] fill-[#F59E0B]" />
                  {ratingInfo && ratingInfo.count > 0
                    ? `${ratingInfo.avg.toFixed(1)} (${ratingInfo.count})`
                    : 'New'}
                </span>
                {typeof distanceKm === 'number' && (
                  <span className="text-[11px] text-[#0B7A45]">{distanceKm} km away</span>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={onViewMenu}
                className="px-2.5 py-2 rounded-lg border border-[#0B7A45] text-[#0B7A45] text-xs font-semibold hover:bg-[#E8F5EE]"
              >
                View Menu
              </button>
              <button
                type="button"
                onClick={onBookTable}
                className="px-2.5 py-2 rounded-lg bg-[#0B7A45] text-white text-xs font-semibold hover:bg-[#065F36]"
              >
                Book Table
              </button>
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

export const RestaurantsMapView: React.FC<RestaurantsMapViewProps> = ({
  restaurants,
  selectedCity,
  reviewsByRestaurant,
  userLocation,
  onViewMenu,
  onBookTable,
}) => {
  const loadingStatus = useApiLoadingStatus();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const pinned = useMemo(
    () =>
      restaurants.filter(
        (r): r is Restaurant & { lat: number; lng: number } =>
          typeof r.lat === 'number' && typeof r.lng === 'number'
      ),
    [restaurants]
  );

  const initialCenter = useMemo(() => getCityCenter(selectedCity), [selectedCity]);

  if (
    !import.meta.env.VITE_GOOGLE_MAPS_API_KEY ||
    loadingStatus === APILoadingStatus.FAILED ||
    loadingStatus === APILoadingStatus.AUTH_FAILURE
  ) {
    return (
      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#6B7280]">
        Unable to load the interactive Google Map right now (verify VITE_GOOGLE_MAPS_API_KEY). Switch back to List View to browse restaurants.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {pinned.length === 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          None of the matching live restaurants have added a Google Maps location pin yet. Restaurants can pin their location in Restaurant Dashboard &rarr; Profile.
        </div>
      )}
      <div className="w-full h-[440px] rounded-2xl overflow-hidden border border-[#E5E7EB] bg-white shadow-xs">
        <GoogleMap
          mapId={GMP_MAP_ID}
          internalUsageAttributionIds={[GMP_ATTRIBUTION_ID]}
          defaultCenter={{ lat: initialCenter.lat, lng: initialCenter.lng }}
          defaultZoom={initialCenter.zoom}
          gestureHandling="greedy"
          streetViewControl={false}
          mapTypeControl={false}
          onClick={() => setSelectedId(null)}
        >
          <MapBoundsSync pinnedRestaurants={pinned} selectedCity={selectedCity} />

          {userLocation && (
            <AdvancedMarker position={userLocation} title="Your Location">
              <Pin background="#1D4ED8" borderColor="#FFFFFF" glyphColor="#FFFFFF" scale={0.9} />
            </AdvancedMarker>
          )}

          {pinned.map((rest) => (
            <RestaurantPinMarker
              key={rest.id}
              restaurant={rest}
              ratingInfo={reviewsByRestaurant[rest.id]}
              distanceKm={
                userLocation
                  ? calculateHaversineKm(userLocation, { lat: rest.lat, lng: rest.lng })
                  : undefined
              }
              isSelected={selectedId === rest.id}
              onSelect={() => setSelectedId(rest.id)}
              onClose={() => setSelectedId(null)}
              onViewMenu={() => onViewMenu(rest.id)}
              onBookTable={() => onBookTable(rest.id)}
            />
          ))}
        </GoogleMap>
      </div>
    </div>
  );
};
