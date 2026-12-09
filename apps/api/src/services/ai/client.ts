import { VertexAI, GenerativeModel } from "@google-cloud/vertexai";
import { MODEL_CONFIG, RouteName, VERTEX_LOCATION, VERTEX_PROJECT } from "./config";

let vertex: VertexAI | null = null;

function getVertex(): VertexAI {
  if (!VERTEX_PROJECT) {
    throw new Error(
      "GOOGLE_CLOUD_PROJECT env var is not set. Run `gcloud auth application-default login` and set GOOGLE_CLOUD_PROJECT in apps/api/.env"
    );
  }
  if (!vertex) {
    // The Gemini 3 generation is served from the "global" endpoint, which the
    // SDK doesn't derive from the location on its own — it must be passed as
    // an explicit apiEndpoint. Regional locations keep the default behavior.
    vertex = new VertexAI({
      project: VERTEX_PROJECT,
      location: VERTEX_LOCATION,
      ...(VERTEX_LOCATION === "global"
        ? { apiEndpoint: "aiplatform.googleapis.com" }
        : {}),
    });
  }
  return vertex;
}

const modelCache = new Map<RouteName, GenerativeModel>();

export function getModel(route: RouteName): GenerativeModel {
  const cached = modelCache.get(route);
  if (cached) return cached;

  const cfg = MODEL_CONFIG[route];
  const model = getVertex().getGenerativeModel({
    model: cfg.model,
    generationConfig: {
      temperature: cfg.temperature,
      maxOutputTokens: cfg.maxOutputTokens,
    },
  });
  modelCache.set(route, model);
  return model;
}
