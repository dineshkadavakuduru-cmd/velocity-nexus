import { acceptPose, advanceGate } from "./course-rules";
import type { Server, Socket } from "socket.io";
import type { PlayerState } from "./types";
import {
  DISCONNECT_GRACE_MS,
  broadcastGameState,
  calculateRaceResults,
  clearGraceTimer,
  createRoom,
  destroyRoom,
  forgetGraceTimer,
  playerRooms,
  publicPlayer,
  roomRoster,
  removePlayerFromRoom,
  rooms,
  schedulePostRaceCleanup,
  setGraceTimer,
  startCountdown,
  rematch,
} from "./rooms";
import {
  clampPlayerUpdate,
  isPlausibleMovement,
  sanitizeChatMessage,
  sanitizeClientId,
  sanitizePlayerName,
  sanitizeRaceSettings,
  validateRoomCode,
} from "./validation";

/** Sliding-window per-socket rate limiter with explicit cleanup. */
const makeRateLimiter = (maxEvents: number, windowMs: number) => {
  const stamps = new Map<string, number[]>();
  return {
    allow: (socketId: string): boolean => {
      const now = Date.now();
      const arr = (stamps.get(socketId) ?? []).filter((t) => now - t < windowMs);
      if (arr.length >= maxEvents) {
        stamps.set(socketId, arr);
        return false;
      }
      arr.push(now);
      stamps.set(socketId, arr);
      return true;
    },
    /** Drop a socket's history so the map never grows without bound. */
    clear: (socketId: string): void => {
      stamps.delete(socketId);
    },
  };
};

const playerUpdateLimiter = makeRateLimiter(35, 1000);
const chatLimiter = makeRateLimiter(2, 1000);
/** Guard room creation/join-churn and room-code enumeration. */
const roomActionLimiter = makeRateLimiter(10, 10000);
/** Guard ready toggles / race starts. */
const raceActionLimiter = makeRateLimiter(10, 1000);

const allowPlayerUpdate = (id: string) => playerUpdateLimiter.allow(id);
const allowChat = (id: string) => chatLimiter.allow(id);
const allowRoomAction = (id: string) => roomActionLimiter.allow(id);
const allowRaceAction = (id: string) => raceActionLimiter.allow(id);

const clearSocketState = (socketId: string) => {
  playerUpdateLimiter.clear(socketId);
  chatLimiter.clear(socketId);
  roomActionLimiter.clear(socketId);
  raceActionLimiter.clear(socketId);
};

const log = (socketId: string, roomCode: string | undefined, msg: string) => {
  console.log(`[socket=${socketId}]${roomCode ? `[room=${roomCode}]` : ""} ${msg}`);
};

const emitRoomUpdate = (io: Server, roomCode: string) => {
  const room = rooms.get(roomCode);
  if (!room) return;
  room.activityAt = Date.now();
  io.to(roomCode).emit("room_update", {
    players: roomRoster(room),
    settings: room.settings,
    roomCode: room.roomCode,
    hostId: room.hostId,
  });
};

