import { handleApi } from "./api";
import type { Env } from "./env";

/**
 * Point d'entrée Cloudflare Worker : /api/* est traité par l'API sans état,
 * tout le reste est servi depuis les fichiers statiques (dist/).
 */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      try {
        return await handleApi(request, env);
      } catch (error) {
        console.error(`[worker] erreur interne: ${error instanceof Error ? error.name : "inconnue"}`);
        return new Response(JSON.stringify({ error: "Erreur interne du serveur." }), {
          status: 500,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
          },
        });
      }
    }

    try {
      return await env.ASSETS.fetch(request);
    } catch (error) {
      console.error(`[worker] fichiers statiques indisponibles: ${error instanceof Error ? error.name : "inconnue"}`);
      return new Response("Service momentanément indisponible.", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
      });
    }
  },
};
