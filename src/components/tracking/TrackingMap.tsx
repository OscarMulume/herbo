'use client';

// ==============================================================================
// components/tracking/TrackingMap.tsx — Carte du suivi (livreur + destination)
// ------------------------------------------------------------------------------
// OpenStreetMap + Leaflet : gratuit, sans clé API. Chargé seulement côté client
// (import dynamique) car Leaflet a besoin du DOM.
// ==============================================================================

import { useEffect } from 'react';
import { CircleMarker, MapContainer, Marker, Polyline, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export interface LatLng {
  lat: number;
  lng: number;
}

const homeIcon = L.divIcon({
  className: '',
  html: `<svg width="30" height="42" viewBox="0 0 30 42" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M15 1C7 1 1 7 1 15c0 10 14 26 14 26s14-16 14-26C29 7 23 1 15 1z" fill="#1f7a4d" stroke="#0f3d2a" stroke-width="2"/>
      <circle cx="15" cy="15" r="5" fill="#fff"/>
    </svg>`,
  iconSize: [30, 42],
  iconAnchor: [15, 42],
});

/** Recadre la carte pour montrer le livreur et la destination. */
function FitBounds({ points }: { points: LatLng[] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 1) map.setView(points[0], 15);
    if (points.length > 1) map.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])), { padding: [40, 40] });
  }, [map, points]);
  return null;
}

export default function TrackingMap({ destination, courier }: { destination: LatLng; courier: LatLng | null }) {
  const points = courier ? [courier, destination] : [destination];

  return (
    <div className="map" role="img" aria-label={courier ? 'Carte : position du livreur et adresse de livraison' : 'Carte : adresse de livraison'}>
      <MapContainer center={destination} zoom={14} scrollWheelZoom={false} className="map-canvas">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Marker position={destination} icon={homeIcon} />
        {courier && (
          <>
            <CircleMarker
              center={courier}
              radius={11}
              pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#f2a65a', fillOpacity: 1 }}
            />
            <Polyline positions={[courier, destination]} pathOptions={{ color: '#f2a65a', weight: 3, dashArray: '6 8' }} />
          </>
        )}
        <FitBounds points={points} />
      </MapContainer>
    </div>
  );
}
