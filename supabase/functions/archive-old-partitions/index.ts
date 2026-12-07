// Supabase Edge Function: Cold-storage archival worker for expired monthly partitions.
// Invoked on schedule or by platform ops using service_role credentials.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CHUNK_SIZE = 1000;

type ArchivablePartition = {
  table_schema: string;
  table_name: string;
  partition_name: string;
  cutoff_date: string;
  cold_bucket: string;
};

type ArchiveChunk = {
  path: string;
  rows: number;
  bytes: number;
  sha256: string;
};

async function sha256Hex(payload: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", payload);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) {
    return jsonResponse({ error: "Missing service configuration" }, 500);
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  if (authHeader !== `Bearer ${serviceKey}`) {
    return jsonResponse({ error: "Unauthorized" }, 401);
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: candidates, error } = await supabase.rpc(
    "list_archivable_partitions",
  );
  if (error) {
    return jsonResponse({ error: "Failed to list archivable partitions" }, 500);
  }

  const archived: string[] = [];
  const failed: Array<{ partition: string; error: string }> = [];
  const encoder = new TextEncoder();

  for (const row of (candidates ?? []) as ArchivablePartition[]) {
    const directory = `${row.table_schema}/${row.table_name}/${row.partition_name}`;
    const chunks: ArchiveChunk[] = [];
    let offset = 0;
    let totalRows = 0;

    try {
      while (true) {
        const chunkResult = await supabase.rpc("archive_partition_rows", {
          p_partition_name: row.partition_name,
          p_limit: CHUNK_SIZE,
          p_offset: offset,
        });
        if (chunkResult.error) {
          throw new Error(chunkResult.error.message);
        }

        const rows = (chunkResult.data ?? []) as Array<{ record: unknown }>;
        if (rows.length === 0) break;

        const payload = encoder.encode(
          rows.map((entry) => JSON.stringify(entry.record)).join("\n") + "\n",
        );
        const checksum = await sha256Hex(payload);
        const chunkPath = `${directory}/part-${String(chunks.length).padStart(6, "0")}.jsonl`;
        const upload = await supabase.storage
          .from(row.cold_bucket)
          .upload(chunkPath, payload, {
            contentType: "application/x-ndjson",
            upsert: true,
          });
        if (upload.error) {
          throw new Error(upload.error.message);
        }

        chunks.push({
          path: chunkPath,
          rows: rows.length,
          bytes: payload.byteLength,
          sha256: checksum,
        });
        totalRows += rows.length;
        offset += rows.length;
        if (rows.length < CHUNK_SIZE) break;
      }

      const manifestPayload = encoder.encode(
        JSON.stringify({
          schema: row.table_schema,
          table: row.table_name,
          partition: row.partition_name,
          cutoffDate: row.cutoff_date,
          exportedAt: new Date().toISOString(),
          rowCount: totalRows,
          chunks,
        }) + "\n",
      );
      const manifestChecksum = await sha256Hex(manifestPayload);
      const manifestPath = `${directory}/manifest.json`;
      const manifestUpload = await supabase.storage
        .from(row.cold_bucket)
        .upload(manifestPath, manifestPayload, {
          contentType: "application/json",
          upsert: true,
        });
      if (manifestUpload.error) {
        throw new Error(manifestUpload.error.message);
      }

      const finalized = await supabase.rpc("finalize_archive_partition", {
        p_partition_name: row.partition_name,
        p_row_count: totalRows,
        p_storage_path: manifestPath,
        p_sha256_checksum: manifestChecksum,
      });
      if (finalized.error) {
        throw new Error(finalized.error.message);
      }

      archived.push(`${row.partition_name} (${totalRows} rows)`);
    } catch (archiveError) {
      failed.push({
        partition: row.partition_name,
        error:
          archiveError instanceof Error
            ? archiveError.message
            : "Unknown archival error",
      });
    }
  }

  if (failed.length > 0) {
    return jsonResponse({ ok: false, archived, failed }, 500);
  }

  return jsonResponse({ ok: true, archived });
});
