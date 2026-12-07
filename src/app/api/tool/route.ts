import { NextResponse } from "next/server";
import { z } from "zod";
import { guardedContext } from "@/lib/ai/brain";
import { runTool } from "@/lib/ai/tools";

export const dynamic = "force-dynamic";

/** Buttons on the skill screens run the same tools Tuah uses. Only these may be called directly. */
const ALLOWED = new Set([
  "add_chore", "complete_chore", "add_to_shopping_list", "mark_bought", "set_pantry_qty",
  "log_service", "set_reminder", "complete_reminder", "add_event", "set_location", "restock", "get_spending",
]);

const Body = z.object({
  memberId: z.string().min(1),
  tool: z.string().min(1),
  args: z.record(z.string(), z.unknown()).default({}),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !ALLOWED.has(parsed.data.tool)) {
    return NextResponse.json({ error: "Tindakan tidak sah." }, { status: 400 });
  }
  const g = await guardedContext(parsed.data.memberId);
  if ("error" in g) return NextResponse.json({ error: g.error, needPin: g.needPin }, { status: g.status });
  const out = (await runTool(g.ctx, parsed.data.tool, parsed.data.args)) as Record<string, unknown>;
  return NextResponse.json(out, { status: out?.error ? 422 : 200 });
}
