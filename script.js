
import OpenAI from "openai";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    if (!process.env.OPENAI_API_KEY) {
      return res.status(500).json({ error: "API key is missing" });
    }

    const { messages } = req.body;

    if (!Array.isArray(messages)) {
      return res.status(400).json({ error: "Invalid messages" });
    }

    const client = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });

    const response = await client.chat.completions.create({
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: "You are Thrilok AI, a helpful intelligent assistant."
        },
        ...messages
      ]
    });

    return res.status(200).json({
      answer: response.choices[0].message.content
    });

  } catch (error) {
    console.error(error);
    return res.status(500).json({
      error: "AI service error. Check server configuration."
    });
  }
}
