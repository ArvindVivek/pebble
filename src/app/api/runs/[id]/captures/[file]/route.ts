import fs from "node:fs";
import { capturePath } from "@/engine/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Only plain names; this also closes the path traversal door.
const NAME_PATTERN = /^[a-z0-9-]+\.png$/;

export async function GET(_req: Request, { params }: { params: Promise<{ id: string; file: string }> }) {
  const { id, file } = await params;
  if (!NAME_PATTERN.test(file)) {
    return Response.json({ error: "Not a capture name" }, { status: 404 });
  }
  const path = capturePath(id, file.replace(/\.png$/, ""));
  if (!path) return Response.json({ error: "Capture not found" }, { status: 404 });
  const png = fs.readFileSync(path);
  return new Response(new Uint8Array(png), {
    headers: {
      "content-type": "image/png",
      // Captures are immutable per name; let the browser keep them.
      "cache-control": "public, max-age=31536000, immutable",
    },
  });
}