export const setupSocketServer = (io: Server) => {
  io.on("connection", (socket: Socket) => {
    log(socket.id, undefined, "connected");

    socket.on("create_room", (data: { settings?: unknown; playerName?: unknown; clientId?: unknown }) => {
      if (!allowRoomAction(socket.id)) {
        socket.emit("error", "Too many room actions, slow down");
        return;
      }
      const settings = sanitizeRaceSettings(data?.settings);
      const name = sanitizePlayerName(data?.playerName);
      const clientId = sanitizeClientId(data?.clientId);
      if (playerRooms.has(socket.id)) {
        socket.emit("error", "Already in a room");
        return;
      }
      const room = createRoom(settings, socket.id, name, clientId);
      socket.join(room.roomCode);
      log(socket.id, room.roomCode, `room created by "${name}"`);
      socket.emit("room_created", {
        roomCode: room.roomCode,
        players: roomRoster(room),
        settings: room.settings,
        isHost: true,
        playerId: socket.id,
      });
    });

    socket.on("join_room", (data: { roomCode?: unknown; playerName?: unknown; clientId?: unknown }) => {
      if (!allowRoomAction(socket.id)) {
        socket.emit("error", "Too many room actions, slow down");
        return;
      }
      const code = validateRoomCode(data?.roomCode);
      if (!code) {
        socket.emit("error", "Invalid room code");
        return;
      }
      if (playerRooms.has(socket.id)) {
        socket.emit("error", "Already in a room");
        return;
      }
      const room = rooms.get(code);
      if (!room) {
        socket.emit("error", "Room not found");
        return;
      }
      const clientId = sanitizeClientId(data?.clientId);

      // Reconnect: a socket presenting the same clientId reclaims the slot
      // held for it during the disconnect grace window instead of spawning a
      // duplicate ghost. Does not consume extra capacity and works even after
      // the race has started.
      if (clientId) {
        for (const [existingId, existing] of room.players) {
          if (existing.clientId !== clientId) continue;
          if (existing.isConnected && existingId !== socket.id) {
            socket.emit("error", "Already connected from another session");
            return;
          }
          // Cancel the pending grace-window removal for the disconnected slot.
          clearGraceTimer(existingId);
          room.players.delete(existingId);
          if (playerRooms.get(existingId) === code) playerRooms.delete(existingId);
          if (room.hostId === existingId) room.hostId = socket.id;
          existing.id = socket.id;
          existing.isConnected = true;
          existing.lastUpdateAt = Date.now();
          room.players.set(socket.id, existing);
          playerRooms.set(socket.id, code);
          socket.join(code);
          log(socket.id, code, `rejoined as "${existing.name}"`);
          socket.emit("joined_room", {
            success: true,
            roomCode: room.roomCode,
            players: roomRoster(room),
            settings: room.settings,
            isHost: room.hostId === socket.id,
            playerId: socket.id,
            hostId: room.hostId,
            status: room.status,
          });
          emitRoomUpdate(io, code);
          if(room.results) socket.emit("race_finish",{results:room.results});
          return;
        }
      }

      if (room.players.size >= room.settings.maxPlayers) {
        socket.emit("error", "Room is full");
        return;
      }
      if (room.status !== "lobby") {
        socket.emit("error", "Race already in progress");
        return;
      }
      const baseName = sanitizePlayerName(data?.playerName);
      let name = baseName;
      let suffix = 2;
      const names = new Set([...room.players.values()].map(player => player.name.toLowerCase()));
      while (names.has(name.toLowerCase())) {
        const label = " " + suffix++;
        name = baseName.slice(0, 20 - label.length) + label;
      }
      socket.join(code);
      playerRooms.set(socket.id, code);
      const player: PlayerState = {
        id: socket.id,
        clientId,
        name,
        position: { x: 0, y: 1, z: 0 },
        rotation: { x: 0, y: 0, z: 0, w: 1 },
        velocity: { x: 0, y: 0, z: 0 },
        steering: 0,
        throttle: 0,
        brake: false,
        nitro: false,
        currentLap: 1,
        checkpoint: 0,
        finished: false,
        finishTime: 0,
        carId: room.settings.carId,
        isAI: false,
        isReady: false,
        isConnected: true,
        lastUpdateAt: Date.now(),
      };
      room.players.set(socket.id, player);
      log(socket.id, code, `joined as "${name}"`);
      emitRoomUpdate(io, code);
      socket.emit("joined_room", {
        success: true,
        roomCode: room.roomCode,
        players: roomRoster(room),
        settings: room.settings,
        isHost: false,
        playerId: socket.id,
        hostId: room.hostId,
        status: room.status,
      });
      socket.to(code).emit("player_joined", publicPlayer(player));
    });

    socket.on("leave_room", () => {
      const roomCode = playerRooms.get(socket.id);
      if (!roomCode) return;
      clearGraceTimer(socket.id);
      socket.leave(roomCode);
      log(socket.id, roomCode, "left room");
      removePlayerFromRoom(io, roomCode, socket.id);
    });

    socket.on("ready_state", (data: { roomCode?: unknown; isReady?: unknown }) => {
      if (!allowRaceAction(socket.id)) return;
      const roomCode = validateRoomCode(data?.roomCode) ?? playerRooms.get(socket.id);
      if (!roomCode) return;
      const room = rooms.get(roomCode);
      if (!room || room.status !== "lobby") return;
      const player = room.players.get(socket.id);
      if (!player) return;
      player.isReady = data?.isReady === true;
      room.players.set(socket.id, player);
      emitRoomUpdate(io, roomCode);
    });

    socket.on("start_race", (data: { roomCode?: unknown }) => {
      if (!allowRaceAction(socket.id)) return;
      const roomCode = validateRoomCode(data?.roomCode) ?? playerRooms.get(socket.id);
      if (!roomCode) return;
      const room = rooms.get(roomCode);
      if (!room || room.hostId !== socket.id) {
        socket.emit("error", "Only the host can start the race");
        return;
      }
      if (room.status !== "lobby") return;
      if (room.players.size < 2) {
        socket.emit("error", "At least two players are required");
        return;
      }
      const allReady = Array.from(room.players.values()).every((p) => p.isReady && p.isConnected);
      if (!allReady) {
        socket.emit("error", "Not all players are ready");
        return;
      }
      startCountdown(io, room);
    });

    socket.on("player_update", (data: Record<string, unknown>) => {
      if (!allowPlayerUpdate(socket.id)) return;
      const roomCode = validateRoomCode((data as { roomCode?: unknown })?.roomCode) ?? playerRooms.get(socket.id);
      if (!roomCode) return;
      const room = rooms.get(roomCode);
      if (!room || room.status !== "racing") return;
      const player = room.players.get(socket.id);
      if (!player || player.finished) return;
      const update = clampPlayerUpdate(data);
      const now=Date.now();
      if (!update || !acceptPose(room,player,update,now)) return;
      const previous=player.position;
      const {position,rotation,velocity,steering,throttle,brake,nitro}=update;
      Object.assign(player,{position,rotation,velocity,steering,throttle,brake,nitro,lastUpdateAt:now});
      advanceGate(room,player,previous,now);
    });

    socket.on("request_rematch",()=>{
      if(!allowRaceAction(socket.id)) return;
      const room=rooms.get(playerRooms.get(socket.id)??"");
      if(room?.status==="finished" && room.hostId===socket.id) rematch(io,room);
    });
    socket.on("chat_message", (data: { roomCode?: unknown; message?: unknown }) => {
      if (!allowChat(socket.id)) {
        socket.emit("error", "Chat rate limit exceeded");
        return;
      }
      const roomCode = validateRoomCode(data?.roomCode) ?? playerRooms.get(socket.id);
      if (!roomCode) return;
      const room = rooms.get(roomCode);
      if (!room) return;
      const player = room.players.get(socket.id);
      if (!player) return;
      const message = sanitizeChatMessage(data?.message);
      if (!message) return;
      room.activityAt=Date.now();
      io.to(roomCode).emit("chat_message", {
        playerId: socket.id,
        playerName: player.name,
        message,
        timestamp: Date.now(),
      });
    });

    // Latency probe: client emits "ping" and we ack immediately so it can
    // measure round-trip time without a full reconnect cycle.
    socket.on("ping", (ack?: (payload: { t: number }) => void) => {
      if (typeof ack === "function") ack({ t: Date.now() });
    });

    socket.on("disconnect", () => {
      clearSocketState(socket.id);
      log(socket.id, playerRooms.get(socket.id), "disconnected");
      const roomCode = playerRooms.get(socket.id);
      if (!roomCode) return;
      const room = rooms.get(roomCode);
      if (!room) {
        playerRooms.delete(socket.id);
        return;
      }
      const player = room.players.get(socket.id);
      if (player) {
        player.isConnected = false;
        room.players.set(socket.id, player);
        emitRoomUpdate(io, roomCode);
      }
      // Grace period: keep slot + mapping so a quick reconnect can rejoin.
      // The timer is tracked so a rejoin (or room teardown) cancels it — no
      // dangling timeout, no late removal of a live player.
      setGraceTimer(
        socket.id,
        setTimeout(() => {
          forgetGraceTimer(socket.id);
          const current = rooms.get(roomCode);
          if (!current) return;
          const p = current.players.get(socket.id);
          if (p && !p.isConnected) {
            log(socket.id, roomCode, "disconnect grace expired, removing");
            removePlayerFromRoom(io, roomCode, socket.id);
          }
        }, DISCONNECT_GRACE_MS),
      );
    });
  });
};

export { destroyRoom };
