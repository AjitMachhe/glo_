import React, { useEffect, useState } from 'react';
import { Clock, Copy, Save, Sun, Moon } from 'lucide-react';
import {
  DAYS_ORDER,
  DEFAULT_WEEKLY_HOURS,
  DayOfWeek,
  DayOperatingHours,
  WeeklyOperatingHours,
  normalizeDayHours,
} from '@menuorbit/shared';
import { supabase } from '../../lib/supabase';

interface OperatingHoursEditorProps {
  restaurantId: string;
  initialHours?: Partial<WeeklyOperatingHours> | null;
  onSaved?: (hours: WeeklyOperatingHours) => void;
}

export function OperatingHoursEditor({
  restaurantId,
  initialHours,
  onSaved,
}: OperatingHoursEditorProps) {
  const [hours, setHours] = useState<WeeklyOperatingHours>(DEFAULT_WEEKLY_HOURS);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);

  useEffect(() => {
    const normalized = {} as WeeklyOperatingHours;
    DAYS_ORDER.forEach(({ key }) => {
      normalized[key] = normalizeDayHours(initialHours?.[key]);
    });
    setHours(normalized);
  }, [initialHours]);

  const updateDay = (day: DayOfWeek, patch: Partial<DayOperatingHours>) => {
    setHours((prev) => ({
      ...prev,
      [day]: { ...prev[day], ...patch },
    }));
  };

  const copyMondayToAll = () => {
    const mon = { ...hours.monday };
    const updated = {} as WeeklyOperatingHours;
    DAYS_ORDER.forEach(({ key }) => {
      updated[key] = { ...mon };
    });
    setHours(updated);
  };

  const handleSave = async () => {
    setSaving(true);
    setSavedMsg(false);
    const { error } = await supabase
      .from('restaurants')
      .update({ operating_hours: hours })
      .eq('id', restaurantId);

    setSaving(false);
    if (!error) {
      setSavedMsg(true);
      onSaved?.(hours);
      setTimeout(() => setSavedMsg(false), 3000);
    }
  };

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Clock className="h-4 w-4 text-orange-600" />
            Operating Hours (Morning & Evening Shifts)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Set separate lunch and dinner timings (e.g., 11:00 AM – 3:00 PM and 7:00 PM – 11:00 PM).
          </p>
        </div>

        <button
          type="button"
          onClick={copyMondayToAll}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 self-start"
        >
          <Copy className="h-3.5 w-3.5 text-slate-500" />
          Copy Monday to All Days
        </button>
      </div>

      <div className="space-y-3">
        {DAYS_ORDER.map(({ key, label }) => {
          const d = hours[key];
          return (
            <div
              key={key}
              className={`p-4 rounded-xl border transition-colors ${
                d.is_closed
                  ? 'bg-slate-50 border-slate-200 opacity-75'
                  : 'bg-white border-slate-200'
              }`}
            >
              <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                {/* Day Name & Full Day Closed Toggle */}
                <div className="flex items-center justify-between xl:w-44 shrink-0">
                  <span className="font-bold text-sm text-slate-900">{label}</span>
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!d.is_closed}
                      onChange={(e) => updateDay(key, { is_closed: !e.target.checked })}
                      className="rounded text-orange-600 focus:ring-orange-500"
                    />
                    {d.is_closed ? (
                      <span className="text-rose-600 font-semibold">Closed</span>
                    ) : (
                      <span className="text-emerald-700 font-semibold">Open</span>
                    )}
                  </label>
                </div>

                {/* Morning & Evening Shift Inputs */}
                {!d.is_closed && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 flex-1">
                    {/* Morning / Lunch Session */}
                    <div
                      className={`flex flex-wrap items-center gap-2 p-2.5 rounded-lg border ${
                        d.morning_enabled
                          ? 'bg-amber-50/40 border-amber-200/80'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer min-w-[92px]">
                        <input
                          type="checkbox"
                          checked={d.morning_enabled}
                          onChange={(e) => updateDay(key, { morning_enabled: e.target.checked })}
                          className="rounded text-orange-600"
                        />
                        <Sun className="h-3.5 w-3.5 text-amber-500" />
                        Morning
                      </label>

                      {d.morning_enabled ? (
                        <div className="flex items-center gap-1.5 text-xs">
                          <input
                            type="time"
                            value={d.morning_open}
                            onChange={(e) => updateDay(key, { morning_open: e.target.value })}
                            className="px-2 py-1 border border-slate-300 rounded-md bg-white text-slate-800 font-medium"
                          />
                          <span className="text-slate-400">to</span>
                          <input
                            type="time"
                            value={d.morning_close}
                            onChange={(e) => updateDay(key, { morning_close: e.target.value })}
                            className="px-2 py-1 border border-slate-300 rounded-md bg-white text-slate-800 font-medium"
                          />
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 italic">Closed in morning</span>
                      )}
                    </div>

                    {/* Evening / Dinner Session */}
                    <div
                      className={`flex flex-wrap items-center gap-2 p-2.5 rounded-lg border ${
                        d.evening_enabled
                          ? 'bg-indigo-50/40 border-indigo-200/80'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer min-w-[92px]">
                        <input
                          type="checkbox"
                          checked={d.evening_enabled}
                          onChange={(e) => updateDay(key, { evening_enabled: e.target.checked })}
                          className="rounded text-orange-600"
                        />
                        <Moon className="h-3.5 w-3.5 text-indigo-500" />
                        Evening
                      </label>

                      {d.evening_enabled ? (
                        <div className="flex items-center gap-1.5 text-xs">
                          <input
                            type="time"
                            value={d.evening_open}
                            onChange={(e) => updateDay(key, { evening_open: e.target.value })}
                            className="px-2 py-1 border border-slate-300 rounded-md bg-white text-slate-800 font-medium"
                          />
                          <span className="text-slate-400">to</span>
                          <input
                            type="time"
                            value={d.evening_close}
                            onChange={(e) => updateDay(key, { evening_close: e.target.value })}
                            className="px-2 py-1 border border-slate-300 rounded-md bg-white text-slate-800 font-medium"
                          />
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 italic">Closed in evening</span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-end gap-3 pt-2">
        {savedMsg && (
          <span className="text-xs font-semibold text-emerald-600">
            ✓ Morning & evening hours saved!
          </span>
        )}
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700 disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Saving Hours...' : 'Save Operating Hours'}
        </button>
      </div>
    </div>
  );
}