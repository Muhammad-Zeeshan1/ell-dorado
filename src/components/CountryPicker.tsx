import React, { useMemo, useState, useEffect, useRef } from "react";
import { ChevronDown, Search, Check, X, Globe } from "lucide-react";
import { COUNTRIES } from "../lib/constants";
import type { CountryOption } from "../types/orbit";

interface CountryPickerProps {
  value: string;
  onChange: (country: CountryOption) => void;
  variant?: "default" | "underline";
  label?: string;
  showDialInList?: boolean;
}

/**
 * Clean searchable Country Picker.
 * Closed trigger displays ONLY the country name (e.g. "Pakistan") — no cluttered +92/+1/+36 prefixes.
 * Clicking opens a searchable list to choose any country.
 */
export const CountryPicker: React.FC<CountryPickerProps> = ({
  value,
  onChange,
  variant = "default",
  label,
  showDialInList = false,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(
    () => COUNTRIES.find((c) => c.name === value) || COUNTRIES[0],
    [value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COUNTRIES;
    return COUNTRIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.iso.toLowerCase().includes(q) ||
        (c.search && c.search.toLowerCase().includes(q)) ||
        (showDialInList && c.code.includes(q))
    );
  }, [query, showDialInList]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open]);

  return (
    <div className="w-full">
      {label && (
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
          {label}
        </label>
      )}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`w-full flex items-center justify-between gap-2 text-left transition-colors cursor-pointer min-h-[44px] ${
          variant === "underline"
            ? "border-b border-slate-300 dark:border-slate-700 bg-transparent px-1 py-2.5 hover:border-orange-500"
            : "rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1a2230] px-3.5 py-2.5 hover:border-orange-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/30"
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Globe className="w-4 h-4 text-slate-400 shrink-0" />
          <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
            {selected.name}
          </span>
        </span>
        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-orbit-pop flex flex-col max-h-[80vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                Select country
              </h3>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 border-b border-slate-100 dark:border-slate-800">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search country..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-100 dark:bg-[#1a2230] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/40"
                />
              </div>
            </div>

            <div className="overflow-y-auto orbit-scroll divide-y divide-slate-100 dark:divide-slate-800/70">
              {filtered.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-500">
                  No country found for &ldquo;{query}&rdquo;
                </div>
              ) : (
                filtered.map((country) => {
                  const isActive = country.name === selected.name;
                  return (
                    <button
                      key={country.iso + country.name}
                      type="button"
                      onClick={() => {
                        onChange(country);
                        setOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-3 px-4 py-3 text-left transition-colors cursor-pointer ${
                        isActive
                          ? "bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300"
                          : "hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-800 dark:text-slate-100"
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <span className="w-8 h-6 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-mono font-semibold flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0">
                          {country.iso}
                        </span>
                        <span className="text-sm font-medium truncate">{country.name}</span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0">
                        {showDialInList && (
                          <span className="text-xs font-mono text-slate-400">{country.code}</span>
                        )}
                        {isActive && <Check className="w-4 h-4 text-orange-600 dark:text-orange-400" />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
