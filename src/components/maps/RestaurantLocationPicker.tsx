import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { ExternalLink, MapPin, RotateCcw } from 'lucide-react';
import {
  getCityCenter,
  GMP_ATTRIBUTION_ID,
  GMP_MAP_ID,
  matchPakistaniCityFromText,
  triggerMapsQuotaBannerIfNeeded,
} from './pakistanCities';

export interface RestaurantPickedLocation {
  address?: string;
  city?: string;
  lat?: number;
  lng?: number;
  placeId?: string;
  mapsLink?: string;
}

interface RestaurantLocationPickerProps {
  city: string;
  lat?: number;
  lng?: number;
  mapsLink?: string;
  onLocationPicked: (loc: RestaurantPickedLocation) => void;
}

const MapViewportController: React.FC<{
  targetLat: number;
  targetLng: number;
  targetZoom: number;
}> = ({ targetLat, targetLng, targetZoom }) => {
  const map = useMap();
  const prevKeyRef = useRef<string>('');

  useEffect(() => {
    if (!map) return;
    const key = `${targetLat.toFixed(4)},${targetLng.toFixed(4)},${targetZoom}`;
    if (prevKeyRef.current === key) return;
    prevKeyRef.current = key;
    map.panTo({ lat: targetLat, lng: targetLng });
    map.setZoom(targetZoom);
  }, [map, targetLat, targetLng, targetZoom]);

  return null;
};

