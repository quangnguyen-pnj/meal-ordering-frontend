import { t } from '@/messages';

/**
 * BR-14: the caterer changed the dish and the meal moved to the new one. Nothing is asked of the
 * person and no meal is lost, so it is one small grey line right under the name of the dish they
 * will eat, worded the same everywhere: no bold, no icon (product owner, 2026-12-30).
 */
export function ReplacedNote({ from }: { from: string }) {
  return (
    <span className="block text-xs font-normal text-muted-foreground">
      {t('meals.replaced.note', { from })}
    </span>
  );
}
