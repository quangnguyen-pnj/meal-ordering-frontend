import { redirect } from 'next/navigation';

/** CR 2026-12-25: today is part of "Đặt cơm". Old links and bookmarks land there. */
export default function TodayPage() {
  redirect('/meals');
}
