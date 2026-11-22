// Step 5 (D-86): the demo file download behind the signed link (development only; 404 in production). Thin wrapper; the rules live in M04.
import { devFileRoute } from "@/lib/dev-files/server";

export const dynamic = "force-dynamic";
export const GET = async (req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> => devFileRoute(req, (await ctx.params).id);
