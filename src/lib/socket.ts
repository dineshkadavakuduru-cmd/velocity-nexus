import { io, Socket } from "socket.io-client";

export type ConnectionState = "CONNECTING" | "WAKING" | "CONNECTED" | "RECONNECTING" | "DISCONNECTED" | "SERVER_OFFLINE";

let socket: Socket | null = null;
let connectionState: ConnectionState = "DISCONNECTED";
export const INITIAL_CONNECT_TIMEOUT = 75_000;
const WAKE_HINT_DELAY = 4_000;
const FIRST_TRANSPORT_TIMEOUT = 25_000;
let initialStartedAt: number | null = null;
let wakeTimer: ReturnType<typeof setTimeout> | undefined;
let deadline: ReturnType<typeof setTimeout> | undefined;
let hasConnected = false;

export const getInitialConnectionStartedAt = () => initialStartedAt;

function clearInitialConnection() {
  clearTimeout(wakeTimer);
  clearTimeout(deadline);
  initialStartedAt = null;
}

const stateListeners = new Set<(state: ConnectionState) => void>();

/** Round-trip time to the multiplayer server, in ms (null until measured). */
let latencyMs: number | null = null;
const latencyListeners = new Set<(ms: number | null) => void>();
let latencyInterval: ReturnType<typeof setInterval> | null = null;

/**
 * Resolve the Socket.IO server URL.
 *
 * The scheme is upgraded to match the page: an `https://` page cannot open a
 * plain `http://`/`ws://` socket (mixed-content block), so http->https and
 * ws->wss are forced when the page itself is served over TLS. This keeps
 * `NEXT_PUBLIC_SOCKET_URL` working whether it is written as http(s) or ws(s).
 */
