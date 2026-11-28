// Dev-only helper: open a URL in the running headless Chrome over CDP, report console errors, wait
// for window.__shotReady, then save a PNG. Usage: node tools/cdp-shot.mjs <url> <out.png>
import { writeFileSync } from 'node:fs';

const [url, outPath] = process.argv.slice(2);
const PORT = 9222;

const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true });
  ws.addEventListener('error', reject, { once: true });
});

let nextId = 1;
const pending = new Map();
const problems = [];
ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
    return;
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    problems.push(`EXCEPTION ${msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text}`);
  }
  if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) {
    problems.push(`${msg.params.type.toUpperCase()} ${msg.params.args.map((a) => a.value ?? a.description).join(' ')}`);
  }
  if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
    problems.push(`LOG ${msg.params.entry.text}`);
  }
});

function send(method, params = {}) {
  const id = nextId++;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}

await send('Runtime.enable');
await send('Log.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url });

const deadline = Date.now() + 40000;
let ready = false;
while (Date.now() < deadline) {
  await new Promise((r) => setTimeout(r, 300));
  const result = await send('Runtime.evaluate', { expression: 'Boolean(window.__shotReady)', returnByValue: true });
  if (result.result?.value) { ready = true; break; }
}

if (problems.length) console.log(problems.slice(0, 12).join('\n'));
if (!ready) {
  const state = await send('Runtime.evaluate', { expression: 'document.title + " | " + (window.__hushvein ? "game ok" : "no game")', returnByValue: true });
  console.log(`NOT READY: ${state.result?.value}`);
  process.exitCode = 1;
} else {
  const jpeg = outPath.endsWith('.jpg') || outPath.endsWith('.jpeg');
  const shot = await send('Page.captureScreenshot', jpeg ? { format: 'jpeg', quality: 90 } : { format: 'png' });
  writeFileSync(outPath, Buffer.from(shot.data, 'base64'));
  console.log(`saved ${outPath}`);
}
ws.close();
