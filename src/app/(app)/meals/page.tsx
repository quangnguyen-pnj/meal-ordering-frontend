import { ScreenGuard } from '@/components/screen-guard';
import { MealsScreen } from '@/components/screens/meals-screen';

export default function MealsPage() {
  return (
    <ScreenGuard href="/meals">
      <MealsScreen />
    </ScreenGuard>
  );
}
