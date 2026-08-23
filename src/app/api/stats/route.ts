import { NextResponse } from "next/server";
import { getScannerStats } from "@/app/lib/basicScanner/guesses";
import { resolveOpenGuesses } from "@/app/lib/basicScanner/resolve";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

/** Accuracy, strategy weights, past guesses. */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    if (searchParams.get("resolve") === "1") {
      await resolveOpenGuesses(40);
    }
    const stats = await getScannerStats();
    return NextResponse.json(stats);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Stats failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
