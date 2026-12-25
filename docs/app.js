import * as auth from "./auth.js";
import * as player from "./player.js";
import { Scanner } from "./scanner.js";

const $ = (id) => document.getElementById(id);
const DEVICE = "hitster.device";
let track = null, playing = false, busy = false;

function show(screen) {
  if (screen !== "scan") scanner.stop();
  document.querySelectorAll("main > section").forEach((s) => { s.hidden = s.id !== screen; });
  $("logout").hidden = !auth.loggedIn();
}

function message(text = "", needsSpotify = false) {
  $("message-text").textContent = text;
  $("message").hidden = !text;
  $("open-spotify").hidden = !needsSpotify;
}

function fail(e) {
  message(e.message, e instanceof player.NoDeviceError);
  if (e instanceof auth.AuthError) show("login");
}

// Sperrt Doppeltipps und zeigt Fehler an einer Stelle an.
async function action(fn) {
  if (busy) return;
  busy = true;
  document.body.classList.add("busy");
  message();
  try { await fn(); } catch (e) {
    fail(e instanceof TypeError ? new Error("Keine Verbindung zu Spotify. Bist du online?") : e);
  } finally {
    busy = false;
    document.body.classList.remove("busy");
  }
}

const deviceId = () => $("device").value;

async function loadDevices() {
  const list = await player.devices();
  const wanted = localStorage.getItem(DEVICE);
  const chosen = list.find((d) => d.id === wanted) || list.find((d) => d.is_active) || list[0];
  $("device").replaceChildren(...list.map((d) => new Option(d.name, d.id, false, d === chosen)));
  $("device-row").hidden = !list.length;
  $("no-device").hidden = !!list.length;
  $("scan-button").disabled = !list.length;
}

function setPlaying(value) {
  playing = value;
  $("toggle").textContent = playing ? "Pause" : "Weiter";
  $("record").classList.toggle("spinning", playing);
}

async function start() {
  await player.playTrack(track, deviceId());
  setPlaying(true);
}

const scanner = new Scanner($("video"), (text) => {
  const id = player.parseTrackId(text);
  if (!id) return message("Das ist keine Spielkarte. Halte den QR-Code einer Karte vor die Kamera.");
  if (busy) return;
  track = id;
  setPlaying(false);
  show("play");
  action(start);
});

async function scan() {
  message();
  if (playing) {
    // Der alte Song soll beim Scannen nicht weiterlaufen; Fehler hier sind unkritisch.
    player.pause(deviceId()).catch(() => {});
    setPlaying(false);
  }
  show("scan");
  try { await scanner.start(); } catch (e) { show("home"); fail(e); }
}

async function home() {
  show("home");
  await loadDevices();
}

$("setup-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const id = $("client-id").value.trim();
  if (!/^[0-9a-f]{32}$/i.test(id)) return message("Die Client-ID besteht aus 32 Zeichen (0-9, a-f).");
  auth.setClientId(id);
  message();
  show("login");
});
$("login-button").addEventListener("click", () => action(auth.login));
$("logout").addEventListener("click", () => { auth.logout(); message(); show("login"); });
$("device").addEventListener("change", () => localStorage.setItem(DEVICE, deviceId()));
$("refresh").addEventListener("click", () => action(loadDevices));
$("scan-button").addEventListener("click", scan);
$("cancel").addEventListener("click", () => action(home));
$("next").addEventListener("click", scan);
$("home-button").addEventListener("click", () => action(home));
$("restart").addEventListener("click", () => action(start));
$("toggle").addEventListener("click", () => action(async () => {
  if (playing) { await player.pause(deviceId()); setPlaying(false); }
  else { await player.resume(deviceId()); setPlaying(true); }
}));
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    // Kamera im Hintergrund freigeben
    if (!$("scan").hidden) show("home");
  } else if (!$("home").hidden && auth.loggedIn()) action(loadDevices); // zurück aus der Spotify-App
});

$("redirect-uri").textContent = auth.redirectUri();
action(async () => {
  if (!auth.clientId()) return show("setup");
  show("login");
  await auth.handleRedirect();
  if (auth.loggedIn()) await home();
});
