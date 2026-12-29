const PAGE_WIDTH: Partial<Record<string, string>> = {
  // Reading columns: day cards, colleagues by dish, one setting per row.
  '/history': 'max-w-4xl',
  '/team': 'max-w-4xl',
  '/admin/settings': 'max-w-4xl',
  // Short tables with a few narrow columns.
  '/admin/master': 'max-w-5xl',
  '/admin/dishes': 'max-w-5xl',
  '/admin/print': 'max-w-6xl print:max-w-none',
  '/admin/registrations': 'max-w-7xl',
  '/system': 'max-w-5xl',
  // Card grid or tree with a side panel; the same width the employee shell uses.
  '/meals': 'max-w-6xl',
  '/admin/org': 'max-w-6xl',
};

export const pageWidth = (pathname: string): string | undefined => PAGE_WIDTH[pathname];
