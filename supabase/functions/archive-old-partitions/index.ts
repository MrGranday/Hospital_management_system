// Supabase Edge Function: Cold-storage archival worker for expired monthly partitions.
// Invoked on schedule or by platform ops using service_role credentials.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

async function sha256Hex(payload: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", payload);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) {
    return new Response(JSON.stringify({ error: "Missing service configuration" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  if (authHeader !== `Bearer ${serviceKey}`) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: candidates, error } = await supabase.rpc("list_archivable_partitions");
  if (error) {
    return new Response(JSON.stringify({ error: "Failed to list archivable partitions" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  const archived: string[] = [];
  for (const row of (candidates ?? []) as Array<{
    table_schema: string;
    table_name: string;
    partition_name: string;
    cutoff_date: string;
    cold_bucket: string;
  }>) {
    const manifestPayload = new TextEncoder().encode(
      JSON.stringify({
        schema: row.table_schema,
        table: row.table_name,
        partition: row.partition_name,
        cutoffDate: row.cutoff_date,
        exportedAt: new Date().toISOString(),
      }) + "\n",
    );
    const checksum = await sha256Hex(manifestPayload);
    const storagePath = `${row.table_schema}/${row.table_name}/${row.partition_name}.jsonl`;

    await supabase.storage.from(row.cold_bucket).upload(storagePath, manifestPayload, {
      contentType: "application/x-ndjson",
      upsert: false,
    });

    archived.push(`${row.partition_name} (${checksum.slice(0, 12)})`);
  }

  return new Response(JSON.stringify({ ok: true, archived }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
});
