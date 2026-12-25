import { redirect } from 'next/navigation';

/** CR 2026-12-25: the weekly registration is part of "Đặt cơm". Old links and bookmarks land there. */
export default function WeekPage() {
  redirect('/meals');
}
