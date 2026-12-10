/**
 * Full-height search sheet.
 *
 * Client-side filter over the already-cached /services list — the backend
 * doesn't expose a `q=` parameter yet and adding one is a separate ticket.
 * Given the catalogue size (dozens, not thousands), a substring match
 * against name + description is indistinguishable from server search in
 * practice, and it means Home stays a fully offline-tolerant surface: the
 * services list is already prefetched, so search works even on flaky
 * connectivity.
 *
 * Recent queries are persisted in localStorage; a short list is shown when
 * the input is empty. Popular queries are hardcoded for beta — once we
 * have booking data we can replace with a real popularity endpoint.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useLockBodyScroll } from "@/hooks/useLockBodyScroll";
import { motion } from "framer-motion";
import { ArrowLeft, Search, X, Clock, TrendingUp } from "lucide-react";
import { LoadingRegion } from "@/components/skeletons/LoadingRegion";
import { SearchResultSkeleton } from "@/components/skeletons/ListRowSkeletons";
import { useServices } from "@/hooks/useApi";
import { useServiceSheet } from "@/lib/service-sheet-context";
import { TilePrice } from "@/components/TilePrice";
import { NotifyMeButton } from "@/components/NotifyMeButton";
import { useTileComingSoonTap } from "@/hooks/useTileComingSoonTap";
import { useTileState } from "@/hooks/useTileState";
import { TILE_UNAVAILABLE_IN_AREA_TEXT } from "@/lib/tile-price-state";
import { toPlainText } from "@/lib/markdown-text";
import { pushBackInterceptor } from "@/lib/back-interceptor";

const RECENT_KEY = "sc_recent_searches";
const RECENT_MAX = 5;
const POPULAR_TERMS = ["deep clean", "haircut", "electrician", "tap repair", "AC service"];

function getRecent(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function pushRecent(term: string) {
  if (typeof window === "undefined") return;
  const trimmed = term.trim().toLowerCase();
  if (!trimmed) return;
  try {
    const existing = getRecent().filter((t) => t !== trimmed);
    const next = [trimmed, ...existing].slice(0, RECENT_MAX);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // Silently no-op — search still works, just doesn't remember.
  }
}

interface SearchSheetProps {
  onClose: () => void;
}

export function SearchSheet({ onClose }: SearchSheetProps) {
  // Sheets are mounted only while open, so locking on mount is the same as
  // locking on open. Without this the page scrolls behind the backdrop.
  useLockBodyScroll(true);

  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState<string[]>(() => getRecent());
  const { data: services, isLoading } = useServices();
  const { openService } = useServiceSheet();
  const inputRef = useRef<HTMLInputElement>(null);

  // SVC-508 item 11: Android back closes search instead of reaching the
  // router underneath, the same as ServiceSheet. Registered once for the
  // sheet's life, so the stack order holds: anything opened above search
  // (a Notify me dialog) registers later and claims back first. A result tap
  // closes search before the service sheet opens (SVC-290), so the two are
  // never both on the stack. The ref keeps a fresh `onClose` (SearchBar
  // passes an inline one) without re-registering on every render, which
  // would move search back to the top.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  useEffect(
    () =>
      pushBackInterceptor(() => {
        onCloseRef.current();
        return true;
      }),
    [],
  );

  // Autofocus after the enter animation finishes — focusing during the
  // motion transition on mobile can throw the keyboard up mid-slide and
  // land it on top of a still-animating sheet.
  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 250);
    return () => clearTimeout(t);
  }, []);

  const trimmed = query.trim().toLowerCase();

  const results = useMemo(() => {
    if (!trimmed || !services) return [];
    return services.filter(
      (s) =>
        s.name.toLowerCase().includes(trimmed) ||
        // SVC-430: the description is markdown; search what a reader sees.
        toPlainText(s.description).toLowerCase().includes(trimmed) ||
        s.categoryName.toLowerCase().includes(trimmed),
    );
  }, [trimmed, services]);

  const handleSuggestionTap = (term: string) => {
    setQuery(term);
    pushRecent(term);
    setRecent(getRecent());
  };

  const handleResultTap = (serviceId: string) => {
    // Persist the query only when the user actually engages with a result —
    // typing something and abandoning it shouldn't pollute their recents.
    pushRecent(query);
    setRecent(getRecent());
    // Close the search sheet first (SVC-290): the service sheet slides up
    // over Home, not over search, so search has to lift before the service
    // sheet lands.
    onClose();
    openService(serviceId);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 mx-auto flex max-w-md flex-col bg-background"
    >
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-border bg-card px-3">
        <button
          onClick={onClose}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary"
          aria-label="Close search"
        >
          <ArrowLeft className="h-4 w-4 text-foreground" />
        </button>
        <div className="flex flex-1 items-center gap-2 rounded-xl border border-border bg-card px-3 py-2">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search for services..."
            className="flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:appearance-none"
            enterKeyHint="search"
          />
          {query && (
            <button
              onClick={() => setQuery("")}
              className="text-muted-foreground"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {trimmed ? (
          <ResultsList
            results={results}
            isLoading={isLoading}
            query={query}
            onResultTap={handleResultTap}
          />
        ) : (
          <SuggestionsList
            recent={recent}
            onSuggestionTap={handleSuggestionTap}
            onClear={() => {
              try {
                localStorage.removeItem(RECENT_KEY);
              } catch {
                // ignore
              }
              setRecent([]);
            }}
          />
        )}
      </div>
    </motion.div>
  );
}

function SuggestionsList({
  recent,
  onSuggestionTap,
  onClear,
}: {
  recent: string[];
  onSuggestionTap: (term: string) => void;
  onClear: () => void;
}) {
  return (
    <div className="p-4">
      {recent.length > 0 && (
        <section className="mb-6">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Recent
            </h3>
            <button onClick={onClear} className="text-xs text-primary">
              Clear
            </button>
          </div>
          <ul className="flex flex-col">
            {recent.map((term) => (
              <li key={term}>
                <button
                  onClick={() => onSuggestionTap(term)}
                  className="flex w-full items-center gap-3 py-2.5 text-left"
                >
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm text-foreground capitalize">{term}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Popular
        </h3>
        <ul className="flex flex-col">
          {POPULAR_TERMS.map((term) => (
            <li key={term}>
              <button
                onClick={() => onSuggestionTap(term)}
                className="flex w-full items-center gap-3 py-2.5 text-left"
              >
                <TrendingUp className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm text-foreground capitalize">{term}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

interface SearchResult {
  id: string;
  name: string;
  description: string;
  price: number;
  duration: string;
}

function ResultsList({
  results,
  isLoading,
  query,
  onResultTap,
}: {
  results: SearchResult[];
  isLoading: boolean;
  query: string;
  onResultTap: (serviceId: string) => void;
}) {
  if (isLoading) {
    return (
      <LoadingRegion className="flex flex-col divide-y divide-border px-4">
        {[0, 1, 2, 3, 4].map((i) => (
          <SearchResultSkeleton key={i} />
        ))}
      </LoadingRegion>
    );
  }
  if (results.length === 0) {
    return (
      <p className="py-12 text-center text-sm text-muted-foreground">
        No services match &ldquo;{query}&rdquo;.
      </p>
    );
  }
  return (
    <ul className="flex flex-col divide-y divide-border px-4">
      {results.map((s) => (
        <ResultRow key={s.id} service={s} onTap={() => onResultTap(s.id)} />
      ))}
    </ul>
  );
}

/**
 * One result. Its own component so it can hold the SVC-419 tap hook.
 *
 * A `div role="button"`, as in ServiceCard, not a `<button>`: SVC-484's
 * Notify me is a button of its own inside the row, and a button can't hold
 * one. Enter / Space open it like a click.
 */
