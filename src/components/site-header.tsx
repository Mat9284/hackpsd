import Link from "next/link";
import { Suspense } from "react";
import { UploadIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Logo } from "@/components/logo";
import { MobileNav } from "@/components/mobile-nav";
import { NAV_LINKS } from "@/components/nav-links";
import { SearchForm } from "@/components/search-form";
import { ThemeToggle } from "@/components/theme-toggle";
import { UserMenu } from "@/components/user-menu";
import { getViewer } from "@/lib/auth";

async function ViewerArea() {
  const viewer = await getViewer();
  if (!viewer) {
    return (
      <Button asChild size="sm">
        <Link href="/login">Sign in</Link>
      </Button>
    );
  }
  return (
    <>
      <Button asChild size="sm" variant="secondary" className="hidden sm:inline-flex">
        <Link href="/upload">
          <UploadIcon /> Upload
        </Link>
      </Button>
      <UserMenu user={viewer} />
    </>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4">
        <MobileNav />
        <Logo />
        <nav className="ml-4 hidden items-center gap-1 md:flex">
          {NAV_LINKS.slice(0, 3).map((l) => (
            <Button key={l.href} variant="ghost" size="sm" asChild>
              <Link href={l.href}>{l.label}</Link>
            </Button>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <SearchForm className="hidden w-64 lg:block" />
          <ThemeToggle />
          <Suspense fallback={<Skeleton className="size-8 rounded-full" />}>
            <ViewerArea />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
