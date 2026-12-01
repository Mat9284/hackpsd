import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

// supabase/setup.sql is the copy-paste version of the migrations for people
// setting up through the Supabase dashboard. Keep it in sync.
it("supabase/setup.sql contains every migration, in order", () => {
  const dir = join(process.cwd(), "supabase/migrations");
  const setup = readFileSync(join(process.cwd(), "supabase/setup.sql"), "utf8");
  let cursor = 0;
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    const body = readFileSync(join(dir, file), "utf8");
    const at = setup.indexOf(body, cursor);
    expect(at, `${file} missing or out of order — regenerate with: npm run db:setup-sql`).toBeGreaterThanOrEqual(0);
    cursor = at + body.length;
  }
});
