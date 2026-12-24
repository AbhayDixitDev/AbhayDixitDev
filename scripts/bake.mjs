// Renders an SVG to a WebP data URI with a local Chromium browser (set BROWSER to its path).
// The blurred glass is baked once here, so a visitor's browser never has to blur it on every frame.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BROWSER = process.env.BROWSER || "C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function bake(jobs, scale = 2) {
  const dir = mkdtempSync(join(tmpdir(), "bake-")), port = 9391;
  const browser = spawn(BROWSER, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, "about:blank"], { stdio: "ignore" });
  try {
    let url;
    for (let i = 0; i < 60 && !url; i++) {
      await wait(250);
      try { url = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page").webSocketDebuggerUrl; } catch {}
    }
    if (!url) throw new Error("The browser did not start: " + BROWSER);
    const ws = new WebSocket(url), waiting = {};
    let id = 0;
    await new Promise((r) => (ws.onopen = r));
    ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.error) console.error(d.error); waiting[d.id]?.(d.result); };
    const send = (method, params = {}) => new Promise((r) => { waiting[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
    await send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
    const { frameTree } = await send("Page.getFrameTree"), done = [];
    for (const { svg, w, h, cells = [{ x: 0, y: 0, width: w, height: h }] } of jobs) {
      await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: scale, mobile: false });
      await send("Page.setDocumentContent", { frameId: frameTree.frame.id, html: `<!doctype html><style>body{margin:0;background:transparent}svg{display:block}</style>${svg}` });
      // The first capture after a resize can still hold the old frame size, so it is thrown away.
      await wait(400);
      await send("Page.captureScreenshot", { format: "webp", quality: 10 });
      await wait(200);
      for (const cell of cells) {
        const { data } = await send("Page.captureScreenshot", { format: "webp", quality: 82, clip: { ...cell, scale: 1 } });
        done.push(`data:image/webp;base64,${data}`);
      }
    }
    const closed = new Promise((r) => browser.once("exit", r));
    send("Browser.close");
    await Promise.race([closed, wait(4000)]);
    return done;
  } finally {
    browser.kill();
    await wait(300);
    try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch {}
  }
}
