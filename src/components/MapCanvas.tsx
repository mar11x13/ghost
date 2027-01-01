import { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl, { type StyleSpecification } from 'maplibre-gl';
import type { RouteStop } from '../types/ghost';
import { useGhost } from '../hooks/useGhostStore';
import { cn } from '../lib/cn';

const OSM_RASTER_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '&copy; OpenStreetMap contributors',
    },
  },
  layers: [
    {
      id: 'osm-tiles',
      type: 'raster',
      source: 'osm',
      minzoom: 0,
      maxzoom: 19,
    },
  ],
};

const CARTO_DARK_STYLE = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';
const CARTO_LIGHT_STYLE = 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json';

interface MapCanvasProps {
  className?: string;
  interactive?: boolean;
  showBookmarks?: boolean;
  showSelectionPin?: boolean;
  routeGeometry?: [number, number][];
  routeStops?: RouteStop[];
  onMapClick?: (lat: number, lng: number) => void;
  onPinDragEnd?: (lat: number, lng: number) => void;
  bottomPadding?: number;
  initialZoom?: number;
  compactAttribution?: boolean;
}

const ROUTE_SOURCE_ID = 'ghost-route-source';
const ROUTE_CASING_LAYER_ID = 'ghost-route-casing';
const ROUTE_LINE_LAYER_ID = 'ghost-route-line';

