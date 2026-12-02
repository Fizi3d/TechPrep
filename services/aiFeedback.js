import OpenAI from "openai";
import "dotenv/config";

const NAVIGATOR_API_KEY = process.env.NAVIGATOR_TOOLKIT_API_KEY;
const NAVIGATOR_API_BASE_URL =
  process.env.NAVIGATOR_API_BASE_URL ?? "https://api.navigator.ai.ufl.edu/v1";
const NAVIGATOR_MODEL = process.env.NAVIGATOR_MODEL;

const client = new OpenAI({
  apiKey: NAVIGATOR_API_KEY,
  baseURL: NAVIGATOR_API_BASE_URL,
});

function buildPrompt({ questionText, answerText, explanation, category, notes, star }) {
  const userAnswer =
    category === "behavioral" && star
      ? `Situation: ${star.situation ?? ""}
Task: ${star.task ?? ""}
Action: ${star.action ?? ""}
Result: ${star.result ?? ""}`
      : notes ?? "";

  return `You are a technical interview coach reviewing a candidate's practice attempt.

Question (${category}): ${questionText}
Reference answer: ${answerText ?? "N/A"}
Explanation: ${explanation ?? "N/A"}

Candidate's answer:
${userAnswer || "(no answer provided)"}

Give concise, constructive feedback in 3-5 sentences on correctness, completeness, and clarity.
Then give a score from 0 to 10.

Respond ONLY as valid JSON in this exact shape:
{"feedback":"...","score":0}`;
}

export async function getAttemptFeedback(attemptContext) {
  if (!NAVIGATOR_API_KEY || !NAVIGATOR_MODEL) {
    throw new Error("AI feedback is not configured");
  }

  const response = await client.chat.completions.create({
    model: NAVIGATOR_MODEL,
    messages: [
      {
        role: "user",
        content: buildPrompt(attemptContext),
      },
    ],
    temperature: 0.3,
  });

  const raw = response.choices?.[0]?.message?.content ?? "";

  try {
    const parsed = JSON.parse(raw);
    const score = Number(parsed.score);

    return {
      feedback:
        typeof parsed.feedback === "string" ? parsed.feedback : raw,
      score:
        Number.isInteger(score) && score >= 0 && score <= 10
          ? score
          : null,
    };
  } catch {
    // The model responded with text instead of valid JSON.
    return { feedback: raw, score: null };
  }
}