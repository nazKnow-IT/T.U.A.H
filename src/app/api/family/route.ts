import { NextResponse } from "next/server";
import { getFamily, getMembers } from "@/lib/family";

export const dynamic = "force-dynamic";

export async function GET() {
  const family = await getFamily();
  const members = await getMembers(family.id);
  return NextResponse.json({
    family: { id: family.id, name: family.name },
    members: members.map(({ id, name, role, avatar_color, points }) => ({ id, name, role, avatar_color, points })),
  });
}
