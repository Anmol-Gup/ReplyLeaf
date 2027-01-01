import { getClientOrNull } from "../../../../lib/auth/session";
import { BACKUP_TITLE } from "../../../../lib/business-info";
import { currentInfo } from "../../../../lib/business-info-store";

export const dynamic = "force-dynamic";

// The owner's own information as a text file, to edit and upload again. ?previous=1 gives the copy kept at the last save.
export async function GET(req: Request) {
  const session = await getClientOrNull();
  if (!session) return new Response("Unauthorized", { status: 401 });
  const previous = new URL(req.url).searchParams.get("previous") === "1";
  const text = previous
    ? ((await session.db.from("kb_documents").select("content").eq("status", "archived").eq("title", BACKUP_TITLE).limit(1)).data?.[0]?.content as string | undefined) ?? ""
    : await currentInfo(session.clientId);
  return new Response(text, { headers: {
    "Content-Type": "text/plain; charset=utf-8",
    "Content-Disposition": `attachment; filename="${previous ? "previous-" : ""}business-information.txt"`,
    "Cache-Control": "no-store",
  } });
}
