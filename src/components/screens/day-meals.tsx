'use client';

import { isoWeekdayOf } from '@meal/shared';
import { vi } from '@/messages';

export const weekdayName = (date: string) =>
  vi.weekdays[isoWeekdayOf(date) as keyof typeof vi.weekdays];

/** "T2" … "CN", for day tabs on phones. */
export const weekdayShort = (date: string) =>
  vi.weekdaysShort[isoWeekdayOf(date) as keyof typeof vi.weekdaysShort];
