import { randomUUID } from "crypto";
import { getActivePrompt } from "../bigquery/promptStore";
import { getModel } from "./client";
import { MODEL_CONFIG, RouteName } from "./config";
import { logAiCall } from "./logger";
import { MEAL_RESPONSE_SCHEMA, ParsedMeal, ParsedMealSchema } from "./schemas";

async function generateJson<T>(
  route: RouteName,
  userParts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>,
  responseSchema: unknown,
  validate: (raw: unknown) => T,
  inputForLog: unknown
): Promise<T> {
  const model = getModel(route);
  const requestId = randomUUID();
  const startedAt = Date.now();
  const { version: promptVersion, text: systemInstruction } = await getActivePrompt(route);

  try {
    const result = await model.generateContent({
      systemInstruction: { role: "system", parts: [{ text: systemInstruction }] },
      contents: [{ role: "user", parts: userParts }],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: responseSchema as never,
      },
    });

    const text = result.response.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    const parsed = JSON.parse(text);
    const validated = validate(parsed);

    await logAiCall({
      route,
      model: MODEL_CONFIG[route].model,
      request_id: requestId,
      prompt_version: promptVersion,
      input: inputForLog,
      output: validated,
      latency_ms: Date.now() - startedAt,
      input_tokens: result.response.usageMetadata?.promptTokenCount,
      output_tokens: result.response.usageMetadata?.candidatesTokenCount,
      timestamp: new Date().toISOString(),
    });

    return validated;
  } catch (err) {
    await logAiCall({
      route,
      model: MODEL_CONFIG[route].model,
      request_id: requestId,
      prompt_version: promptVersion,
      input: inputForLog,
      output: null,
      latency_ms: Date.now() - startedAt,
      error: err instanceof Error ? err.message : String(err),
      timestamp: new Date().toISOString(),
    });
    throw err;
  }
}

export async function parseMealFromText(description: string): Promise<ParsedMeal> {
  return generateJson(
    "parseMeal",
    [{ text: description }],
    MEAL_RESPONSE_SCHEMA,
    (raw) => ParsedMealSchema.parse(raw),
    { description }
  );
}

export async function parseMealFromPhoto(
  imageBase64: string,
  mimeType: string,
  hint?: string
): Promise<ParsedMeal> {
  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
    { inlineData: { mimeType, data: imageBase64 } },
  ];
  if (hint) parts.push({ text: `User hint: ${hint}` });

  return generateJson(
    "photoMeal",
    parts,
    MEAL_RESPONSE_SCHEMA,
    (raw) => ParsedMealSchema.parse(raw),
    { mimeType, hint, imageBytes: imageBase64.length }
  );
}

export interface CoachReply {
  reply: string;
}

export async function askCoach(
  message: string,
  recentIntake?: ParsedMeal[]
): Promise<CoachReply> {
  const model = getModel("coach");
  const requestId = randomUUID();
  const startedAt = Date.now();
  const { version: promptVersion, text: systemInstruction } = await getActivePrompt("coach");

  const userText = recentIntake?.length
    ? `Recent intake (JSON):\n${JSON.stringify(recentIntake)}\n\nUser: ${message}`
    : message;

  try {
    const result = await model.generateContent({
      systemInstruction: { role: "system", parts: [{ text: systemInstruction }] },
      contents: [{ role: "user", parts: [{ text: userText }] }],
    });

    const reply = result.response.candidates?.[0]?.content?.parts?.[0]?.text ?? "";

    await logAiCall({
      route: "coach",
      model: MODEL_CONFIG.coach.model,
      request_id: requestId,
      prompt_version: promptVersion,
      input: { message, recentIntakeCount: recentIntake?.length ?? 0 },
      output: { reply },
      latency_ms: Date.now() - startedAt,
      input_tokens: result.response.usageMetadata?.promptTokenCount,
      output_tokens: result.response.usageMetadata?.candidatesTokenCount,
      timestamp: new Date().toISOString(),
    });

    return { reply };
  } catch (err) {
    await logAiCall({
      route: "coach",
      model: MODEL_CONFIG.coach.model,
      request_id: requestId,
      prompt_version: promptVersion,
      input: { message, recentIntakeCount: recentIntake?.length ?? 0 },
      output: null,
      latency_ms: Date.now() - startedAt,
      error: err instanceof Error ? err.message : String(err),
      timestamp: new Date().toISOString(),
    });
    throw err;
  }
}
