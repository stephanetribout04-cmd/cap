export interface Env {
  /** Binding des fichiers statiques fourni par l'hébergement. */
  ASSETS: { fetch(request: Request): Promise<Response> };
  /** Secrets / variables d'environnement de l'IA (facultatifs). */
  BASETEN_API_KEY?: string;
  BASETEN_MODEL_ID?: string;
  BASETEN_API_URL?: string;
}

export function aiEnv(env: Env): Record<string, string | undefined> {
  return {
    BASETEN_API_KEY: env.BASETEN_API_KEY,
    BASETEN_MODEL_ID: env.BASETEN_MODEL_ID,
    BASETEN_API_URL: env.BASETEN_API_URL,
  };
}
