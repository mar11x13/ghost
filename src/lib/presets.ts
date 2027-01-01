import type { AppSettings, Bookmark, PlaceSelection, SavedRoute } from '../types/ghost';
import { buildCumulativeDistances, MODE_SPEED_MPS } from './geo';

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  mapStyle: 'auto',
  coordFormat: 'dd',
  distanceUnit: 'km',
  defaultMode: 'walking',
  defaultSpeed: 1,
  autoTimeoutMinutes: 60,
  signalJitter: false,
  pauseOnHidden: false,
  privacyMaskCoords: false,
  autoReverseGeocode: true,
  loopRouteDefault: false,
};

export const INITIAL_SELECTION: PlaceSelection = {
  lat: 37.7955,
  lng: -122.3937,
  label: 'Embarcadero Waterfront',
  subtitle: 'San Francisco, CA',
  source: 'preset',
  updatedAt: Date.now(),
};

export function createStarterBookmarks(): Bookmark[] {
  const now = Date.now();
  return [
    {
      id: 'bm-home',
      label: 'Home',
      subtitle: 'Noe Valley, San Francisco (preset)',
      category: 'home',
      lat: 37.7502,
      lng: -122.4337,
      isPreset: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'bm-work',
      label: 'Work',
      subtitle: 'Financial District, San Francisco (preset)',
      category: 'work',
      lat: 37.7946,
      lng: -122.3999,
      isPreset: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'bm-school',
      label: 'School',
      subtitle: 'University of San Francisco (preset)',
      category: 'school',
      lat: 37.7766,
      lng: -122.4508,
      isPreset: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'bm-library',
      label: 'Library',
      subtitle: 'San Francisco Main Library (preset)',
      category: 'library',
      lat: 37.7793,
      lng: -122.4158,
      isPreset: true,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function createStarterRoutes(): SavedRoute[] {
  const now = Date.now();
  const geometry: [number, number][] = [
    [-122.3937, 37.7955],
    [-122.3964, 37.7932],
    [-122.4009, 37.7897],
    [-122.4058, 37.7859],
    [-122.4095, 37.7834],
    [-122.4139, 37.7805],
    [-122.4158, 37.7793],
  ];
  const cum = buildCumulativeDistances(geometry);
  const distanceMeters = cum[cum.length - 1];
  return [
    {
      id: 'rt-market-corridor',
      name: 'Embarcadero to Main Library',
      mode: 'walking',
      stops: [
        {
          id: 'st-1',
          label: 'Ferry Building',
          subtitle: 'The Embarcadero',
          lat: 37.7955,
          lng: -122.3937,
        },
        {
          id: 'st-2',
          label: 'Union Square Approach',
          subtitle: 'Market St corridor',
          lat: 37.7859,
          lng: -122.4058,
        },
        {
          id: 'st-3',
          label: 'SF Main Library',
          subtitle: 'Civic Center',
          lat: 37.7793,
          lng: -122.4158,
        },
      ],
      geometry,
      geometrySource: 'direct',
      distanceMeters,
      durationSeconds: distanceMeters / MODE_SPEED_MPS.walking,
      createdAt: now,
      updatedAt: now,
    },
  ];
}
