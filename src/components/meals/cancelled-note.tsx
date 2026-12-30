import type { MyDayView } from '@/lib/api-types';
import { CircleX } from 'lucide-react';
import { cancelledMeals } from '@/lib/registration-draft';
import { cn, formatVnTime } from '@/lib/utils';
import { t } from '@/messages';

/**
 * BR-14: why a locked day has no meal, or fewer: the dish was removed and nothing was chosen again
 * before the lock. A plain line inside the day, not an alert: nothing can be done any more.
 */
export function CancelledNote({ day, className }: { day: MyDayView; className?: string }) {
  const meals = cancelledMeals(day);
  if (meals.length === 0) return null;
  return (
    <p className={cn('flex items-start gap-2 text-sm', className)}>
      <CircleX className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden />
      <span>
        {t('meals.cancelled.dish')}{' '}
        <strong className="font-semibold">{meals.map((m) => m.displayName).join(', ')}</strong>{' '}
        {t('meals.cancelled.removed')}{' '}
        <strong className="font-semibold">{t('meals.cancelled.cancelled')}</strong>{' '}
        {t('meals.cancelled.why', { lock: formatVnTime(day.lockAt) })}
      </span>
    </p>
  );
}
