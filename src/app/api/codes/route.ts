import { revalidatePath } from "next/cache";
import {
  loadRedeemCodes,
  readRedeemCodesSnapshot,
  syncRedeemCodesFromFcmhub,
} from "@/lib/codes/sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snapshot = await loadRedeemCodes();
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

export async function POST() {
  try {
    const syncResult = await syncRedeemCodesFromFcmhub({ force: true });
    if (syncResult.synced) {
      try {
        revalidatePath("/codes");
      } catch {
        // Ignore outside Next.js request cache context
      }
    }
    const snapshot = await readRedeemCodesSnapshot();
    return Response.json(
      {
        ...snapshot,
        sync: syncResult,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error ? error.message : "Could not sync redeem codes.",
      },
      { status: 500 },
    );
  }
}
