import assert from "node:assert/strict";
import { io } from "socket.io-client";

const [endpoint, preview] = process.argv.slice(2);
if (!endpoint || !preview) throw new Error("Usage: node scripts/check-live-origins.mjs <Render URL> <Vercel preview URL>");
const server = new URL(endpoint).origin;
const cases = [
  ["https://gt-umber-alpha.vercel.app", true],
  [new URL(preview).origin, true],
  ["https://unlisted.invalid", false],
];
const health = await fetch(server + "/health", { signal: AbortSignal.timeout(85_000) });
assert.equal(health.status, 200);
assert.equal((await health.json()).ok, true);
for (const [Origin, allowed] of cases) {
  const response = await fetch(server + "/socket.io/?EIO=4&transport=polling", {headers:{Origin},signal:AbortSignal.timeout(15_000)});
  assert.equal(response.status, allowed ? 200 : 403, Origin + " polling");
  if (allowed) assert.equal(response.headers.get("access-control-allow-origin"), Origin);
  const socket = io(server, { transports: ["websocket"], extraHeaders:{Origin}, reconnection:false, timeout:15_000 });
  try {
    const result = await new Promise(resolve=>{
      socket.once("connect",()=>resolve(true));
      socket.once("connect_error",()=>resolve(false));
    });
    assert.equal(result, allowed, Origin + " WebSocket");
  } finally { socket.disconnect(); }
  console.log(Origin, allowed ? "allowed" : "rejected", "on polling and WebSocket");
}
