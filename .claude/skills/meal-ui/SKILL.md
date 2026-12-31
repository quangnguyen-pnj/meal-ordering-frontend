---
name: meal-ui
description: The design rules of the PNJP Meal Ordering web app, distilled from the "Đặt cơm" screen (/meals) and the product owner's corrections to it. Use for any work in this repository that designs, redesigns, restyles, reviews or builds a screen, dialog, sheet, form, table or component, for employees or admins, even a small one.
---

# Meal ordering UI

The reference screen is `/meals`: `src/components/screens/meals-screen.tsx` and `src/components/meals/*`. Open the closest existing screen before drawing a new one, and reuse its parts.

These rules win over general design skills. The code wins over this file: if a class or component named here has changed, follow the code and correct this file.

## 1. Decide first

Answer these before any markup. If the code and `docs/plan.md` do not answer one and it changes the design, ask.

1. **Who uses it, on what?**
   - _Employee screens_: workers with little computer experience, on the unit's shared Android tablet or a shared laptop. One task, few words, large targets, tiles and cards.
   - _Admin screens_: office staff who compare many rows. Tables, filters and denser layouts are right. Do not turn a comparison table into cards on desktop.
2. **What is the one thing to do here?** It gets the only primary button in its zone. If two actions seem primary, one of them is secondary.
3. **What can be left out?** Internal terms (dự trù, chốt, đối chiếu) stay off employee screens or go behind a link that opens a sheet.
4. **What states exist?** Loading, empty, error, locked, unsaved, saved, needs action. List them; section 6 says how each looks.

## 2. Page frame