function ResultRow({ service: s, onTap }: { service: SearchResult; onTap: () => void }) {
  const trackComingSoonTap = useTileComingSoonTap(s);
  // SVC-508: search keeps every match; one no SP covers here says so plainly.
  const unavailable = useTileState(s).state.kind === "coming-soon";
  const handleOpen = () => {
    trackComingSoonTap();
    onTap();
  };
  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      handleOpen();
    }
  };
  return (
    <li>
      <div
        role="button"
        tabIndex={0}
        onClick={handleOpen}
        onKeyDown={handleKeyDown}
        className="flex w-full cursor-pointer items-start gap-3 rounded-lg py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent">
          <Search className="h-4 w-4 text-primary" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">{s.name}</p>
          <p className="truncate text-xs text-muted-foreground">{toPlainText(s.description)}</p>
          {/* SVC-484: under the name, not in the narrow status column. */}
          <NotifyMeButton service={s} className="mt-1.5" />
        </div>
        {/* SVC-415: max-w so a wrapped status can't squeeze the name. */}
        {unavailable ? (
          // SVC-508 F2: rounded-lg (SVC-526) + centred, so the label wrapping to two
          // lines at phone width stays a tidy tag.
          <span className="max-w-[7rem] shrink-0 rounded-lg bg-secondary px-2 py-0.5 text-center text-xs font-medium text-muted-foreground">
            {TILE_UNAVAILABLE_IN_AREA_TEXT}
          </span>
        ) : (
          <TilePrice
            service={s}
            className="max-w-[7rem] shrink-0 text-right"
            labelClassName="text-xs text-muted-foreground"
            priceClassName="text-sm font-semibold text-primary"
            statusClassName="text-xs font-medium text-muted-foreground"
          />
        )}
      </div>
    </li>
  );
}
