import { Suspense } from "react";
import { signOutAction } from "@/app/login/actions";
import { AppNav } from "@/components/app-nav";
import { PageSkeleton } from "@/components/page";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <nav
        aria-label="Main"
        className="flex flex-col gap-4 border-b bg-card px-4 py-4 md:w-60 md:shrink-0 md:gap-6 md:border-r md:border-b-0 md:px-6 md:py-8"
      >
        <p className="font-heading text-2xl font-bold text-primary">Weekly Table</p>
        <Suspense fallback={null}>
          <AppNav />
        </Suspense>
        <form action={signOutAction} className="md:mt-auto">
          <button
            type="submit"
            className="flex min-h-11 items-center rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-muted"
          >
            Sign out
          </button>
        </form>
      </nav>
      <main className="min-w-0 flex-1 px-4 py-8 sm:px-8 md:px-10 md:py-12">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
          <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
        </div>
      </main>
    </div>
  );
}
