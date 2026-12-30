'use client';

import { AlertTriangle, ArrowRight, Bell, CalendarDays, Clock } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { AdminTask } from '@/lib/admin-tasks';
import { cn } from '@/lib/utils';
import { t } from '@/messages';
import { useGuardedNavigate } from './unsaved-changes';

const ICON = { error: AlertTriangle, now: Clock, later: CalendarDays } as const;

function TaskIcon({ tone }: { tone: AdminTask['tone'] }) {
  const Icon = ICON[tone];
  return (
    <Icon
      aria-hidden
      className={cn(
        'h-4 w-4 shrink-0',
        tone === 'error' ? 'text-destructive' : tone === 'later' && 'text-muted-foreground',
      )}
    />
  );
}

/**
 * The admin's open tasks, in the bar of every screen (BR-06 asks for "every screen"). A bell with
 * the count while everything can wait; it also names the first task once that one needs doing now,
 * so it can be read without opening. The list gives the deadline and the way there. It cannot be
 * dismissed: a task leaves when it is done. No tasks, no button.
 */
export function TaskMenu({ tasks }: { tasks: readonly AdminTask[] }) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const pathname = usePathname();
  const router = useRouter();
  const guard = useGuardedNavigate((href) => router.push(href));
  const [first] = tasks;
  if (!first) return null;
  const more = tasks.length - 1;
  const urgent = first.tone !== 'later';
  const label = t('tasks.open', { count: tasks.length, first: first.title });

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          className={cn('min-w-0 px-3', urgent && 'bg-warning/20 hover:bg-warning/30')}
          aria-label={label}
          title={label}
        >
          {/* Rings when the tasks change (the key restarts it), and every few seconds while one
              needs doing now, and the list is closed. */}
          <Bell
            key={tasks.map((task) => task.id).join()}
            aria-hidden
            className={cn(
              'h-4 w-4 shrink-0 origin-top motion-reduce:animate-none',
              urgent ? !open && 'animate-bell' : 'animate-bell-once',
              first.tone === 'error' && 'text-destructive',
            )}
          />
          {urgent ? (
            <>
              <span className="hidden truncate sm:inline">{first.title}</span>
              {more > 0 ? <span className="hidden tabular-nums sm:inline">+{more}</span> : null}
            </>
          ) : null}
          {/* Phones have room for the count only. */}
          <span className={cn('tabular-nums', urgent && 'sm:hidden')}>{tasks.length}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={16}
        aria-labelledby={titleId}
        className="max-h-[--radix-popover-content-available-height] w-[min(24rem,calc(100vw-2rem))] overflow-y-auto p-2"
      >
        <h2 id={titleId} className="px-3 py-2 text-sm font-semibold">
          {t('tasks.title')}
        </h2>
        <ul className="flex flex-col gap-1">
          {tasks.map((task) => (
            <li key={task.id}>
              {pathname.startsWith(task.action.path) ? (
                <div className="flex gap-3 p-3 text-sm">
                  <TaskBody task={task} />
                </div>
              ) : (
                <Link
                  href={task.action.href}
                  onClick={(e) => {
                    guard(e, task.action.href);
                    setOpen(false);
                  }}
                  className="flex gap-3 rounded-md p-3 text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <TaskBody task={task} link />
                </Link>
              )}
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

function TaskBody({ task, link = false }: { task: AdminTask; link?: boolean }) {
  return (
    <>
      <span className="flex h-5 items-center">
        <TaskIcon tone={task.tone} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-2 font-medium">
          {task.title}
          {task.overdue ? <Badge variant="warning">{t('tasks.overdue')}</Badge> : null}
        </span>
        {task.details.map((line) => (
          <span key={line} className="text-muted-foreground">
            {line}
          </span>
        ))}
        {link ? (
          <span className="mt-1 flex items-center gap-1 font-medium text-primary">
            {task.action.label}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </span>
        ) : (
          // The screen that does it is already open.
          <span className="mt-1 text-muted-foreground">{t('tasks.here')}</span>
        )}
      </span>
    </>
  );
}