export const getSocketUrl = (): string | null => {
  const raw = process.env.NEXT_PUBLIC_SOCKET_URL;
  if (!raw || raw.trim() === "") return null;
  let url = raw.trim().replace(/\/+$/, "");

  const pageIsHttps =
    typeof window !== "undefined" && window.location.protocol === "https:";

  if (pageIsHttps) {
    url = url.replace(/^http:\/\//i, "https://").replace(/^ws:\/\//i, "wss://");
  }
  // Socket.IO accepts a ws(s):// URL; normalise it to the http(s) form it
  // prefers internally so the same string works for the /health probe too.
  url = url.replace(/^wss:\/\//i, "https://").replace(/^ws:\/\//i, "http://");
  // Remove any /socket.io path suffix that may have been accidentally included.
  url = url.replace(/\/socket\.io.*$/, "");
  try {
    const endpoint = new URL(url);
    if (!["http:", "https:"].includes(endpoint.protocol)) return null;
    return endpoint.origin;
  } catch {
    return null;
  }
};

const SESSION_CLIENT_ID_KEY = "vn-client-id";

/**
 * Stable per-browser-session identity so a socket that reconnects (including
 * one after a mid-race page refresh) reclaims the slot held for it during the
 * disconnect grace window instead of showing up as a duplicate ghost car.
 *
 * sessionStorage is deliberate: it survives a reload in the same tab but is
 * scoped per tab, so two tabs are treated as two distinct racers.
 */
let clientId: string | null = null;
export const getClientId = (): string => {
  if (clientId) return clientId;
  try {
    const existing = globalThis.sessionStorage?.getItem(SESSION_CLIENT_ID_KEY);
    if (existing) {
      clientId = existing;
      return clientId;
    }
  } catch {
    /* storage unavailable (privacy mode / SSR) */
  }
  const fallback = `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  let generated = fallback;
  try {
    generated = globalThis.crypto?.randomUUID?.() ?? fallback;
  } catch {
    generated = fallback;
  }
  clientId = generated;
  try {
    globalThis.sessionStorage?.setItem(SESSION_CLIENT_ID_KEY, generated);
  } catch {
    /* non-fatal */
  }
  return clientId;
};

export const hasSocketUrl = (): boolean => getSocketUrl() !== null;

const setConnectionState = (state: ConnectionState) => {
  if (connectionState === state) return;
  connectionState = state;
  stateListeners.forEach((listener) => listener(state));
  // Log state changes for debugging
  if (typeof window !== "undefined") {
    console.log(`[Socket] Connection state: ${state}`);
  }
};

export const getConnectionState = (): ConnectionState => connectionState;

export const onConnectionStateChange = (listener: (state: ConnectionState) => void): (() => void) => {
  stateListeners.add(listener);
  listener(connectionState);
  return () => stateListeners.delete(listener);
};

export const getLatency = (): number | null => latencyMs;

export const onLatencyChange = (listener: (ms: number | null) => void): (() => void) => {
  latencyListeners.add(listener);
  if (latencyMs !== null) listener(latencyMs);
  return () => latencyListeners.delete(listener);
};

const setLatency = (ms: number | null) => {
  latencyMs = ms;
  latencyListeners.forEach((listener) => listener(ms));
};

const pingOnce = (s: Socket) => {
  if (!s.connected) return;
  const sentAt = Date.now();
  s.timeout(4000).emit("ping", (_err: unknown) => {
    // Acknowledged within the timeout: record the round trip.
    if (!_err) setLatency(Date.now() - sentAt);
  });
};

const startLatencyMonitor = (s: Socket) => {
  if (latencyInterval) return;
  pingOnce(s);
  latencyInterval = setInterval(() => pingOnce(s), 5000);
};

const stopLatencyMonitor = () => {
  if (latencyInterval) clearInterval(latencyInterval);
  latencyInterval = null;
  setLatency(null);
};

/** Single shared socket instance. Lazy-created, never duplicated. */
export const initSocket = (): Socket | null => {
  const socketUrl = getSocketUrl();
  if (!socketUrl) {
    setConnectionState("SERVER_OFFLINE");
    return null;
  }
  if (!socket) {
    socket = io(socketUrl, {
      transports: ["polling", "websocket"],
      tryAllTransports: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 8000,
      autoConnect: false,
      timeout: FIRST_TRANSPORT_TIMEOUT,
    });

    socket.io.on("reconnect_attempt", () => {
      if (hasConnected) setConnectionState("RECONNECTING");
    });

    socket.on("connect", () => {
      clearInitialConnection();
      hasConnected = true;
      socket?.io.reconnectionAttempts(4);
      if (socket) socket.io.opts.timeout = 7000;
      setConnectionState("CONNECTED");
      startLatencyMonitor(socket!);
    });

    socket.on("connect_error", (err) => {
      console.warn("[Socket] Connection error:", err.message);
      if (hasConnected) setConnectionState(socket?.active ? "RECONNECTING" : "SERVER_OFFLINE");
    });

    socket.on("disconnect", (reason) => {
      stopLatencyMonitor();
      if (reason === "io server disconnect" || reason === "io client disconnect") {
        setConnectionState("DISCONNECTED");
      } else {
        setConnectionState("RECONNECTING");
      }
    });

    socket.io.on("reconnect_failed", () => {
      setConnectionState("SERVER_OFFLINE");
    });
  }
  return socket;
};

export const getSocket = (): Socket | null => socket;

export const disconnectSocket = () => {
  clearInitialConnection();
  hasConnected = false;
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
  stopLatencyMonitor();
  setConnectionState("DISCONNECTED");
};

/** Force a fresh connection attempt, useful for manual retry. */
export const retryConnection = () => {
  if (socket?.connected) return socket;
  clearInitialConnection();
  socket?.disconnect();
  setConnectionState("DISCONNECTED");
  return connectSocket();
};

export const connectSocket = () => {
  const s = initSocket();
  if (s && !s.active) {
    if (!hasConnected && initialStartedAt === null) {
      initialStartedAt = Date.now();
      wakeTimer = setTimeout(() => {
        if (!s.connected && initialStartedAt !== null) setConnectionState("WAKING");
      }, WAKE_HINT_DELAY);
      deadline = setTimeout(() => {
        clearInitialConnection();
        if (!s.connected) {
          s.disconnect();
          setConnectionState("SERVER_OFFLINE");
        }
      }, INITIAL_CONNECT_TIMEOUT);
    }
    if (connectionState !== "WAKING") setConnectionState("CONNECTING");
    s.connect();
  }
  return s;
};

/**
 * Emit an event and wait for a single response event (or timeout).
 * Rejects on timeout so callers can clear loading state + surface errors.
 */
export const emitWithResponse = <T>(
  emitEvent: string,
  payload: unknown,
  responseEvent: string,
  timeoutMs = 8000,
): Promise<T> => {
  const s = getSocket();
  if (!s?.connected) return Promise.reject(new Error("Multiplayer is currently unavailable. Please try again later."));
  return new Promise<T>((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      s.off(responseEvent, onResponse);
      s.off("error", onError);
      s.off("disconnect", onDisconnect);
    };
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("Server did not respond in time"));
    }, timeoutMs);
    const onResponse = (data: T) => {
      cleanup();
      resolve(data);
    };
    const onError = (message: string) => {
      cleanup();
      reject(new Error(message));
    };
    const onDisconnect = () => onError("Multiplayer is currently unavailable. Please try again later.");
    s.once(responseEvent, onResponse);
    s.once("error", onError);
    s.once("disconnect", onDisconnect);
    s.emit(emitEvent, payload);
  });
};

export const emitEvent = (event: string, data: unknown) => {
  if (socket && socket.connected) {
    socket.emit(event, data);
  }
};

export const onEvent = (event: string, callback: (...args: unknown[]) => void) => {
  socket?.on(event, callback);
};

export const offEvent = (event: string, callback?: (...args: unknown[]) => void) => {
  if (!socket) return;
  if (callback) socket.off(event, callback);
  else socket.off(event);
};

/** Health check for the multiplayer backend (Socket.IO server exposes GET /health). */
export const checkServerHealth = async (): Promise<{ ok: boolean; rooms?: number; uptime?: number }> => {
  const url = getSocketUrl();
  if (!url) return { ok: false };
  try {
    const base = url.replace(/^ws/, "http").replace(/\/socket\.io.*$/, "").replace(/\/$/, "");
    const healthUrl = `${base}/health`;
    const response = await fetch(healthUrl, { method: "GET", signal: AbortSignal.timeout(5000) });
    if (response.ok) {
      return await response.json();
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
};
