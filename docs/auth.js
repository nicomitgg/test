// Spotify-Login: Authorization Code mit PKCE, ohne Server und ohne Secret.
import { CLIENT_ID } from "./config.js";

const SCOPES = "user-read-playback-state user-modify-playback-state";
const TOKEN_URL = "https://accounts.spotify.com/api/token";
const TOKENS = "hitster.tokens", ID = "hitster.clientId", PENDING = "hitster.pending";

export class AuthError extends Error {}

export const redirectUri = () => location.origin + location.pathname.replace(/index\.html$/, "");
export const clientId = () => CLIENT_ID || localStorage.getItem(ID) || "";
export const setClientId = (id) => localStorage.setItem(ID, id);
export const loggedIn = () => !!localStorage.getItem(TOKENS);
export const logout = () => localStorage.removeItem(TOKENS);

const base64url = (bytes) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const random = (n) => base64url(crypto.getRandomValues(new Uint8Array(n)));

export async function login() {
  const verifier = random(48), state = random(16);
  localStorage.setItem(PENDING, JSON.stringify({ verifier, state }));
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  location.assign("https://accounts.spotify.com/authorize?" + new URLSearchParams({
    client_id: clientId(), response_type: "code", redirect_uri: redirectUri(),
    scope: SCOPES, state, code_challenge_method: "S256",
    code_challenge: base64url(new Uint8Array(hash)),
  }));
}

async function requestTokens(params) {
  const res = await fetch(TOKEN_URL, {
    method: "POST", body: new URLSearchParams({ client_id: clientId(), ...params }),
  });
  if (res.status === 400 || res.status === 401) {
    logout();
    throw new AuthError("Die Anmeldung ist abgelaufen. Bitte melde dich neu an.");
  }
  if (!res.ok) throw new Error("Spotify ist gerade nicht erreichbar. Versuch es gleich noch mal.");
  const t = await res.json();
  localStorage.setItem(TOKENS, JSON.stringify({
    access: t.access_token,
    refresh: t.refresh_token || params.refresh_token,
    expires: Date.now() + (t.expires_in - 60) * 1000,
  }));
  return t.access_token;
}

// Verarbeitet die Rückkehr vom Spotify-Login, falls vorhanden.
export async function handleRedirect() {
  const query = new URLSearchParams(location.search);
  if (!query.has("code") && !query.has("error")) return;
  history.replaceState(null, "", redirectUri());
  const pending = JSON.parse(localStorage.getItem(PENDING) || "null");
  localStorage.removeItem(PENDING);
  if (query.has("error")) throw new AuthError("Die Anmeldung bei Spotify wurde abgebrochen.");
  if (!pending || pending.state !== query.get("state")) {
    throw new AuthError("Die Anmeldung passt nicht zu dieser Sitzung. Bitte versuch es noch mal.");
  }
  await requestTokens({
    grant_type: "authorization_code", code: query.get("code"),
    redirect_uri: redirectUri(), code_verifier: pending.verifier,
  });
}

let refreshing = null;
export async function accessToken(force = false) {
  const t = JSON.parse(localStorage.getItem(TOKENS) || "null");
  if (!t) throw new AuthError("Bitte melde dich bei Spotify an.");
  if (!force && Date.now() < t.expires) return t.access;
  // Nur eine Erneuerung gleichzeitig, denn Spotify tauscht dabei das Refresh-Token aus.
  refreshing ??= requestTokens({ grant_type: "refresh_token", refresh_token: t.refresh })
    .finally(() => { refreshing = null; });
  return refreshing;
}
