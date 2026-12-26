import * as auth from "./auth.js";
import * as player from "./player.js";
import { Scanner } from "./scanner.js";

const $ = (id) => document.getElementById(id);
const DEVICE = "hitster.device";
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
let track = null, playing = false, busy = false;
let pending = null; // Befehl, der noch auf eine schlafende Spotify-App wartet

function show(screen) {
  if (screen !== "scan") scanner.stop();
  document.querySelectorAll("main > section").forEach((s) => { s.hidden = s.id !== screen; });
  $("logout").hidden = !auth.loggedIn();
}

function message(text = "", needsSpotify = false) {
  $("message-text").textContent = text;
  $("message").hidden = !text;
  $("open-spotify").hidden = !needsSpotify;
  $("retry").hidden = !needsSpotify || !pending;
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
  return list.length > 0;
}

// Nach dem Aufwachen kann Spotify dasselbe Gerät unter neuer ID melden.
// Fehlt das gewählte Gerät, wird bewusst nicht auf ein anderes ausgewichen.
async function reconnect() {
  const option = $("device").selectedOptions[0];
  if (!option) return false;
  const list = await player.devices();
  if (list.some((d) => d.id === option.value)) return true;
  const sameName = list.filter((d) => d.name === option.text);
  if (sameName.length !== 1) return false;
  option.value = sameName[0].id;
  localStorage.setItem(DEVICE, option.value);
  return true;
}

// Führt einen Abspielbefehl aus und wiederholt ihn, falls Spotify gerade schläft.
// Liefert false, wenn der Befehl inzwischen verworfen wurde (z. B. durch einen neuen Scan).
async function command(fn, retries = 1) {
  pending = fn;
  $("toggle").textContent = "Startet …";
  try {
    let error;
    for (let i = 0; i <= retries; i++) {
      if (i) await sleep(1000);
      if (pending !== fn) return false;
      try {
        if (i && !(await reconnect())) continue;
        if (pending !== fn) return false;
        await fn(deviceId());
        if (pending !== fn) return false;
        pending = null;
        setPlaying(true);
        return true;
      } catch (e) {
        if (pending !== fn) return false;
        if (!(e instanceof player.NoDeviceError)) { pending = null; throw e; }
        error = e;
      }
    }
    setPlaying(false);
    throw error || new player.NoDeviceError();
  } finally {
    setPlaying(playing);
  }
}

function setPlaying(value) {
  playing = value;
  $("toggle").textContent = playing ? "Pause" : "Weiter";
  $("record").classList.toggle("spinning", playing);
}

function start() {
  const id = track;
  return command((device) => player.playTrack(id, device));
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
  pending = null;
  // Der alte Song läuft absichtlich weiter: Ohne Ton legt iOS die Spotify-App
  // schlafen, und der nächste Song ließe sich nicht mehr starten.
  show("scan");
  try { await scanner.start(); } catch (e) { show("home"); fail(e); }
}

async function home() {
  pending = null;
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
$("logout").addEventListener("click", () => { pending = null; auth.logout(); message(); show("login"); });
$("device").addEventListener("change", () => localStorage.setItem(DEVICE, deviceId()));
$("refresh").addEventListener("click", () => action(loadDevices));
$("scan-button").addEventListener("click", scan);
$("cancel").addEventListener("click", () => action(home));
$("next").addEventListener("click", scan);
$("home-button").addEventListener("click", () => action(home));
$("restart").addEventListener("click", () => action(start));
$("toggle").addEventListener("click", () => action(async () => {
  if (!playing) return command(player.resume);
  try { await player.pause(deviceId()); } catch (e) {
    if (!(e instanceof player.NoDeviceError)) throw e; // schläft schon, also ist es still
  }
  setPlaying(false);
}));
$("retry").addEventListener("click", () => action(() => pending && command(pending, 2)));
document.addEventListener("visibilitychange", async () => {
  if (document.hidden) {
    // Kamera im Hintergrund freigeben
    if (!$("scan").hidden) show("home");
    return;
  }
  // Zurück aus der Spotify-App: Sie braucht einen Moment, bis sie erreichbar ist.
  while (busy) await sleep(200);
  if (pending && !$("play").hidden) action(() => pending && command(pending, 5));
  else if (!$("home").hidden && auth.loggedIn()) {
    action(async () => {
      for (let i = 0; i < 4 && !$("home").hidden && !(await loadDevices()); i++) await sleep(1000);
    });
  }
});

$("redirect-uri").textContent = auth.redirectUri();
action(async () => {
  if (!auth.clientId()) return show("setup");
  show("login");
  await auth.handleRedirect();
  if (auth.loggedIn()) await home();
});
