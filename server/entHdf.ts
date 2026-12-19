import * as cheerio from "cheerio";
import { CookieJar } from "tough-cookie";
import { ENTLoginError, type ENTFunction } from "pronotets";
import type { AccountType } from "../shared/types";

/**
 * Connexion à l'ENT Hauts-de-France (académies de Lille et d'Amiens) via EduConnect.
 *
 * La bibliothèque pronotets ne gère plus la page intermédiaire « Chargement des
 * informations de session » d'EduConnect ni le choix du profil sur le WAYF de
 * l'ENT. On rejoue donc le parcours du navigateur :
 *   1. ouvrir l'adresse Pronote → redirection vers le WAYF de l'ENT (mémorise le service) ;
 *   2. choisir « Élève » ou « Responsable légal » ;
 *   3. valider les formulaires automatiques EduConnect puis le formulaire de connexion ;
 *   4. renvoyer à l'ENT la réponse SAML, qui ouvre la session jusqu'à Pronote.
 */

const USER_AGENT = "Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:73.0) Gecko/20100101 Firefox/73.0";
const ENT_ORIGIN = "https://enthdf.fr";
const EDUCONNECT_HOST = "educonnect.education.gouv.fr";
const MAX_REDIRECTS = 15;
const MAX_STEPS = 12;

interface PageResponse {
  url: string;
  status: number;
  text: string;
}

class EntSession {
  readonly jar = new CookieJar();

  async request(
    method: "GET" | "POST",
    url: string,
    data?: Record<string, string>,
  ): Promise<PageResponse> {
    let currentUrl = url;
    let currentMethod: string = method;
    let body: string | undefined = data ? new URLSearchParams(data).toString() : undefined;

    for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
      const cookieHeader = await this.jar.getCookieString(currentUrl);
      const headers: Record<string, string> = {
        "User-Agent": USER_AGENT,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "fr-FR,fr;q=0.9",
      };
      if (cookieHeader) headers.Cookie = cookieHeader;
      if (body !== undefined) headers["Content-Type"] = "application/x-www-form-urlencoded";

      let res: Response;
      try {
        res = await fetch(currentUrl, {
          method: currentMethod,
          headers,
          body: currentMethod === "GET" ? undefined : body,
          redirect: "manual",
        });
      } catch {
        throw new Error(`Impossible de joindre ${new URL(currentUrl).hostname}.`);
      }

      const setCookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
      for (const cookie of setCookies) {
        try {
          await this.jar.setCookie(cookie, currentUrl);
        } catch {
          // Cookie mal formé : ignoré, comme le ferait un navigateur tolérant.
        }
      }

      const text = await res.text();
      const location = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && location) {
        currentUrl = new URL(location, currentUrl).toString();
        if (
          res.status === 303 ||
          ((res.status === 301 || res.status === 302) && currentMethod === "POST")
        ) {
          currentMethod = "GET";
          body = undefined;
        }
        continue;
      }

      return { url: currentUrl, status: res.status, text };
    }

    throw new Error("Trop de redirections pendant la connexion à l'ENT.");
  }
}

function formAction(form: any, baseUrl: string): string {
  const action = form.attr("action");
  return new URL(action || baseUrl, baseUrl).toString();
}

function collectFormData($: cheerio.CheerioAPI, form: any): Record<string, string> {
  const data: Record<string, string> = {};
  form.find("input[name], button[name]").each((_: number, el: any) => {
    const name = $(el).attr("name");
    if (!name) return;
    const type = ($(el).attr("type") || "").toLowerCase();
    if ((type === "checkbox" || type === "radio") && $(el).attr("checked") === undefined) return;
    data[name] = $(el).attr("value") ?? "";
  });
  return data;
}

function findLoginForm($: cheerio.CheerioAPI): any {
  return $("form")
    .filter((_, el) => $(el).find('input[name="j_username"]').length > 0)
    .first();
}

/**
 * Formulaires à valider automatiquement : réponse SAML (SAMLResponse) et
 * formulaire de stockage de session Shibboleth (shib_idp_ls_supported).
 */
