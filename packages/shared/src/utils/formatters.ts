export function formatCurrency(amount: number, currency = 'INR'): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

export function getDaysRemaining(endDateIso: string): number {
  const diffMs = new Date(endDateIso).getTime() - Date.now();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export function formatDate(dateIso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(dateIso));
}

import { DayOfWeek, DayOperatingHours, WeeklyOperatingHours } from '../types/database';

export const DAYS_ORDER: { key: DayOfWeek; label: string; short: string }[] = [
  { key: 'monday', label: 'Monday', short: 'Mon' },
  { key: 'tuesday', label: 'Tuesday', short: 'Tue' },
  { key: 'wednesday', label: 'Wednesday', short: 'Wed' },
  { key: 'thursday', label: 'Thursday', short: 'Thu' },
  { key: 'friday', label: 'Friday', short: 'Fri' },
  { key: 'saturday', label: 'Saturday', short: 'Sat' },
  { key: 'sunday', label: 'Sunday', short: 'Sun' },
];

export const DEFAULT_WEEKLY_HOURS: WeeklyOperatingHours = {
  monday: { is_closed: false, morning_enabled: true, morning_open: '11:00', morning_close: '15:00', evening_enabled: true, evening_open: '19:00', evening_close: '23:00' },
  tuesday: { is_closed: false, morning_enabled: true, morning_open: '11:00', morning_close: '15:00', evening_enabled: true, evening_open: '19:00', evening_close: '23:00' },
  wednesday: { is_closed: false, morning_enabled: true, morning_open: '11:00', morning_close: '15:00', evening_enabled: true, evening_open: '19:00', evening_close: '23:00' },
  thursday: { is_closed: false, morning_enabled: true, morning_open: '11:00', morning_close: '15:00', evening_enabled: true, evening_open: '19:00', evening_close: '23:00' },
  friday: { is_closed: false, morning_enabled: true, morning_open: '11:00', morning_close: '15:00', evening_enabled: true, evening_open: '19:00', evening_close: '23:00' },
  saturday: { is_closed: false, morning_enabled: true, morning_open: '11:00', morning_close: '15:00', evening_enabled: true, evening_open: '19:00', evening_close: '23:00' },
  sunday: { is_closed: false, morning_enabled: true, morning_open: '11:00', morning_close: '15:00', evening_enabled: true, evening_open: '19:00', evening_close: '23:00' },
};

export function formatTime12h(time24: string): string {
  if (!time24) return '';
  const [hStr, mStr] = time24.split(':');
  let h = Number(hStr);
  const suffix = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${mStr} ${suffix}`;
}

function timeToMinutes(time24: string): number {
  const [h, m] = time24.split(':').map(Number);
  return h * 60 + m;
}

function isWithinWindow(nowMins: number, openStr: string, closeStr: string): boolean {
  const openMins = timeToMinutes(openStr);
  const closeMins = timeToMinutes(closeStr);
  if (closeMins >= openMins) {
    return nowMins >= openMins && nowMins < closeMins;
  }
  // Overnight window (e.g., 19:00 to 01:00)
  return nowMins >= openMins || nowMins < closeMins;
}

export function normalizeDayHours(raw?: Partial<DayOperatingHours>): DayOperatingHours {
  if (!raw) return { ...DEFAULT_WEEKLY_HOURS.monday };
  // Backward compatibility if old single-slot { open, close } was saved
  if (raw.morning_enabled === undefined && raw.open && raw.close) {
    return {
      is_closed: Boolean(raw.is_closed),
      morning_enabled: true,
      morning_open: raw.open,
      morning_close: raw.close,
      evening_enabled: false,
      evening_open: '19:00',
      evening_close: '23:00',
    };
  }
  return {
    is_closed: Boolean(raw.is_closed),
    morning_enabled: raw.morning_enabled ?? true,
    morning_open: raw.morning_open || '11:00',
    morning_close: raw.morning_close || '15:00',
    evening_enabled: raw.evening_enabled ?? true,
    evening_open: raw.evening_open || '19:00',
    evening_close: raw.evening_close || '23:00',
  };
}

export function getStoreOpenStatus(
  weeklyHours?: Partial<WeeklyOperatingHours> | null,
  now: Date = new Date()
): { isOpen: boolean; label: string; todaySummary: string } {
  if (!weeklyHours) {
    return { isOpen: true, label: 'Open Now', todaySummary: 'Open' };
  }

  const jsDayToKey: DayOfWeek[] = [
    'sunday',
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
  ];
  const todayKey = jsDayToKey[now.getDay()];
  const today = normalizeDayHours(weeklyHours[todayKey]);
  const nowMins = now.getHours() * 60 + now.getMinutes();

  const parts: string[] = [];
  if (!today.is_closed) {
    if (today.morning_enabled) {
      parts.push(`${formatTime12h(today.morning_open)} – ${formatTime12h(today.morning_close)}`);
    }
    if (today.evening_enabled) {
      parts.push(`${formatTime12h(today.evening_open)} – ${formatTime12h(today.evening_close)}`);
    }
  }
  const todaySummary = parts.length > 0 ? parts.join('  &  ') : 'Closed Today';

  if (today.is_closed || (!today.morning_enabled && !today.evening_enabled)) {
    return { isOpen: false, label: 'Closed Today', todaySummary };
  }

  if (today.morning_enabled && isWithinWindow(nowMins, today.morning_open, today.morning_close)) {
    return {
      isOpen: true,
      label: `Open · Closes ${formatTime12h(today.morning_close)}`,
      todaySummary,
    };
  }

  if (today.evening_enabled && isWithinWindow(nowMins, today.evening_open, today.evening_close)) {
    return {
      isOpen: true,
      label: `Open · Closes ${formatTime12h(today.evening_close)}`,
      todaySummary,
    };
  }

  // Closed right now — check if opening later today
  if (today.morning_enabled && nowMins < timeToMinutes(today.morning_open)) {
    return {
      isOpen: false,
      label: `Closed · Opens ${formatTime12h(today.morning_open)}`,
      todaySummary,
    };
  }
  if (today.evening_enabled && nowMins < timeToMinutes(today.evening_open)) {
    return {
      isOpen: false,
      label: `Closed · Opens ${formatTime12h(today.evening_open)}`,
      todaySummary,
    };
  }

  return { isOpen: false, label: 'Closed for Today', todaySummary };
}