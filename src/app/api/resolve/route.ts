import { NextResponse } from "next/server";
import { resolveOpenGuesses } from "@/app/lib/basicScanner/resolve";
import { getScannerStats } from "@/app/lib/basicScanner/guesses";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const result = await resolveOpenGuesses(50);
    const stats = await getScannerStats();
    return NextResponse.json({ ...result, accuracy: stats.accuracy, activeStrategy: stats.activeStrategy });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Resolve failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
