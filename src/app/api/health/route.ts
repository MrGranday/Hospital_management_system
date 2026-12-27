import { NextResponse } from "next/server";

import { logger } from "@/server/logger";
import { createSupabaseAdminClient } from "@/server/supabase/admin";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store, max-age=0" };

export async function GET() {
  const timestamp = new Date().toISOString();

  try {
    const supabase = createSupabaseAdminClient();
    const { error } = await supabase
      .from("hospitals")
      .select("id", { count: "exact", head: true })
      .limit(1);

    if (error) {
      throw error;
    }

    return NextResponse.json(
      { status: "ok", database: "reachable", timestamp },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch {
    logger.error({ action: "health.check", errorCode: "database_unreachable" });

    return NextResponse.json(
      { status: "error", database: "unreachable", timestamp },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
}
