export async function GET(request: Request, { params }: { params: Promise<{ key: string; id: string }> }) {
  if (process.env.NODE_ENV !== "development") return new Response(null, { status: 404 });
  const { key, id } = await params;
  const { demoSharedProfile } = await import("@/lib/dev-dashboard/project100-shared-profile");
  const photo = demoSharedProfile(key, request.headers)?.entries.find(entry => entry.update.id === id)?.photo;
  return photo ? new Response(new Uint8Array(photo), { headers: { "Content-Type": "image/webp", "Cache-Control": "private, no-store" } })
    : new Response(null, { status: 404 });
}