export function MapCanvas({
  className,
  interactive = true,
  showBookmarks = false,
  showSelectionPin = true,
  routeGeometry,
  routeStops,
  onMapClick,
  onPinDragEnd,
  bottomPadding = 24,
  initialZoom = 13.5,
  compactAttribution = false,
}: MapCanvasProps) {
  const {
    resolvedTheme,
    settings,
    selection,
    simulation,
    deviceLocation,
    bookmarks,
    cameraRequest,
  } = useGhost();

  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const selectionMarkerRef = useRef<maplibregl.Marker | null>(null);
  const simMarkerRef = useRef<maplibregl.Marker | null>(null);
  const simHeadingElRef = useRef<HTMLDivElement | null>(null);
  const simRingElRef = useRef<HTMLDivElement | null>(null);
  const deviceMarkerRef = useRef<maplibregl.Marker | null>(null);
  const stopMarkersRef = useRef<maplibregl.Marker[]>([]);
  const bookmarkMarkersRef = useRef<maplibregl.Marker[]>([]);
  const lastCameraIdRef = useRef<number>(cameraRequest?.id ?? 0);

  const onMapClickRef = useRef(onMapClick);
  onMapClickRef.current = onMapClick;
  const onPinDragEndRef = useRef(onPinDragEnd);
  onPinDragEndRef.current = onPinDragEnd;

  const [fallbackOsm, setFallbackOsm] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [styleTick, setStyleTick] = useState(0);

  const targetStyle = useMemo<string | StyleSpecification>(() => {
    if (fallbackOsm || settings.mapStyle === 'osm') return OSM_RASTER_STYLE;
    const wantDark =
      settings.mapStyle === 'auto' ? resolvedTheme === 'dark' : settings.mapStyle === 'dark';
    return wantDark ? CARTO_DARK_STYLE : CARTO_LIGHT_STYLE;
  }, [fallbackOsm, resolvedTheme, settings.mapStyle]);

  const activeRouteCoords = useMemo<[number, number][]>(() => {
    if (routeGeometry && routeGeometry.length >= 2) return routeGeometry;
    if (simulation.kind === 'route' && simulation.status !== 'idle' && simulation.routeGeometry.length >= 2) {
      return simulation.routeGeometry;
    }
    return [];
  }, [routeGeometry, simulation.kind, simulation.routeGeometry, simulation.status]);

  // Create MapLibre instance once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initCenter =
      simulation.status === 'running' || simulation.status === 'paused'
        ? simulation.currentPosition
        : selection;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: targetStyle,
      center: [initCenter.lng, initCenter.lat],
      zoom: initialZoom,
      interactive,
      attributionControl: false,
      pitchWithRotate: false,
      dragRotate: false,
    });

    if (!compactAttribution) {
      map.addControl(
        new maplibregl.AttributionControl({ compact: false }),
        'bottom-right',
      );
    }

    map.on('load', () => {
      setMapReady(true);
      setStyleTick((t) => t + 1);
    });

    map.on('style.load', () => {
      setStyleTick((t) => t + 1);
    });

    map.on('error', (e) => {
      // Only fall back if initial style JSON failed to load
      const msg = String((e as { error?: { message?: string } })?.error?.message ?? '');
      if (msg.includes('Failed to fetch') || msg.includes('style')) {
        setFallbackOsm(true);
      }
    });

    map.on('click', (e) => {
      onMapClickRef.current?.(e.lngLat.lat, e.lngLat.lng);
    });

    mapRef.current = map;

    const ro = new ResizeObserver(() => {
      map.resize();
    });
    ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      selectionMarkerRef.current = null;
      simMarkerRef.current = null;
      deviceMarkerRef.current = null;
      stopMarkersRef.current = [];
      bookmarkMarkersRef.current = [];
      setMapReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // React to theme/style changes
  const prevStyleRef = useRef<string | StyleSpecification>(targetStyle);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (prevStyleRef.current === targetStyle) return;
    prevStyleRef.current = targetStyle;
    map.setStyle(targetStyle);
  }, [targetStyle]);

  // Draw/update route GeoJSON layer after every style load or geometry change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (!map.isStyleLoaded()) return;

    const geojson: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features:
        activeRouteCoords.length >= 2
          ? [
              {
                type: 'Feature',
                properties: {},
                geometry: { type: 'LineString', coordinates: activeRouteCoords },
              },
            ]
          : [],
    };

    const existing = map.getSource(ROUTE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
    if (existing) {
      existing.setData(geojson);
    } else {
      map.addSource(ROUTE_SOURCE_ID, { type: 'geojson', data: geojson });
      map.addLayer({
        id: ROUTE_CASING_LAYER_ID,
        type: 'line',
        source: ROUTE_SOURCE_ID,
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': resolvedTheme === 'dark' ? '#0B0C0E' : '#FFFFFF',
          'line-width': 6.5,
          'line-opacity': 0.85,
        },
      });
      map.addLayer({
        id: ROUTE_LINE_LAYER_ID,
        type: 'line',
        source: ROUTE_SOURCE_ID,
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': resolvedTheme === 'dark' ? '#E8A838' : '#B96F04',
          'line-width': 3,
          'line-opacity': 0.95,
        },
      });
    }
  }, [activeRouteCoords, mapReady, resolvedTheme, styleTick]);

  // Update draggable selection marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const hideSelection = !showSelectionPin || simulation.status === 'running' || simulation.status === 'paused';
    if (hideSelection) {
      selectionMarkerRef.current?.remove();
      selectionMarkerRef.current = null;
      return;
    }

    if (!selectionMarkerRef.current) {
      const el = document.createElement('div');
      el.className = 'flex items-center justify-center cursor-grab active:cursor-grabbing';
      el.style.width = '28px';
      el.style.height = '28px';
      el.innerHTML = `
        <div style="
          width: 16px; height: 16px; border-radius: 9999px;
          background: var(--accent);
          border: 2.5px solid var(--surface);
          box-shadow: 0 2px 10px rgba(0,0,0,0.45);
        "></div>
      `;
      const marker = new maplibregl.Marker({
        element: el,
        draggable: Boolean(interactive && onPinDragEndRef.current),
      })
        .setLngLat([selection.lng, selection.lat])
        .addTo(map);
      marker.on('dragend', () => {
        const ll = marker.getLngLat();
        onPinDragEndRef.current?.(ll.lat, ll.lng);
      });
      selectionMarkerRef.current = marker;
    } else {
      selectionMarkerRef.current.setLngLat([selection.lng, selection.lat]);
    }
  }, [interactive, selection.lat, selection.lng, showSelectionPin, simulation.status]);

  // Update active simulation marker (clearly marked amber beacon + heading cone)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const active = simulation.status === 'running' || simulation.status === 'paused';
    if (!active) {
      simMarkerRef.current?.remove();
      simMarkerRef.current = null;
      simHeadingElRef.current = null;
      simRingElRef.current = null;
      return;
    }

    if (!simMarkerRef.current) {
      const el = document.createElement('div');
      el.style.width = '44px';
      el.style.height = '44px';
      el.style.position = 'relative';
      el.style.display = 'flex';
      el.style.alignItems = 'center';
      el.style.justifyContent = 'center';
      el.style.pointerEvents = 'none';

      const ring = document.createElement('div');
      ring.className = 'ghost-sim-ring';
      ring.style.cssText =
        'position:absolute;inset:8px;border-radius:9999px;border:1.5px solid var(--accent);background:var(--accent-soft);';
      el.appendChild(ring);
      simRingElRef.current = ring;

      const heading = document.createElement('div');
      heading.style.cssText =
        'position:absolute;top:2px;left:50%;width:0;height:0;margin-left:-5px;border-left:5px solid transparent;border-right:5px solid transparent;border-bottom:8px solid var(--accent);transform-origin:5px 20px;';
      el.appendChild(heading);
      simHeadingElRef.current = heading;

      const core = document.createElement('div');
      core.style.cssText =
        'position:relative;width:14px;height:14px;border-radius:9999px;background:var(--accent);border:2.5px solid var(--surface);box-shadow:0 2px 10px rgba(0,0,0,0.45);';
      el.appendChild(core);

      simMarkerRef.current = new maplibregl.Marker({ element: el })
        .setLngLat([simulation.currentPosition.lng, simulation.currentPosition.lat])
        .addTo(map);
    } else {
      simMarkerRef.current.setLngLat([
        simulation.currentPosition.lng,
        simulation.currentPosition.lat,
      ]);
    }

    if (simRingElRef.current) {
      simRingElRef.current.style.display = simulation.status === 'running' ? 'block' : 'none';
    }
    if (simHeadingElRef.current) {
      simHeadingElRef.current.style.display = simulation.kind === 'route' ? 'block' : 'none';
      simHeadingElRef.current.style.transform = `rotate(${simulation.bearing}deg)`;
    }
  }, [
    simulation.bearing,
    simulation.currentPosition.lat,
    simulation.currentPosition.lng,
    simulation.kind,
    simulation.status,
  ]);

  // Real device GPS marker (muted slate — visually distinct from amber SIM marker)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!deviceLocation) {
      deviceMarkerRef.current?.remove();
      deviceMarkerRef.current = null;
      return;
    }

    if (!deviceMarkerRef.current) {
      const el = document.createElement('div');
      el.title = 'Actual device GPS';
      el.style.cssText =
        'display:flex;align-items:center;justify-content:center;width:24px;height:24px;pointer-events:none;';
      el.innerHTML = `
        <div style="
          width:11px;height:11px;border-radius:9999px;
          background:var(--device-ink);
          border:2px solid var(--surface);
          box-shadow:0 0 0 4px rgba(143,161,179,0.22);
        "></div>
      `;
      deviceMarkerRef.current = new maplibregl.Marker({ element: el })
        .setLngLat([deviceLocation.lng, deviceLocation.lat])
        .addTo(map);
    } else {
      deviceMarkerRef.current.setLngLat([deviceLocation.lng, deviceLocation.lat]);
    }
  }, [deviceLocation]);

  // Route stop markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    stopMarkersRef.current.forEach((m) => m.remove());
    stopMarkersRef.current = [];
    if (!routeStops || routeStops.length === 0) return;

    stopMarkersRef.current = routeStops.map((stop, idx) => {
      const el = document.createElement('div');
      el.style.cssText =
        'width:22px;height:22px;border-radius:9999px;display:flex;align-items:center;justify-content:center;font-size:10.5px;font-weight:600;border:1.5px solid var(--surface);background:var(--ink);color:var(--bg);box-shadow:0 2px 6px rgba(0,0,0,0.35);';
      el.textContent = String(idx + 1);
      el.title = stop.label;
      return new maplibregl.Marker({ element: el })
        .setLngLat([stop.lng, stop.lat])
        .addTo(map);
    });
  }, [routeStops]);

  // Subtle bookmark reference dots
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    bookmarkMarkersRef.current.forEach((m) => m.remove());
    bookmarkMarkersRef.current = [];
    if (!showBookmarks) return;

    bookmarkMarkersRef.current = bookmarks.map((bm) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.title = bm.label;
      el.setAttribute('aria-label', bm.label);
      el.style.cssText =
        'width:10px;height:10px;border-radius:9999px;background:var(--ink);opacity:0.55;border:1.5px solid var(--surface);cursor:pointer;padding:0;transition:transform 120ms,opacity 120ms;';
      el.onmouseenter = () => {
        el.style.opacity = '1';
        el.style.transform = 'scale(1.3)';
      };
      el.onmouseleave = () => {
        el.style.opacity = '0.55';
        el.style.transform = 'scale(1)';
      };
      el.onclick = (e) => {
        e.stopPropagation();
        onMapClickRef.current?.(bm.lat, bm.lng);
      };
      return new maplibregl.Marker({ element: el })
        .setLngLat([bm.lng, bm.lat])
        .addTo(map);
    });
  }, [bookmarks, showBookmarks]);

  // Camera imperative transitions
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !cameraRequest || cameraRequest.id === lastCameraIdRef.current) return;
    lastCameraIdRef.current = cameraRequest.id;

    if (cameraRequest.kind === 'fly' && cameraRequest.center) {
      map.flyTo({
        center: [cameraRequest.center.lng, cameraRequest.center.lat],
        zoom: cameraRequest.zoom ?? Math.max(map.getZoom(), 14),
        duration: 650,
        essential: true,
      });
    } else if (cameraRequest.kind === 'fit' && cameraRequest.coords && cameraRequest.coords.length >= 2) {
      const bounds = new maplibregl.LngLatBounds(cameraRequest.coords[0], cameraRequest.coords[0]);
      for (const c of cameraRequest.coords) bounds.extend(c);
      map.fitBounds(bounds, {
        padding: { top: 64, left: 48, right: 48, bottom: bottomPadding },
        maxZoom: 15.5,
        duration: 650,
      });
    }
  }, [bottomPadding, cameraRequest]);

  // Keep non-interactive overview preview centered on active point
  useEffect(() => {
    const map = mapRef.current;
    if (!map || interactive) return;
    const target =
      simulation.status === 'running' || simulation.status === 'paused'
        ? simulation.currentPosition
        : selection;
    map.easeTo({ center: [target.lng, target.lat], duration: 350 });
  }, [interactive, selection, simulation.currentPosition, simulation.status]);

  return (
    <div
      className={cn(
        'relative w-full h-full overflow-hidden bg-[var(--surface-elevated)]',
        className,
      )}
    >
      <div ref={containerRef} className="w-full h-full" />
      {fallbackOsm && (
        <div className="pointer-events-none absolute top-2 right-2 rounded-[6px] border border-[var(--border)] bg-[var(--surface-overlay)] px-2 py-0.5 text-[10px] text-[var(--ink-secondary)]">
          OSM fallback tiles
        </div>
      )}
    </div>
  );
}
