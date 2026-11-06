import { createOpenAI } from "@ai-sdk/openai";
import { convertToModelMessages, streamText, type UIMessage } from "ai";

export const runtime = "nodejs";

const SYSTEM_PROMPT = `You are tam Studio's local workflow assistant. Help users prepare datasets, choose supported local training tasks, understand model results, and write commands. Do not claim remote execution, speech-to-text, object detection, or provider support that tam does not implement. Dataset rows are not available to you. Ask before suggesting any data export.`;

export async function POST(request: Request) {
  const apiKey = request.headers.get("x-tam-openai-key");
  if (!apiKey) {
    return Response.json({ error: "Add an OpenAI API key in Studio settings before starting a chat." }, { status: 401 });
  }

  const body = (await request.json()) as { messages?: UIMessage[]; model?: string };
  if (!Array.isArray(body.messages)) {
    return Response.json({ error: "Chat messages are required." }, { status: 400 });
  }

  const openai = createOpenAI({ apiKey });
  const result = streamText({
    model: openai(body.model || "gpt-4.1-mini"),
    system: SYSTEM_PROMPT,
    messages: await convertToModelMessages(body.messages),
  });

  return result.toUIMessageStreamResponse();
}
