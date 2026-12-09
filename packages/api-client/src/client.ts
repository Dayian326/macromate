import type {
  CoachInput,
  CoachReply,
  ParsedMeal,
  PhotoMealInput,
  SaveMealInput,
  SavedMeal,
} from "./types";

export interface MacroMateClientConfig {
  /** Base URL of the API, e.g. "http://localhost:3001" (no trailing slash needed). */
  baseUrl: string;
  /**
   * Optional fetch implementation. Defaults to global `fetch`. Pass one
   * explicitly for environments without a global (older Node) or for tests.
   */
  fetch?: typeof fetch;
  /**
   * Returns headers to attach to every request — the auth seam. In dev, return
   * `{ "x-user-id": "<id>" }` to pick which test account you are. Later with
   * Firebase, return `{ Authorization: "Bearer <idToken>" }`. The API reads
   * whichever it's wired for; the client shape doesn't change.
   */
  getAuthHeaders?: () =>
    | Record<string, string>
    | Promise<Record<string, string>>;
}

/** Thrown on any non-2xx response. `status` is the HTTP code. */
export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export interface MacroMateClient {
  /** POST /ai/parse-meal — natural-language meal description → macros. */
  parseMeal(description: string): Promise<ParsedMeal>;
  /** POST /ai/photo-meal — food photo → macros. */
  parseMealFromPhoto(input: PhotoMealInput): Promise<ParsedMeal>;
  /** POST /ai/coach — conversational nutrition coach. */
  askCoach(input: CoachInput): Promise<CoachReply>;
  /** POST /meals — save a parsed meal to the user's log. */
  saveMeal(input: SaveMealInput): Promise<SavedMeal>;
  /** GET /meals — list the user's meals, newest first. Optional YYYY-MM-DD day filter. */
  listMeals(opts?: { date?: string }): Promise<SavedMeal[]>;
}

/**
 * Creates a typed client bound to one API base URL. Each app makes its own:
 *
 *   const api = createMacroMateClient({ baseUrl: process.env.NEXT_PUBLIC_API_URL! });
 *   const meal = await api.parseMeal("2 eggs and toast");
 */
export function createMacroMateClient(
  config: MacroMateClientConfig
): MacroMateClient {
  const baseUrl = config.baseUrl.replace(/\/$/, "");
  const fetchImpl = config.fetch ?? globalThis.fetch;

  if (typeof fetchImpl !== "function") {
    throw new Error(
      "No fetch implementation available. Pass `fetch` in the client config."
    );
  }

  async function authHeaders(): Promise<Record<string, string>> {
    return config.getAuthHeaders ? await config.getAuthHeaders() : {};
  }

  async function unwrap<T>(res: Response, path: string): Promise<T> {
    // Tolerate empty/non-JSON bodies without throwing a parse error.
    const payload = await res.json().catch(() => ({}));

    if (!res.ok) {
      const message =
        (payload && typeof payload === "object" && "error" in payload
          ? String((payload as { error: unknown }).error)
          : null) ?? `Request to ${path} failed (${res.status})`;
      throw new ApiError(message, res.status);
    }

    // The API wraps successful payloads as { data: T }.
    return (payload as { data: T }).data;
  }

  async function post<T>(path: string, body: unknown): Promise<T> {
    const res = await fetchImpl(`${baseUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await authHeaders()) },
      body: JSON.stringify(body),
    });
    return unwrap<T>(res, path);
  }

  async function get<T>(path: string): Promise<T> {
    const res = await fetchImpl(`${baseUrl}${path}`, {
      method: "GET",
      headers: { ...(await authHeaders()) },
    });
    return unwrap<T>(res, path);
  }

  return {
    parseMeal(description) {
      return post<ParsedMeal>("/ai/parse-meal", { description });
    },
    parseMealFromPhoto(input) {
      return post<ParsedMeal>("/ai/photo-meal", input);
    },
    askCoach(input) {
      return post<CoachReply>("/ai/coach", input);
    },
    saveMeal(input) {
      return post<SavedMeal>("/meals", input);
    },
    listMeals(opts) {
      const qs = opts?.date ? `?date=${encodeURIComponent(opts.date)}` : "";
      return get<SavedMeal[]>(`/meals${qs}`);
    },
  };
}
