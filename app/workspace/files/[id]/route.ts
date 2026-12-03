import { createClient, supabaseKey, supabaseUrl } from "../../../../lib/supabase";
import { validId } from "../../../../lib/operations-server";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await createClient();
  if (!db || !supabaseUrl || !supabaseKey || !validId(id)) return new Response("Document unavailable", { status: 404 });
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) return new Response("Sign in to download documents", { status: 401 });
  const { data: document } = await db.from("documents").select("original_file_name, storage_path")
    .eq("id", id).not("finalized_at", "is", null).maybeSingle();
  if (!document) return new Response("Document unavailable", { status: 404 });

  const { data: session } = await db.auth.getSession();
  if (!session.session) return new Response("Sign in to download documents", { status: 401 });
  const path = document.storage_path.split("/").map(encodeURIComponent).join("/");
  const object = await fetch(`${supabaseUrl}/storage/v1/object/authenticated/job-documents/${path}`, {
    headers: { Authorization: `Bearer ${session.session.access_token}`, apikey: supabaseKey }, cache: "no-store",
  });
  if (!object.ok || !object.body) return new Response("Document unavailable", { status: 404 });
  const name = encodeURIComponent(document.original_file_name).replace(/['()*]/g, char => `%${char.charCodeAt(0).toString(16)}`);
  return new Response(object.body, { headers: {
    "Content-Type": "application/octet-stream",
    "Content-Disposition": `attachment; filename*=UTF-8''${name}`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
