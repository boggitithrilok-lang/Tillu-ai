import OpenAI from "openai";

const SYSTEM_PROMPT = `You are Thrilok AI, a helpful, clear, friendly AI assistant.
Answer accurately and naturally. Explain difficult ideas step by step when useful.
If you are unsure, say so. Do not claim to have performed actions you cannot perform.`;

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed. Use POST." });
  }

  if (!process.env.OPENAI_API_KEY) {
    return res.status(500).json({
      error: "The server is missing OPENAI_API_KEY. Add it in Vercel Project Settings → Environment Variables."
    });
  }

  try {
    const body = req.body ?? {};
    const messages = body.messages;

    if (!Array.isArray(messages) || messages.length === 0 || messages.length > 40) {
      return res.status(400).json({ error: "Send between 1 and 40 messages." });
    }

    const safeMessages = messages.map((message) => {
      if (!message || !["user", "assistant"].includes(message.role) || typeof message.content !== "string") {
        throw new Error("Invalid message format.");
      }
      return {
        role: message.role,
        content: message.content.slice(0, 12000)
      };
    });

    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const completion = await client.chat.completions.create({
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        ...safeMessages
      ],
      temperature: 0.7,
      max_tokens: 1800
    });

    const answer = completion.choices?.[0]?.message?.content;
    if (!answer) throw new Error("The AI returned an empty response.");

    return res.status(200).json({ answer });
  } catch (error) {
    console.error("Thrilok AI error:", error);
    const message = error?.status === 401
      ? "The API key was rejected. Check OPENAI_API_KEY in Vercel."
      : error?.status === 429
      ? "The API quota or rate limit was reached. Check your API account and try again later."
      : error?.message || "Something went wrong while contacting the AI.";
    return res.status(500).json({ error: message });
  }
}