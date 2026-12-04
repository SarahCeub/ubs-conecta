import { useEffect, useRef } from 'react';
import L from 'leaflet';

export interface UbsMapaItem {
  id: string;
  nome: string;
  latitude: number;
  longitude: number;
  microareas?: Array<{
    id: string;
    codigo: string;
    nome: string;
    poligono: Array<[number, number]>;
  }>;
}

interface TerritoryMapProps {
  latitude: number;
  longitude: number;
  onSelectLocation?: (lat: number, lng: number) => void;
  unidades?: UbsMapaItem[];
  heightClass?: string;
}

export function TerritoryMap({
  latitude,
  longitude,
  onSelectLocation,
  unidades = [],
  heightClass = 'h-72',
}: TerritoryMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current).setView([latitude, longitude], 14);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    const marker = L.circleMarker([latitude, longitude], {
      radius: 9,
      color: '#042a21',
      fillColor: '#0b6b53',
      fillOpacity: 0.9,
      weight: 3,
    })
      .addTo(map)
      .bindPopup('Localização marcada do domicílio');

    if (onSelectLocation) {
      map.on('click', (e: L.LeafletMouseEvent) => {
        const lat = Number(e.latlng.lat.toFixed(6));
        const lng = Number(e.latlng.lng.toFixed(6));
        onSelectLocation(lat, lng);
      });
    }

    mapRef.current = map;
    markerRef.current = marker;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (markerRef.current && mapRef.current) {
      markerRef.current.setLatLng([latitude, longitude]);
      mapRef.current.panTo([latitude, longitude]);
    }
  }, [latitude, longitude]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const layerGroup = L.layerGroup().addTo(map);
    unidades.forEach((ubs, idx) => {
      L.circleMarker([ubs.latitude, ubs.longitude], {
        radius: 7,
        color: '#144c8a',
        fillColor: '#1d4ed8',
        fillOpacity: 0.85,
        weight: 2,
      })
        .addTo(layerGroup)
        .bindPopup(`<strong>${ubs.nome}</strong>`);

      ubs.microareas?.forEach((ma) => {
        if (ma.poligono.length >= 3) {
          const latLngs = ma.poligono.map(
            ([lng, lat]) => [lat, lng] as [number, number],
          );
          L.polygon(latLngs, {
            color: idx === 0 ? '#0b6b53' : '#144c8a',
            weight: 2,
            fillOpacity: 0.14,
          })
            .addTo(layerGroup)
            .bindPopup(`${ubs.nome} • ${ma.nome}`);
        }
      });
    });

    return () => {
      layerGroup.remove();
    };
  }, [unidades]);

  return (
    <div className="space-y-2">
      <div
        ref={containerRef}
        className={`w-full rounded-xl border border-slate-300 overflow-hidden ${heightClass}`}
        role="region"
        aria-label="Mapa territorial interativo das Unidades Básicas de Saúde e domicílio"
      />
      <p className="text-xs text-slate-600">
        {onSelectLocation
          ? 'Toque ou clique no mapa para ajustar o ponto exato do domicílio, ou informe as coordenadas nos campos acessíveis abaixo.'
          : 'Visualização dos polígonos de cobertura das UBS e microáreas.'}
      </p>
    </div>
  );
}
