// Fernsteuerung der Spotify-App über die Web API.
import { accessToken } from "./auth.js";

const API = "https://api.spotify.com/v1/me/player";

export class NoDeviceError extends Error {}

async function call(method, path, body, retried = false) {
  const res = await fetch(API + path, {
    method,
    headers: {
      Authorization: "Bearer " + await accessToken(retried),
      ...(body && { "Content-Type": "application/json" }),
    },
    body: body && JSON.stringify(body),
  });
  if (res.ok) return res;
  if (res.status === 401 && !retried) return call(method, path, body, true);
  const text = await res.text();
  let error = {};
  try { error = JSON.parse(text).error || {}; } catch { /* Antwort ist kein JSON */ }
  if (res.status === 404) {
    throw new NoDeviceError("Spotify läuft auf diesem Gerät gerade nicht. Öffne Spotify, spiel kurz etwas ab und komm zurück.");
  }
  if (res.status === 403 && /premium/i.test(text)) throw new Error("Das geht nur mit Spotify Premium.");
  if (res.status === 403) {
    throw new Error("Spotify lehnt das ab. Ist dein Konto im Spotify-Dashboard freigegeben? (" + (error.message || text || "403") + ")");
  }
  if (res.status === 429) throw new Error("Zu viele Anfragen an Spotify. Warte kurz und versuch es noch mal.");
  throw new Error("Spotify meldet einen Fehler (" + res.status + "). Versuch es noch mal.");
}

const on = (deviceId) => "?device_id=" + encodeURIComponent(deviceId);

export async function devices() {
  const data = await (await call("GET", "/devices")).json();
  return data.devices.filter((d) => d.id && !d.is_restricted);
}
export const playTrack = (trackId, deviceId) =>
  call("PUT", "/play" + on(deviceId), { uris: ["spotify:track:" + trackId], position_ms: 0 });
export const resume = (deviceId) => call("PUT", "/play" + on(deviceId));
export const pause = (deviceId) => call("PUT", "/pause" + on(deviceId));

export function parseTrackId(text) {
  const m = text.trim().match(
    /^(?:https?:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?track\/|spotify:track:)([A-Za-z0-9]{22})(?![A-Za-z0-9])/i);
  return m && m[1];
}
