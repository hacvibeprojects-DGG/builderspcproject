import React, { useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { ExternalLink, Loader2, MapPin, Navigation } from 'lucide-react';
import type { Restaurant } from '../../types/waitzero';
import {
  GMP_ATTRIBUTION_ID,
  GMP_MAP_ID,
  triggerMapsQuotaBannerIfNeeded,
} from './pakistanCities';

type ComputeRoutesPromise = ReturnType<typeof google.maps.routes.Route.computeRoutes>;

interface RouteSummary {
  distanceText: string;
  durationText: string;
}

const RoutePolylineRenderer: React.FC<{
  originLat: number;
  originLng: number;
  destLat: number;
  destLng: number;
  onRouteInfo: (info: RouteSummary) => void;
  onRouteError: (msg: string) => void;
}> = ({ originLat, originLng, destLat, destLng, onRouteInfo, onRouteError }) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(null);
  const onInfoRef = useRef(onRouteInfo);
  const onErrRef = useRef(onRouteError);
  onInfoRef.current = onRouteInfo;
  onErrRef.current = onRouteError;

  useEffect(() => {
    if (!routesLib || !map) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      return;
    }

    const requestKey = `${originLat},${originLng}->${destLat},${destLng}:DRIVING`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: { lat: originLat, lng: originLng },
        destination: { lat: destLat, lng: destLng },
        travelMode: 'DRIVING' as google.maps.TravelMode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };
      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        if (!routes || routes.length === 0) {
          onErrRef.current('No driving route found between your location and the restaurant.');
          return;
        }
        const route = routes[0];
        const newPolylines = route.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#0B7A45',
            strokeOpacity: 0.95,
            strokeWeight: 5,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;
        if (route.viewport) {
          map.fitBounds(route.viewport, 48);
        }

        const meters = route.distanceMeters ?? 0;
        const kmText =
          meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters)} m`;
        const mins = Math.max(1, Math.round((route.durationMillis ?? 0) / 60000));
        onInfoRef.current({
          distanceText: kmText,
          durationText: `${mins} min drive`,
        });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        triggerMapsQuotaBannerIfNeeded(error);
        onErrRef.current('Unable to calculate driving route right now.');
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originLat, originLng, destLat, destLng]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
};

interface RestaurantDetailMapProps {
  restaurant: Restaurant;
  compact?: boolean;
}

export const RestaurantDetailMap: React.FC<RestaurantDetailMapProps> = ({
  restaurant,
  compact = false,
}) => {
  const loadingStatus = useApiLoadingStatus();
  const [userOrigin, setUserOrigin] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);

  const hasCoords =
    typeof restaurant.lat === 'number' && typeof restaurant.lng === 'number';
  const directionsUrl = hasCoords
    ? `https://www.google.com/maps/dir/?api=1&destination=${restaurant.lat},${restaurant.lng}`
    : restaurant.mapsLink || '';

  const handleRequestRoute = () => {
    if (!hasCoords) return;
    if (!navigator.geolocation) {
      setRouteError('Geolocation is not supported by your browser.');
      return;
    }
    setLocating(true);
    setRouteError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserOrigin({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setLocating(false);
      },
      () => {
        setLocating(false);
        setRouteError('Location permission denied. Allow location access or use Google Maps Directions.');
      },
      { enableHighAccuracy: false, timeout: 10000 }
    );
  };

  if (!hasCoords) {
    return (
      <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-sm text-[#6B7280]">
          <MapPin className="w-4 h-4 text-[#0B7A45] shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold text-[#1A1A1A]">{restaurant.address}</div>
            <div className="text-xs">
              {restaurant.city} &middot; Restaurant has not added map pin coordinates yet.
            </div>
          </div>
        </div>
        {directionsUrl && (
          <a
            href={directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] px-4 rounded-xl border border-[#0B7A45] text-[#0B7A45] hover:bg-[#E8F5EE] text-xs font-semibold inline-flex items-center gap-1.5 w-fit"
          >
            Open Maps Link
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-display font-bold text-base text-[#1A1A1A] flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#0B7A45]" />
            Location &amp; Route ETA
          </h3>
          <p className="text-xs text-[#6B7280] mt-0.5">
            {restaurant.address} &middot; {restaurant.city}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {routeSummary && (
            <span className="px-3 py-1.5 rounded-xl bg-[#E8F5EE] text-[#065F36] text-xs font-bold tabular-nums">
              {routeSummary.durationText} ({routeSummary.distanceText})
            </span>
          )}
          <button
            type="button"
            onClick={handleRequestRoute}
            disabled={locating}
            className="min-h-[40px] px-4 rounded-xl bg-[#0B7A45] hover:bg-[#065F36] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            {locating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Navigation className="w-3.5 h-3.5" />
            )}
            {userOrigin ? 'Refresh ETA' : 'Show Route & ETA from My Location'}
          </button>
          {directionsUrl && (
            <a
              href={directionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[40px] px-3.5 rounded-xl border border-[#E5E7EB] text-[#1A1A1A] hover:bg-gray-50 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              Directions
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </div>

      {routeError && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900">
          {routeError}
        </div>
      )}

      {!import.meta.env.VITE_GOOGLE_MAPS_API_KEY ||
      loadingStatus === APILoadingStatus.FAILED ||
      loadingStatus === APILoadingStatus.AUTH_FAILURE ? (
        <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-6 text-center text-xs text-[#6B7280]">
          Map preview unavailable right now (verify VITE_GOOGLE_MAPS_API_KEY). Use the Directions button above to open Google Maps.
        </div>
      ) : (
        <div
          className={`w-full ${
            compact ? 'h-[250px]' : 'h-[320px]'
          } rounded-xl overflow-hidden border border-[#E5E7EB]`}
        >
          <GoogleMap
            mapId={GMP_MAP_ID}
            internalUsageAttributionIds={[GMP_ATTRIBUTION_ID]}
            defaultCenter={{
              lat: restaurant.lat as number,
              lng: restaurant.lng as number,
            }}
            defaultZoom={15}
            gestureHandling="greedy"
            streetViewControl={false}
            mapTypeControl={false}
          >
            <AdvancedMarker
              position={{
                lat: restaurant.lat as number,
                lng: restaurant.lng as number,
              }}
              title={restaurant.name}
            >
              <Pin background="#0B7A45" borderColor="#065F36" glyphColor="#FFFFFF" />
            </AdvancedMarker>

            {userOrigin && (
              <>
                <AdvancedMarker position={userOrigin} title="Your Location">
                  <Pin background="#1D4ED8" borderColor="#FFFFFF" glyphColor="#FFFFFF" scale={0.9} />
                </AdvancedMarker>
                <RoutePolylineRenderer
                  originLat={userOrigin.lat}
                  originLng={userOrigin.lng}
                  destLat={restaurant.lat as number}
                  destLng={restaurant.lng as number}
                  onRouteInfo={(info) => {
                    setRouteError(null);
                    setRouteSummary(info);
                  }}
                  onRouteError={(msg) => setRouteError(msg)}
                />
              </>
            )}
          </GoogleMap>
        </div>
      )}
    </div>
  );
};
