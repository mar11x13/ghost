import { useMemo, useState } from 'react';
import {
  Bookmark as BookmarkIcon,
  Download,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { Bookmark, BookmarkCategory } from '../types/ghost';
import { useGhost } from '../hooks/useGhostStore';
import { exportPointToGpx, formatCoordPair, parseCoordinateInput, triggerFileDownload } from '../lib/geo';
import { SearchBar } from '../components/SearchBar';
import { Button, EmptyState } from '../components/ui';
import { categoryIcon } from './OverviewView';
import { cn } from '../lib/cn';

const FILTERS: Array<{ value: BookmarkCategory | 'all'; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'home', label: 'Home' },
  { value: 'work', label: 'Work' },
  { value: 'school', label: 'School' },
  { value: 'library', label: 'Library' },
  { value: 'custom', label: 'Custom' },
];

export function SavedView() {
  const {
    bookmarks,
    selection,
    settings,
    saveBookmark,
    deleteBookmark,
    selectLocation,
    startPointSimulation,
    setActiveTab,
    notify,
  } = useGhost();

  const [filter, setFilter] = useState<BookmarkCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Bookmark | 'new' | null>(null);

  const [label, setLabel] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [category, setCategory] = useState<BookmarkCategory>('custom');
  const [coordInput, setCoordInput] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return bookmarks.filter((b) => {
      if (filter !== 'all' && b.category !== filter) return false;
      if (!q) return true;
      return b.label.toLowerCase().includes(q) || b.subtitle.toLowerCase().includes(q);
    });
  }, [bookmarks, filter, query]);

  const openNew = () => {
    setLabel('');
    setSubtitle('');
    setCategory('custom');
    setCoordInput(`${selection.lat.toFixed(6)}, ${selection.lng.toFixed(6)}`);
    setEditing('new');
  };

  const openEdit = (bm: Bookmark) => {
    setLabel(bm.label);
    setSubtitle(bm.subtitle);
    setCategory(bm.category);
    setCoordInput(`${bm.lat.toFixed(6)}, ${bm.lng.toFixed(6)}`);
    setEditing(bm);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseCoordinateInput(coordInput);
    if (!parsed) {
      notify('Enter valid lat, lng coordinates', 'error');
      return;
    }
    saveBookmark({
      id: editing && editing !== 'new' ? editing.id : undefined,
      label: label.trim() || 'Saved location',
      subtitle: subtitle.trim(),
      category,
      lat: parsed.lat,
      lng: parsed.lng,
    });
    setEditing(null);
    notify(editing === 'new' ? 'Location added' : 'Location updated', 'accent');
  };

  return (
    <div className="h-full overflow-y-auto scroll-quiet pb-[76px] md:pb-8 view-enter">
      <header className="sticky top-0 z-20 border-b border-[var(--border)] solid-chrome safe-pt">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <h1 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--ink)]">
            Saved
          </h1>
          <Button size="sm" variant="primary" onClick={openNew}>
            <Plus className="h-3.5 w-3.5" />
            <span>Add location</span>
          </Button>
        </div>
      </header>

      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-4">
        {/* Search & category filter bar */}
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="flex h-9 flex-1 items-center gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-3">
            <Search className="h-3.5 w-3.5 text-[var(--ink-tertiary)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter saved locations"
              aria-label="Filter saved locations"
              className="w-full bg-transparent text-[13px] text-[var(--ink)] placeholder:text-[var(--ink-tertiary)] focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-1 overflow-x-auto scroll-quiet pb-0.5 sm:pb-0">
            {FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setFilter(f.value)}
                className={cn(
                  'shrink-0 h-8 rounded-[7px] px-2.5 text-[12px] font-medium border transition-colors cursor-pointer',
                  filter === f.value
                    ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                    : 'bg-[var(--surface)] text-[var(--ink-secondary)] border-[var(--border)] hover:text-[var(--ink)]',
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* List */}
        <div className="overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--surface)]">
          {filtered.length === 0 ? (
            <EmptyState
              icon={<BookmarkIcon className="h-4 w-4" />}
              title={query || filter !== 'all' ? 'No matching locations' : 'No saved locations yet'}
              description="Save Home, Work, School, Library, or custom testing coordinates."
              action={
                <Button size="sm" variant="secondary" onClick={openNew}>
                  Add location
                </Button>
              }
            />
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {filtered.map((bm) => {
                const Icon = categoryIcon(bm.category);
                return (
                  <li
                    key={bm.id}
                    className="flex flex-col sm:flex-row sm:items-center gap-3 px-4 py-3.5 transition-colors hover:bg-[var(--surface-hover)]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        selectLocation({
                          lat: bm.lat,
                          lng: bm.lng,
                          label: bm.label,
                          subtitle: bm.subtitle,
                          source: 'bookmark',
                          fly: true,
                          zoom: 15,
                          recordHistory: true,
                        });
                        setActiveTab('map');
                      }}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink-secondary)]">
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-[14px] font-medium text-[var(--ink)]">
                            {bm.label}
                          </span>
                          {bm.isPreset && (
                            <span className="text-[10px] uppercase tracking-[0.06em] text-[var(--ink-tertiary)]">
                              Preset
                            </span>
                          )}
                        </span>
                        <span className="block truncate text-[12px] text-[var(--ink-secondary)]">
                          {bm.subtitle || 'Custom bookmark'}
                        </span>
                        <span className="mt-0.5 block font-mono-num text-[11px] text-[var(--ink-tertiary)]">
                          {formatCoordPair(
                            bm.lat,
                            bm.lng,
                            settings.coordFormat,
                            settings.privacyMaskCoords,
                          )}
                        </span>
                      </span>
                    </button>

                    <div className="flex shrink-0 items-center gap-1 pl-12 sm:pl-0">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          selectLocation({
                            lat: bm.lat,
                            lng: bm.lng,
                            label: bm.label,
                            subtitle: bm.subtitle,
                            source: 'bookmark',
                            fly: true,
                          });
                          startPointSimulation({
                            lat: bm.lat,
                            lng: bm.lng,
                            label: bm.label,
                            subtitle: bm.subtitle,
                          });
                        }}
                      >
                        <Play className="h-3 w-3 fill-current" />
                        <span>Simulate</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => openEdit(bm)}
                        aria-label={`Edit ${bm.label}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          const slug = bm.label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
                          triggerFileDownload(
                            exportPointToGpx(bm.label, bm.lat, bm.lng),
                            `ghost-${slug}.gpx`,
                            'application/gpx+xml',
                          );
                          notify('Exported GPX waypoint');
                        }}
                        aria-label={`Export ${bm.label} as GPX`}
                      >
                        <Download className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          deleteBookmark(bm.id);
                          notify(`Deleted ${bm.label}`);
                        }}
                        aria-label={`Delete ${bm.label}`}
                        className="text-[var(--ink-tertiary)] hover:text-[var(--danger)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Add / Edit Modal Sheet */}
      {editing && (
        <div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[2px] p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editing === 'new' ? 'Add saved location' : 'Edit saved location'}
          onClick={() => setEditing(null)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-[440px] rounded-t-[14px] sm:rounded-[12px] border border-[var(--border-strong)] bg-[var(--surface)] p-5 shadow-[var(--shadow-float)] space-y-4 safe-pb"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-[var(--ink)]">
                {editing === 'new' ? 'Add location' : 'Edit location'}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Close modal"
                className="flex h-8 w-8 items-center justify-center rounded-[7px] text-[var(--ink-tertiary)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11.5px] font-medium text-[var(--ink-secondary)]">
                Look up address
              </label>
              <SearchBar
                compact
                placeholder="Search to auto-fill coordinates"
                onSelect={(res) => {
                  if (!label.trim() && res.kind !== 'coordinate') setLabel(res.label);
                  setSubtitle(res.subtitle);
                  setCoordInput(`${res.lat.toFixed(6)}, ${res.lng.toFixed(6)}`);
                }}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11.5px] font-medium text-[var(--ink-secondary)]">Label</label>
              <input
                type="text"
                required
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Home, Office, Campus…"
                className="h-9 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[13.5px] text-[var(--ink)] focus:outline-none focus:border-[var(--border-strong)]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11.5px] font-medium text-[var(--ink-secondary)]">
                Subtitle / note
              </label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Street or neighborhood (optional)"
                className="h-9 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[13.5px] text-[var(--ink)] focus:outline-none focus:border-[var(--border-strong)]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11.5px] font-medium text-[var(--ink-secondary)]">
                Coordinates (lat, lng)
              </label>
              <input
                type="text"
                required
                value={coordInput}
                onChange={(e) => setCoordInput(e.target.value)}
                placeholder="37.774929, -122.419416"
                className="h-9 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 font-mono-num text-[13px] text-[var(--ink)] focus:outline-none focus:border-[var(--border-strong)]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11.5px] font-medium text-[var(--ink-secondary)]">
                Category
              </label>
              <div className="flex flex-wrap gap-1.5">
                {FILTERS.filter((f) => f.value !== 'all').map((f) => (
                  <button
                    key={f.value}
                    type="button"
                    onClick={() => setCategory(f.value as BookmarkCategory)}
                    className={cn(
                      'h-8 rounded-[7px] px-3 text-[12px] font-medium border cursor-pointer',
                      category === f.value
                        ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                        : 'bg-[var(--bg)] text-[var(--ink-secondary)] border-[var(--border)]',
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save location
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
