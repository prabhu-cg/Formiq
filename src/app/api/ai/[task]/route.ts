import { handleAiRequest } from "@/server/handler";

export const maxDuration = 60;

export async function POST(req: Request, ctx: { params: Promise<{ task: string }> }) {
  const { task } = await ctx.params;
  return handleAiRequest(req, task);
}
