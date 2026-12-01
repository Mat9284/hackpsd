import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Skip static assets and the download redirect (no session needed there).
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|api/schematics/.*/download|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
