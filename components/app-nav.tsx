"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/week", label: "This week", match: ["/week", "/tonight"] },
  { href: "/plan/next/check-in", label: "Plan next week", match: ["/plan"] },
  { href: "/shopping", label: "Shopping", match: ["/shopping"] },
  { href: "/prep", label: "Prep", match: ["/prep"] },
  { href: "/recipes", label: "Recipes", match: ["/recipes"] },
  { href: "/family", label: "Family", match: ["/family"] },
] as const;

export function AppNav() {
  const pathname = usePathname();
  return (
    <ul className="flex flex-row flex-wrap gap-1 md:flex-col">
      {NAV_ITEMS.map((item) => {
        const current = item.match.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={current ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center rounded-lg px-3 py-2 no-underline",
                current ? "bg-accent font-semibold text-accent-foreground" : "text-foreground hover:bg-muted",
              )}
            >
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
