import type { Metadata } from "next";
import Link from "next/link";
import { addBackPantryItemAction, toggleItemAction } from "@/app/actions/shopping";
import { EmptyState, PageHeader, Panel } from "@/components/page";
import { AddBackButton, TickRow } from "@/components/shopping/tick";
import { requireMember } from "@/lib/data/access";
import { getShoppingList } from "@/lib/data/shopping";
import { formatWeekRange, WEEKDAY_NAMES, weekdayFromNumber } from "@/lib/dates";

export const metadata: Metadata = { title: "Shopping list" };

export default async function ShoppingPage() {
  const access = await requireMember();
  const list = await getShoppingList(access);
  if (list === null) {
    return (
      <>
        <PageHeader title="Shopping list" />
        <EmptyState title="No list yet">
          <p>Lock next week&apos;s plan and your shopping list appears here, grouped by store and aisle.</p>
          <Link href="/plan/next" className="font-semibold">
            Go to next week&apos;s plan
          </Link>
        </EmptyState>
      </>
    );
  }
  return (
    <>
      <PageHeader
        title="Shopping list"
        subtitle={`For ${formatWeekRange(list.weekStart)} · main shop ${WEEKDAY_NAMES[weekdayFromNumber(list.shopDay)]}`}
      />
      {list.planChanged ? (
        <p role="status" className="rounded-xl bg-highlight px-4 py-3 font-medium text-highlight-foreground">
          The plan changed after this list was made.{" "}
          <Link href={list.fixAt} className="font-semibold text-highlight-foreground underline">
            Lock it again
          </Link>{" "}
          to update the list.
        </p>
      ) : null}
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-2 flex-col gap-6">
          {list.stores.map((store) => (
            <section
              key={store.store}
              aria-label={`${store.label} list by aisle`}
              data-testid="store-section"
              data-store={store.store}
              className="rounded-2xl border bg-card px-5 pt-5 pb-3 sm:px-6"
            >
              <h2 className="text-xl font-bold">
                {store.label} · {store.count} {store.count === 1 ? "item" : "items"}
              </h2>
              {store.aisles.map((aisle) => (
                <div key={aisle.aisle} className="pt-4" data-testid="aisle-group" data-aisle={aisle.aisle}>
                  <h3 className="font-sans text-sm font-semibold tracking-wide text-muted-foreground uppercase">
                    {aisle.aisle}
                  </h3>
                  {aisle.items.map((item) => (
                    <div key={item.id} data-testid="shopping-item" data-name={item.name}>
                      <TickRow action={toggleItemAction} id={item.id} checked={item.bought} label={item.name}>
                        <span className="font-medium">{item.name}</span>{" "}
                        <span className="text-muted-foreground">· {item.amount}</span>
                        <span className="float-right text-sm text-muted-foreground">{item.forDays}</span>
                      </TickRow>
                    </div>
                  ))}
                </div>
              ))}
            </section>
          ))}
          {list.stores.length === 0 ? (
            <p className="text-muted-foreground">Nothing to buy. Everything is already in your pantry.</p>
          ) : null}
        </div>
        <aside className="flex min-w-0 flex-1 flex-col gap-4">
          <Panel title="Already in your pantry" tone="accent">
            <p className="text-sm text-accent-foreground">Skipped from the list</p>
            {list.skipped.length === 0 ? (
              <p className="text-sm">Nothing skipped this week.</p>
            ) : (
              <ul className="flex flex-col">
                {list.skipped.map((item) => (
                  <li
                    key={item.id}
                    data-testid="skipped-item"
                    data-name={item.name}
                    className="flex items-center justify-between gap-2"
                  >
                    <span>
                      {item.name}
                      {item.reason === "staple" ? (
                        <span className="text-sm text-muted-foreground"> · staple</span>
                      ) : null}
                    </span>
                    <AddBackButton action={addBackPantryItemAction} id={item.id} name={item.name} />
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </aside>
      </div>
    </>
  );
}
