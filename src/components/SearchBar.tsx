import { useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark as BookmarkIcon, Clock, Crosshair, Loader2, MapPin, Search, X } from 'lucide-react';
import type { SearchResult } from '../types/ghost';
import { useGhost } from '../hooks/useGhostStore';
import { formatCoordPair, parseCoordinateInput } from '../lib/geo';
import { searchAddresses } from '../lib/geocoding';
import { cn } from '../lib/cn';

interface SearchBarProps {
  placeholder?: string;
  onSelect: (result: SearchResult) => void;
  className?: string;
  compact?: boolean;
}

export function SearchBar({
  placeholder = 'Search address or paste coordinates',
  onSelect,
  className,
  compact = false,
}: SearchBarProps) {
  const { bookmarks, history, selection, settings } = useGhost();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [remoteResults, setRemoteResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Close on outside click
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  // Debounced address search
  useEffect(() => {
    const trimmed = query.trim();
    abortRef.current?.abort();

    if (trimmed.length < 2 || parseCoordinateInput(trimmed)) {
      setRemoteResults([]);
      setLoading(false);
      return;
    }

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      const results = await searchAddresses(
        trimmed,
        { lat: selection.lat, lng: selection.lng },
        ctrl.signal,
      );
      if (!ctrl.signal.aborted) {
        setRemoteResults(results);
        setLoading(false);
      }
    }, 280);

    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [query, selection.lat, selection.lng]);

  const combined = useMemo<SearchResult[]>(() => {
    const trimmed = query.trim();
    const out: SearchResult[] = [];

    const parsedCoord = parseCoordinateInput(trimmed);
    if (parsedCoord) {
      out.push({
        id: 'parsed-coord',
        label: formatCoordPair(parsedCoord.lat, parsedCoord.lng, settings.coordFormat),
        subtitle: 'Jump directly to coordinate',
        lat: parsedCoord.lat,
        lng: parsedCoord.lng,
        kind: 'coordinate',
      });
    }

    const qLower = trimmed.toLowerCase();

    const matchingBookmarks = bookmarks
      .filter(
        (b) =>
          !qLower ||
          b.label.toLowerCase().includes(qLower) ||
          b.subtitle.toLowerCase().includes(qLower),
      )
      .slice(0, qLower ? 3 : 4)
      .map<SearchResult>((b) => ({
        id: `bm-${b.id}`,
        label: b.label,
        subtitle: b.subtitle || formatCoordPair(b.lat, b.lng, settings.coordFormat, settings.privacyMaskCoords),
        lat: b.lat,
        lng: b.lng,
        kind: 'bookmark',
      }));
    out.push(...matchingBookmarks);

    if (!qLower) {
      const seen = new Set<string>(matchingBookmarks.map((m) => `${m.lat.toFixed(4)},${m.lng.toFixed(4)}`));
      const recents: SearchResult[] = [];
      for (const h of history) {
        if (typeof h.lat !== 'number' || typeof h.lng !== 'number') continue;
        const k = `${h.lat.toFixed(4)},${h.lng.toFixed(4)}`;
        if (seen.has(k)) continue;
        seen.add(k);
        recents.push({
          id: `hist-${h.id}`,
          label: h.label,
          subtitle: h.detail,
          lat: h.lat,
          lng: h.lng,
          kind: 'history',
        });
        if (recents.length >= 3) break;
      }
      out.push(...recents);
    }

    out.push(...remoteResults);
    return out;
  }, [bookmarks, history, query, remoteResults, settings.coordFormat, settings.privacyMaskCoords]);

  useEffect(() => {
    setActiveIndex(0);
  }, [combined.length, query]);

  const handlePick = (result: SearchResult) => {
    onSelect(result);
    setQuery('');
    setOpen(false);
    setRemoteResults([]);
    inputRef.current?.blur();
  };

  return (
    <div ref={containerRef} className={cn('relative w-full', className)}>
      <div
        className={cn(
          'flex items-center gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] transition-colors duration-150',
          'focus-within:border-[var(--border-strong)]',
          compact ? 'h-9 px-2.5' : 'h-10 px-3',
        )}
      >
        {loading ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--ink-tertiary)]" />
        ) : (
          <Search className="h-4 w-4 shrink-0 text-[var(--ink-tertiary)]" />
        )}
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActiveIndex((i) => Math.min(combined.length - 1, i + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActiveIndex((i) => Math.max(0, i - 1));
            } else if (e.key === 'Enter' && combined[activeIndex]) {
              e.preventDefault();
              handlePick(combined[activeIndex]);
            } else if (e.key === 'Escape') {
              setOpen(false);
              inputRef.current?.blur();
            }
          }}
          placeholder={placeholder}
          aria-label="Search locations or coordinates"
          className="w-full min-w-0 bg-transparent text-[13.5px] text-[var(--ink)] placeholder:text-[var(--ink-tertiary)] focus:outline-none"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setRemoteResults([]);
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[var(--ink-tertiary)] hover:text-[var(--ink)] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && (combined.length > 0 || (query.trim().length >= 2 && !loading)) && (
        <div
          className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 max-h-[300px] overflow-y-auto scroll-quiet rounded-[10px] border border-[var(--border-strong)] bg-[var(--surface)] py-1 shadow-[var(--shadow-float)]"
          role="listbox"
        >
          {combined.length === 0 ? (
            <div className="px-3.5 py-5 text-center text-[12.5px] text-[var(--ink-secondary)]">
              No matches found. Try an address or coordinates like{' '}
              <span className="font-mono-num text-[var(--ink)]">37.7749, -122.4194</span>.
            </div>
          ) : (
            combined.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={idx === activeIndex}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => handlePick(item)}
                className={cn(
                  'flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors cursor-pointer',
                  idx === activeIndex ? 'bg-[var(--surface-elevated)]' : 'hover:bg-[var(--surface-hover)]',
                )}
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] bg-[var(--surface-elevated)] text-[var(--ink-secondary)]">
                  {item.kind === 'coordinate' ? (
                    <Crosshair className="h-3.5 w-3.5 text-[var(--accent)]" />
                  ) : item.kind === 'bookmark' ? (
                    <BookmarkIcon className="h-3.5 w-3.5" />
                  ) : item.kind === 'history' ? (
                    <Clock className="h-3.5 w-3.5" />
                  ) : (
                    <MapPin className="h-3.5 w-3.5" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-[var(--ink)]">
                    {item.label}
                  </span>
                  <span className="block truncate text-[11.5px] text-[var(--ink-secondary)]">
                    {item.subtitle}
                  </span>
                </span>
                {item.kind === 'coordinate' && (
                  <span className="shrink-0 text-[10.5px] font-medium uppercase tracking-[0.06em] text-[var(--accent)]">
                    Coord
                  </span>
                )}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
