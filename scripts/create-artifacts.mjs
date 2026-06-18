import { spawn } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(import.meta.dirname, "..");
const artifactsDir = join(root, "artifacts");
const screenshotsDir = join(artifactsDir, "screenshots");
const chromePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const debugPort = 9223;
const baseUrl = "http://127.0.0.1:5176";

await mkdir(screenshotsDir, { recursive: true });

const userDataDir = join(tmpdir(), `smartserve-chrome-${Date.now()}`);
const chrome = spawn(chromePath, [
  "--headless=new",
  "--disable-gpu",
  "--no-first-run",
  "--no-default-browser-check",
  `--user-data-dir=${userDataDir}`,
  `--remote-debugging-port=${debugPort}`,
  "about:blank"
], { stdio: "ignore" });

function wait(ms) {
  return new Promise((resolveWait) => setTimeout(resolveWait, ms));
}

async function waitForChrome() {
  for (let i = 0; i < 80; i += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${debugPort}/json/version`);
      if (response.ok) return;
    } catch {
      await wait(150);
    }
  }
  throw new Error("Chrome did not start");
}

class Cdp {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.events = new Map();
    this.ready = new Promise((resolveReady, rejectReady) => {
      this.ws.addEventListener("open", resolveReady, { once: true });
      this.ws.addEventListener("error", rejectReady, { once: true });
    });
    this.ws.addEventListener("message", (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve: ok, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else ok(msg.result);
        return;
      }
      if (msg.method && this.events.has(msg.method)) {
        for (const handler of this.events.get(msg.method)) handler(msg.params);
      }
    });
  }

  async send(method, params = {}) {
    await this.ready;
    const id = this.nextId;
    this.nextId += 1;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolveSend, rejectSend) => {
      this.pending.set(id, { resolve: resolveSend, reject: rejectSend });
    });
  }

  on(method, handler) {
    if (!this.events.has(method)) this.events.set(method, []);
    this.events.get(method).push(handler);
  }
}

async function newPage() {
  const response = await fetch(`http://127.0.0.1:${debugPort}/json/new`, { method: "PUT" });
  const target = await response.json();
  const cdp = new Cdp(target.webSocketDebuggerUrl);
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1050, deviceScaleFactor: 1, mobile: false });
  return cdp;
}

async function navigate(cdp, url) {
  let loaded = false;
  cdp.on("Page.loadEventFired", () => {
    loaded = true;
  });
  await cdp.send("Page.navigate", { url });
  for (let i = 0; i < 80 && !loaded; i += 1) await wait(100);
  await wait(1200);
}

async function screenshot(name, url, prepare) {
  const cdp = await newPage();
  await navigate(cdp, url);
  if (prepare) await prepare(cdp);
  const result = await cdp.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  const file = join(screenshotsDir, `${name}.png`);
  await writeFile(file, Buffer.from(result.data, "base64"));
  return { name, file, data: result.data };
}

async function printHtmlToPdf(html, output) {
  const cdp = await newPage();
  const tempHtml = join(artifactsDir, `print-${Date.now()}.html`);
  await writeFile(tempHtml, html);
  await navigate(cdp, pathToFileURL(tempHtml).href);
  const pdf = await cdp.send("Page.printToPDF", {
    printBackground: true,
    preferCSSPageSize: true,
    marginTop: 0,
    marginBottom: 0,
    marginLeft: 0,
    marginRight: 0
  });
  await writeFile(output, Buffer.from(pdf.data, "base64"));
}