function findAutoForm($: cheerio.CheerioAPI): any {
  const saml = $("form")
    .filter((_, el) => $(el).find('input[name="SAMLResponse"], input[name="SAMLRequest"]').length > 0)
    .first();
  if (saml.length > 0) return saml;
  return $("form")
    .filter((_, el) => $(el).find('input[name="shib_idp_ls_supported"]').length > 0)
    .first();
}

export function createEntHdf(accountType: AccountType): ENTFunction {
  return async (username, password, opts) => {
    const pronoteUrl = opts?.pronote_url;
    if (!pronoteUrl) {
      throw new ENTLoginError("Adresse Pronote manquante pour la connexion à l'ENT.");
    }

    const session = new EntSession();

    // 1. Ouvrir Pronote pour passer par le WAYF de l'ENT et mémoriser le service demandé.
    await session.request("GET", pronoteUrl);

    // 2. Choisir le profil sur le WAYF : « Élève » ou « Responsable légal ».
    const profilePath = accountType === "parent" ? "relative" : "student";
    let page = await session.request("GET", `${ENT_ORIGIN}/auth/saml/authn/${profilePath}`);

    let loginSubmitted = false;

    for (let step = 0; step < MAX_STEPS; step++) {
      const $ = cheerio.load(page.text);
      const host = new URL(page.url).hostname;
      const onEduConnect = host === EDUCONNECT_HOST || host.endsWith(`.${EDUCONNECT_HOST}`);

      // Formulaire de connexion EduConnect (identifiant / mot de passe).
      const loginForm = findLoginForm($);
      if (loginForm.length > 0) {
        // Un CAPTCHA anti-robot peut être ajouté selon l'adresse réseau.
        if ($('#captchaFormulaireExtInput, input[name*="captcha" i], img[src*="captcha" i]').length > 0) {
          throw new ENTLoginError(
            "EduConnect demande un CAPTCHA (code anti-robot) à cette adresse. La connexion automatique ne peut pas le remplir.",
          );
        }
        if (loginSubmitted) {
          // Le formulaire est réaffiché avec le message d'erreur visible : identifiants refusés.
          const html = page.text;
          const errorShown =
            /erreurMdp['\"]?\)\s*\.classList\.remove\(\s*['\"]fr-hidden['\"]/.test(html) ||
            /Votre identifiant ou votre mot de passe est incorrect/.test(html) &&
              !/id=["']erreurMdp["'] class=["'][^"']*fr-hidden/.test(html);
          if (errorShown) {
            throw new ENTLoginError("Identifiant ou mot de passe EduConnect refusé.");
          }
          throw new ENTLoginError(
            "EduConnect a réaffiché la page de connexion sans valider la session. Réessaie dans un instant.",
          );
        }
        const action = formAction(loginForm, page.url);
        const payload = collectFormData($, loginForm);
        payload.j_username = username.trim();
        payload.j_password = password;
        if (!("_eventId_proceed" in payload)) payload._eventId_proceed = "";
        loginSubmitted = true;
        page = await session.request("POST", action, payload);
        continue;
      }

      // Formulaires automatiques (stockage de session, SAMLRequest/SAMLResponse).
      const autoForm = findAutoForm($);
      if (autoForm) {
        const action = formAction(autoForm, page.url);
        const payload = collectFormData($, autoForm);
        if ("shib_idp_ls_supported" in payload) payload.shib_idp_ls_supported = "true";
        page = await session.request("POST", action, payload);
        continue;
      }

      // Page EduConnect inattendue (message d'erreur, validation supplémentaire…).
      if (onEduConnect) {
        const path = new URL(page.url).pathname;
        throw new ENTLoginError(
          `Page EduConnect inattendue (${host}${path}). La connexion n'a pas abouti.`,
        );
      }

      // Sortie d'EduConnect : la session ENT / Pronote est ouverte.
      return session.jar;
    }

    throw new ENTLoginError("La connexion à l'ENT Hauts-de-France n'a pas abouti. Réessaie dans un instant.");
  };
}
