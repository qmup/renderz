import { readRedeemCodesSnapshot } from "@/lib/codes/sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snapshot = await readRedeemCodesSnapshot();
    return Response.json(snapshot, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error ? error.message : "Could not load redeem codes.",
      },
      { status: 500 },
    );
  }
}