try {
  await waitForChrome();

  const shots = [];
  shots.push(await screenshot("01-customer-home", `${baseUrl}/`));
  shots.push(await screenshot("02-order-now", `${baseUrl}/order`));
  shots.push(await screenshot("03-track-order", `${baseUrl}/track-order`));
  shots.push(await screenshot("04-management-login", `${baseUrl}/login`));
  shots.push(await screenshot("05-management-dashboard", `${baseUrl}/login`, async (cdp) => {
    await cdp.send("Runtime.evaluate", {
      expression: `localStorage.setItem("smartserve_management_session", JSON.stringify({role:"manager", username:"admin", name:"Manager Admin"}))`
    });
    await navigate(cdp, `${baseUrl}/management/dashboard`);
  }));

  const apiResponse = await (await fetch("http://localhost:4000/api/dashboard")).json();
  const pitchHtml = `<!doctype html>
  <html><head><meta charset="utf-8"><style>
    @page { size: A4; margin: 0; }
    body { font-family: Arial, sans-serif; margin: 0; color: #17251e; background: #f7f8f2; }
    section { page-break-after: always; min-height: 1122px; padding: 58px; box-sizing: border-box; }
    h1 { font-size: 48px; margin: 0 0 10px; } h2 { font-size: 28px; margin-top: 34px; }
    p, li { font-size: 18px; line-height: 1.55; } .hero { background: #17352b; color: white; }
    .tag { color: #f0b429; font-weight: 700; text-transform: uppercase; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
    .card { background: white; border: 1px solid #dce5d7; border-radius: 10px; padding: 18px; }
    .hero .card { color: #17251e; }
  </style></head><body>
    <section class="hero">
      <p class="tag">Pitch Proposal</p><h1>SmartServe POS</h1>
      <p>AI-powered F&B management and customer ordering system built as a working full-stack MVP.</p>
      <div class="grid">
        <div class="card"><h2>What was built</h2><p>Customer portal, protected management portal, inventory, recipes, live kitchen queue, staff shifts, invoices, reports, coupons, referrals, and career applications.</p></div>
        <div class="card"><h2>AI impact</h2><p>The AI Restaurant Co-Pilot reads real SQLite order, sales, stock, and menu data to produce practical actions: low-stock risks, best sellers, promotions, peak pattern, and prep suggestions.</p></div>
      </div>
    </section>
    <section>
      <h1>Why this solution stands out</h1>
      <ul>
        <li>End-to-end order flow: order submission creates order items, payment, invoice, queue entry, and stock usage.</li>
        <li>Operationally realistic routing: public customer pages and protected management routes with localStorage session.</li>
        <li>Graceful AI design: uses AI_API_KEY when present and local rules when no key exists, so the product remains reliable during demos.</li>
        <li>Simple architecture: React + Vite, Express APIs, SQLite, focused modules, and readable route handlers.</li>
        <li>Product prioritization: complete core F&B workflows over unfinished advanced features.</li>
      </ul>
      <h2>Tradeoffs</h2>
      <p>Authentication is intentionally lightweight for an MVP, payment is simulated, and real-time updates use polling instead of WebSockets. These choices keep the product demonstrable and easy to evaluate quickly.</p>
    </section>
    <section>
      <h1>Execution summary</h1>
      <p>The project is ready for repository submission with setup instructions, seeded demo data, environment variables, and working local routes.</p>
      <div class="card"><h2>Demo login</h2><p>Username: admin<br>Password: admin123</p></div>
      <div class="card"><h2>Verified today</h2><p>Frontend build passed, backend login works, guest phone order/history works, direct route URLs return 200, and AI insight endpoint returns live metrics.</p></div>
    </section>
  </body></html>`;
  await writeFile(join(artifactsDir, "pitch-proposal.html"), pitchHtml);
  await printHtmlToPdf(pitchHtml, join(artifactsDir, "SmartServe-Pitch-Proposal.pdf"));

  const screenshotsHtml = `<!doctype html>
  <html><head><meta charset="utf-8"><style>
    @page { size: A4 landscape; margin: 0; }
    body { font-family: Arial, sans-serif; margin: 0; color: #17251e; background: white; }
    section { page-break-after: always; padding: 28px; box-sizing: border-box; }
    h1 { font-size: 28px; margin: 0 0 14px; } img { width: 100%; max-height: 655px; object-fit: contain; border: 1px solid #d8dfd2; }
    pre { white-space: pre-wrap; background: #10281f; color: #eaf3e9; padding: 18px; border-radius: 8px; font-size: 14px; }
  </style></head><body>
    ${shots.map((shot) => `<section><h1>${shot.name.replace(/-/g, " ")}</h1><img src="data:image/png;base64,${shot.data}" /></section>`).join("")}
    <section><h1>API and AI response sample</h1><pre>${JSON.stringify(apiResponse, null, 2).replace(/[<&]/g, (c) => c === "<" ? "&lt;" : "&amp;")}</pre></section>
  </body></html>`;
  await writeFile(join(artifactsDir, "system-screenshots.html"), screenshotsHtml);
  await printHtmlToPdf(screenshotsHtml, join(artifactsDir, "SmartServe-System-Screenshots.pdf"));
} finally {
  chrome.kill();
  try {
    await rm(userDataDir, { recursive: true, force: true });
  } catch {
    // Chrome can keep Crashpad metrics locked briefly on Windows.
  }
}
