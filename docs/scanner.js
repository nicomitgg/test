// Kamera-Scanner auf Basis von jsQR (läuft auch in iOS Safari).
/* global jsQR */
export class Scanner {
  constructor(video, onCode) {
    this.video = video;
    this.onCode = onCode;
    this.canvas = document.createElement("canvas");
    this.ctx = this.canvas.getContext("2d", { willReadFrequently: true });
    this.run = 0;
    this.stream = null;
  }

  async start() {
    this.stop();
    const run = this.run;
    if (!navigator.mediaDevices) throw new Error("Die Kamera geht nur über eine https-Adresse.");
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false, video: { facingMode: "environment", width: { ideal: 1280 } },
      });
    } catch (e) {
      throw new Error(e.name === "NotAllowedError"
        ? "Kein Zugriff auf die Kamera. Erlaube ihn in den Browser-Einstellungen für diese Seite."
        : "Die Kamera lässt sich nicht öffnen. Nutzt sie gerade eine andere App?");
    }
    // Inzwischen abgebrochen: Kamera sofort wieder freigeben
    if (run !== this.run) return stream.getTracks().forEach((t) => t.stop());
    this.stream = stream;
    this.video.srcObject = stream;
    await this.video.play().catch(() => {});
    this.tick(run);
  }

  tick(run) {
    if (run !== this.run) return;
    const { videoWidth: vw, videoHeight: vh } = this.video;
    if (vw) {
      const scale = Math.min(1, 720 / Math.max(vw, vh));
      const w = (this.canvas.width = Math.round(vw * scale));
      const h = (this.canvas.height = Math.round(vh * scale));
      this.ctx.drawImage(this.video, 0, 0, w, h);
      const code = jsQR(this.ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "dontInvert" });
      if (code && code.data) this.onCode(code.data);
    }
    setTimeout(() => this.tick(run), 100);
  }

  stop() {
    this.run++;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
  }
}