- **Header:** `CardTitle` (the page's only `<h1>`) and one `CardDescription` line. Usually through `<Card variant="page">`, which has no surface of its own.
- **Width:** set in `src/components/app-shell/page-width.ts`, never on the screen. Reading columns `max-w-4xl`, short tables `max-w-5xl`, tile grids `max-w-6xl`; data-heavy screens stay full width.
- **Shell:** `usesEmployeeShell` picks it by role: tabs for employees, sidebar for admins. A screen never draws its own navigation.
- **Order:** what needs action, then what is true now, then the work, then links to secondary detail.

## 3. Type

Use the app's scale. "It is for workers" is not a reason for bigger text: that was tried on `/meals`, `/team` and `/history` and rejected because they stopped matching the other pages. **Make the touch target larger, not the text.**

| Use                                      | Class                                       |
| ---------------------------------------- | ------------------------------------------- |
| Page title, success title                | `text-xl font-semibold`                     |
| Section heading                          | `text-base font-semibold`, or `font-medium` |
| Body, item names, buttons, tabs          | `text-sm` (`font-medium` / `font-semibold`) |
| Dates, codes, status lines, small labels | `text-xs`                                   |
| Numbers that change or line up           | add `tabular-nums`                          |

Rank text by weight and by `text-muted-foreground` before reaching for another size. A big number (`text-2xl` and up) is only for a figure that is the point of the block: an admin summary, a countdown.

## 4. Surfaces, spacing, colour

**Group with fill, shadow and space, not borders.** Three levels are enough:

| Level               | Look                                                            |
| ------------------- | --------------------------------------------------------------- |
| Page                | `bg-canvas` (from `body`)                                       |
| Zone on the page    | `rounded-xl bg-card p-4 shadow-block sm:p-5`                    |
| Group inside a zone | `rounded-lg bg-muted/50` (or `/60`) `p-3`, no shadow            |
| Item inside a group | `rounded-lg bg-card p-3 shadow-block`                           |
| Floating            | `shadow-raised` (menus), `shadow-overlay` (dialogs, sticky bar) |

- Fields keep a visible edge through `fieldSurface` (`ui/field.ts`). A light line is acceptable inside a table.
- **Space shows what belongs together:** `gap-6` between zones, `gap-4`/`gap-5` inside a zone, `gap-3` between tiles, `gap-1`/`gap-2` between a label and its value. The gap around a group is always larger than the gaps in it.
- **Colour has one meaning each:** `primary` = selected or the main action; `success` = saved or yes; `warning` = not saved or needs attention; `destructive` = wrong, lost or cancelled; `muted` = locked, empty or secondary. Use tokens, never raw hex or palette classes, with one exception: the icon of a warning is `text-yellow-700`, because the `warning` token is too bright for an icon and black does not stand out.
- **Dish types** take their colour from master data (`type.color`): a `h-2.5 w-2.5 rounded-full` dot and the type name in that colour, then the dish name (`dishNameOf`). Never map a type to a fixed colour or icon, and never design around food photos: there are none.
- State is never colour alone: add an icon or a word.

## 5. Touch, icons, words

- Targets are 44 px (`h-11`, the default `Button`; `min-h-11` for tabs and toggles) from `sm` up. Repeated controls inside a narrow tile may drop to `h-8` below `sm`.
- When a whole tile is tappable, make the whole tile the button.
- **An icon that must catch the eye is bigger, bolder and coloured.** In a warning that asks for action: `<TriangleAlert className="h-6 w-6 text-yellow-700" strokeWidth={2.25} />` (`meals/reselect-alert.tsx`). The default size, stroke and black were tried there and went unnoticed.
- Other icons are lucide, `h-4 w-4`, always beside a word. An icon-only button needs an `aria-label` and a meaning everybody knows (−, +, close).
- All copy is Vietnamese in `src/messages/vi.ts`. Short verbs on buttons ("Xem lại & lưu", "Hoàn tác"). Say it once: no helper text, badge or block that repeats what a nearby control already says. A "Quét thẻ để đặt cơm" block above the login form was removed for that reason.
- Give the fact that matters to the reader: "Đổi được đến 08:00 · còn 42 phút", not the name of the rule.

## 6. States

| State           | Pattern                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Loading         | `Skeleton` shaped like the content, `LoadingRows`; `Refreshing` keeps old data dimmed                                                                                                                                                                                                                                                                                                                                                                                                           |
| Empty           | One `text-sm text-muted-foreground` sentence; the next step if there is one                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Selected        | `bg-primary/10 ring-2 ring-primary` + `CircleCheck` on a tile; solid `bg-primary` on a day or tab                                                                                                                                                                                                                                                                                                                                                                                               |
| Not saved       | `bg-warning` dot + "Chưa lưu" on the item, and the count in the action bar                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Saved           | `CircleCheck` in `text-success` + the value                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Locked          | `Lock` + "Đã khóa"; show the value, remove the controls (do not leave them disabled)                                                                                                                                                                                                                                                                                                                                                                                                            |
| Needs action    | `Alert variant="warning"` at the top with the large warning icon (section 5): what happened, by when, and a button that goes to the exact place. Several at once: say what happened once, then one short block and one button each; from three up, show the two most urgent and put the rest behind "Xem thêm n", with the total in the first sentence. Give a deadline its own labelled line with the date ("Hạn chọn lại: 08:00 ngày 31/12"), never a bare "trước 08:00" at the end of a line |
| Changed for you | A `text-xs text-muted-foreground` line under the item's name, no bold, icon, box or "Đã xem" (`meals/replaced-note.tsx`): the name stays the strongest text. Say who did it ("Nhà ăn đổi món"): "Đổi món" alone read like the person's own action. A box at the top is only for something to do                                                                                                                                                                                                 |
| Error           | `Alert variant="destructive"` next to what failed (inside the dialog if it failed there), via `apiErrorText`                                                                                                                                                                                                                                                                                                                                                                                    |
| Small success   | Toast                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Task completed  | A success view listing what the server actually saved, not what was sent                                                                                                                                                                                                                                                                                                                                                                                                                        |

Ask for the same thing in one place only.

## 7. Interaction

- **Fewest steps.** Merge steps that answer the same question: choosing a dish already chooses the day.
- **The screen never moves by itself** after a choice. Auto-advancing to the next day was rejected: the person may still want another dish or portion.
- **Do not assume limits the rules do not have.** Several dishes and portions a day are valid (BR-20), so no radio-button behaviour.
- **Never show a choice the person did not make.** While a meal waits for a new choice, "Không đặt cơm" is not marked as chosen, although the day has 0 portions. The review does not say "Bỏ" for a dish the caterer already took off.
- **A repeated tap must not lose work.** Tapping a chosen tile does nothing; removing is its own control (−).
- **Several edits, one save:** draft state, then a sticky bar with the unsaved count, "Hoàn tác" and one primary button. On employee screens that button opens a review of only what changed (Mới / Đổi / Bỏ), then one confirm.
- **While saving:** disable the button and change its label to "Đang lưu…". If part of a save is refused, keep the other edits.
- **Leaving with unsaved edits asks first:** `useReportUnsaved` and `useUnsavedChanges`.
- **A scanner is a keyboard** that types digits and then Enter, on any signed-in screen. Avoid number fields on employee screens (use − / + buttons).
- **Shared devices:** nothing personal may outlive the session. Sessions with `autoSignOut` sign out when idle and after a success view.

## 8. Which part to use

| Need                         | Use                                                                                                                                                                                                                    |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2–3 exclusive views          | Segmented control: `rounded-lg bg-muted p-1`, active `bg-card text-primary shadow-block` (week buttons in `meals-screen.tsx`). Its text never depends on which view is open: the buttons would change size when tapped |
| Pick a day and see its state | `meals/day-strip.tsx`                                                                                                                                                                                                  |
| Pick items with a quantity   | `meals/dish-tile.tsx`; `ui/quantity-stepper.tsx` on admin screens                                                                                                                                                      |
| Short question or review     | `AppDialog`; `useConfirm` for yes / no                                                                                                                                                                                 |
| Secondary, read-only detail  | `Sheet` on the right, with a card per day or item (`meals/forecast-sheet.tsx`)                                                                                                                                         |
| Status in a list             | `Badge`                                                                                                                                                                                                                |
| Names or short facts         | Chips: `rounded-md bg-muted/70 px-2.5 py-1 text-sm`                                                                                                                                                                    |
| Select, table, tabs, fields  | `ResponsiveSelect` and `src/components/ui/*`; add missing ones with shadcn                                                                                                                                             |

**`SheetContent` has no padding of its own.** Give the header `px-5 pb-4 pr-14 pt-5` (room for the close button) and the body `flex-1 overflow-y-auto bg-canvas px-5 py-4`. Do not put a wide table in a sheet: it overflows.

## 9. Before calling it done

Look at the real screen in the browser, with realistic data, not only at the code:

- [ ] 375, 768×1024, 1024×768 and 1366×768: no sideways page scroll, no cut-off names, no wrapped button or counter text.
- [ ] Every state from section 1 was seen, **including open sheets and dialogs with data in them**. An unpadded sheet once shipped because it had only been opened empty.
- [ ] Beside another page of the app, the title, body text, radius and spacing match.
- [ ] One primary button per zone; nothing on the page says the same thing twice.
- [ ] Long Vietnamese dish names wrap well; a quantity of 10 or more fits.
- [ ] Keyboard focus is visible, and the headings and `aria-label`s make sense read aloud.
- [ ] `pnpm lint && pnpm typecheck && pnpm test` pass, with a test for each new behaviour.
- [ ] Say what was not checked (a real tablet, a real scanner).

## Keeping this file useful

When the product owner corrects a design, fix the screen, then add or change the rule here in the same change, with the reason in a few words. Record the decision itself in `docs/decisions.md`. Remove rules that no longer match the app.