export const RestaurantLocationPicker: React.FC<RestaurantLocationPickerProps> = ({
  city,
  lat,
  lng,
  mapsLink,
  onLocationPicked,
}) => {
  const loadingStatus = useApiLoadingStatus();
  const placesLib = useMapsLibrary('places');
  const autocompleteHostRef = useRef<HTMLDivElement | null>(null);
  const onPickedRef = useRef(onLocationPicked);
  onPickedRef.current = onLocationPicked;

  const [placeError, setPlaceError] = useState<string | null>(null);

  const hasPin = typeof lat === 'number' && typeof lng === 'number';
  const cityCenter = useMemo(() => getCityCenter(city), [city]);
  const mapCenterLat = hasPin ? (lat as number) : cityCenter.lat;
  const mapCenterLng = hasPin ? (lng as number) : cityCenter.lng;
  const mapZoom = hasPin ? 16 : cityCenter.zoom;

  // Imperatively mount modern PlaceAutocompleteElement (Places API New)
  useEffect(() => {
    const container = autocompleteHostRef.current;
    if (!placesLib || !container) return;

    container.innerHTML = '';
    const pac = new placesLib.PlaceAutocompleteElement({
      includedRegionCodes: ['pk'],
      internalUsageAttributionIds: [GMP_ATTRIBUTION_ID],
    });
    pac.placeholder = 'Search restaurant or street address in Pakistan...';
    pac.style.width = '100%';
    pac.style.display = 'block';

    const handleSelect = async (event: Event) => {
      const selectEv = event as google.maps.places.PlacePredictionSelectEvent;
      const prediction = selectEv.placePrediction;
      if (!prediction) return;

      setPlaceError(null);
      try {
        const place = prediction.toPlace();
        await place.fetchFields({
          fields: ['id', 'location', 'displayName', 'formattedAddress', 'googleMapsURI'],
        });

        const loc = place.location;
        if (!loc) return;
        const nextLat = Number(loc.lat().toFixed(6));
        const nextLng = Number(loc.lng().toFixed(6));
        const formattedAddr = place.formattedAddress || place.displayName || '';
        const matchedCity = matchPakistaniCityFromText(formattedAddr);
        const generatedLink =
          place.googleMapsURI ||
          `https://www.google.com/maps/search/?api=1&query=${nextLat},${nextLng}${
            place.id ? `&query_place_id=${encodeURIComponent(place.id)}` : ''
          }`;

        onPickedRef.current({
          address: formattedAddr || undefined,
          city: matchedCity,
          lat: nextLat,
          lng: nextLng,
          placeId: place.id || undefined,
          mapsLink: generatedLink,
        });
      } catch (err: unknown) {
        triggerMapsQuotaBannerIfNeeded(err);
        setPlaceError('Unable to load full place details. You can click directly on the map to drop your pin.');
      }
    };

    const handleGmpError = () => {
      setPlaceError('Place autocomplete hit a service limit. Click directly on the map below to set your pin.');
    };

    pac.addEventListener('gmp-select', handleSelect);
    pac.addEventListener('gmp-error', handleGmpError);
    container.appendChild(pac);

    return () => {
      pac.removeEventListener('gmp-select', handleSelect);
      pac.removeEventListener('gmp-error', handleGmpError);
      container.innerHTML = '';
    };
  }, [placesLib]);

  const handlePinCoords = (nextLat: number, nextLng: number) => {
    const roundedLat = Number(nextLat.toFixed(6));
    const roundedLng = Number(nextLng.toFixed(6));
    onPickedRef.current({
      lat: roundedLat,
      lng: roundedLng,
      mapsLink: `https://www.google.com/maps/search/?api=1&query=${roundedLat},${roundedLng}`,
    });
  };

  if (
    !import.meta.env.VITE_GOOGLE_MAPS_API_KEY ||
    loadingStatus === APILoadingStatus.FAILED ||
    loadingStatus === APILoadingStatus.AUTH_FAILURE
  ) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
        Interactive Google Map could not load right now (check VITE_GOOGLE_MAPS_API_KEY). You can still enter your restaurant address and Google Maps link manually above.
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#1A1A1A]">
          <MapPin className="w-4 h-4 text-[#0B7A45]" />
          <span>Pin Restaurant Location on Google Maps</span>
        </div>
        {hasPin && (
          <div className="flex items-center gap-3 text-xs">
            <span className="font-mono-num text-[#065F36] bg-[#E8F5EE] px-2.5 py-1 rounded-lg">
              {(lat as number).toFixed(5)}, {(lng as number).toFixed(5)}
            </span>
            {mapsLink && (
              <a
                href={mapsLink}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#0B7A45] font-semibold hover:underline inline-flex items-center gap-1"
              >
                Verify
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            <button
              type="button"
              onClick={() =>
                onPickedRef.current({
                  lat: undefined,
                  lng: undefined,
                  placeId: undefined,
                })
              }
              className="text-[#6B7280] hover:text-[#DC2626] inline-flex items-center gap-1 font-medium"
            >
              <RotateCcw className="w-3 h-3" />
              Clear Pin
            </button>
          </div>
        )}
      </div>

      <div
        ref={autocompleteHostRef}
        className="min-h-[44px] rounded-xl border border-[#E5E7EB] bg-white px-2 py-1"
      />
      {placeError && <p className="text-xs text-amber-800">{placeError}</p>}

      <div className="w-full h-[300px] rounded-xl overflow-hidden border border-[#E5E7EB] bg-white">
        <GoogleMap
          mapId={GMP_MAP_ID}
          internalUsageAttributionIds={[GMP_ATTRIBUTION_ID]}
          defaultCenter={{ lat: mapCenterLat, lng: mapCenterLng }}
          defaultZoom={mapZoom}
          gestureHandling="greedy"
          streetViewControl={false}
          mapTypeControl={false}
          onClick={(ev) => {
            if (ev.detail.latLng) {
              handlePinCoords(ev.detail.latLng.lat, ev.detail.latLng.lng);
            }
          }}
        >
          <MapViewportController
            targetLat={mapCenterLat}
            targetLng={mapCenterLng}
            targetZoom={mapZoom}
          />
          {hasPin && (
            <AdvancedMarker
              position={{ lat: lat as number, lng: lng as number }}
              draggable
              title="Drag to adjust restaurant entrance"
              onDragEnd={(ev) => {
                if (ev.latLng) {
                  handlePinCoords(ev.latLng.lat(), ev.latLng.lng());
                }
              }}
            >
              <Pin background="#0B7A45" borderColor="#065F36" glyphColor="#FFFFFF" />
            </AdvancedMarker>
          )}
        </GoogleMap>
      </div>

      <p className="text-[11px] text-[#6B7280]">
        Search your restaurant or street above, or click anywhere on the map and drag the green pin to set exact entrance coordinates.
      </p>
    </div>
  );
};
