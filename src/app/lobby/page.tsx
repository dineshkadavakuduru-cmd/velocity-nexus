"use client";

import { useState, useCallback, useEffect, useSyncExternalStore, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "motion/react";
import { NeonText, GlassmorphicPanel, SparklesBackground, LatencyIndicator } from "@/components/ui";
import { RoomCreator, PlayerList, ChatBox, ReadyButton } from "@/components/lobby";
import { COLORS } from "@/lib/constants";
import { useLobbyStore } from "@/stores/lobbyStore";
import { useMultiplayer } from "@/hooks/useMultiplayer";
import { getConnectionState, onConnectionStateChange, retryConnection } from "@/lib/socket";

const Lobby = ({ inviteCode }: { inviteCode: string }) => {
  const [mode, setMode] = useState<"create" | "join">(inviteCode ? "join" : "create");
  const { roomCode, settings, isLoading, error: lobbyError } = useLobbyStore();
  const { createRoom, joinRoom, leaveRoom, raceStatus } = useMultiplayer(true);
  const router = useRouter();
  const [playerName, setPlayerName] = useState("Racer");
  const [joinCode, setJoinCode] = useState(inviteCode);
  const connectionState = useSyncExternalStore(onConnectionStateChange, getConnectionState, () => "CONNECTING");

  const handleCreateRoom = useCallback(() => {
    createRoom(playerName, settings);
  }, [createRoom, playerName, settings]);

  const handleJoinRoom = useCallback(() => {
    joinRoom(joinCode.toUpperCase(), playerName);
  }, [joinCode, playerName, joinRoom]);

  const handleCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.toUpperCase().slice(0, 6);
    setJoinCode(value);
  };

  useEffect(() => {
    if (roomCode && (raceStatus === "countdown" || raceStatus === "racing")) {
      router.replace("/race?mode=multiplayer");
    }
  }, [roomCode, raceStatus, router]);

  const getConnectionStatusText = () => {
    switch (connectionState) {
      case "CONNECTING":
        return "Connecting to multiplayer server...";
      case "CONNECTED":
        return "Connected to multiplayer server";
      case "RECONNECTING":
        return "Reconnecting...";
      case "DISCONNECTED":
        return "Disconnected from server";
      case "SERVER_OFFLINE":
        return "Multiplayer server unavailable";
      default:
        return "Unknown connection state";
    }
  };

  const getConnectionStatusColor = () => {
    switch (connectionState) {
      case "CONNECTED":
        return COLORS.neonGreen;
      case "CONNECTING":
      case "RECONNECTING":
        return COLORS.neonOrange;
      case "DISCONNECTED":
      case "SERVER_OFFLINE":
        return COLORS.accent;
      default:
        return COLORS.textSecondary;
    }
  };

  if (!roomCode) {
    return (
      <div className="min-h-screen w-full bg-background relative overflow-hidden">
        <SparklesBackground className="absolute inset-0" density={0.5} />

        <div className="relative z-10 min-h-screen flex flex-col items-center justify-center px-6 py-12">
          <motion.div
            className="text-center mb-12"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
          >
            <NeonText color={COLORS.primary} glowIntensity="high" className="text-4xl sm:text-6xl mb-4">
              MULTIPLAYER LOBBY
            </NeonText>

            <p className="text-secondary max-w-2xl mx-auto text-lg">
              Create a room to race friends, or join an existing room with a 6-character code.
            </p>
            <motion.p
              className="mt-4 text-sm"
              style={{ color: getConnectionStatusColor() }}
              role="status"
            >
              {getConnectionStatusText()}
            </motion.p>
            <div className="mt-3 flex justify-center">
              <LatencyIndicator />
            </div>
            {connectionState !== "CONNECTED" && (
              <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-sm">
                <button onClick={retryConnection} className="underline underline-offset-4 text-secondary hover:text-foreground">
                  Retry
                </button>
                <a href="/race?mode=single" className="underline underline-offset-4 text-secondary hover:text-foreground">
                  Play single-player instead
                </a>
              </div>
            )}
          </motion.div>

          <div className="flex gap-4 mb-8">
            <motion.button
              onClick={() => setMode("create")}
              className={`px-6 py-2 rounded-full font-display font-bold transition-all`}
              style={{
                background: mode === "create"
                  ? `linear-gradient(135deg, ${COLORS.primary}30, ${COLORS.neonOrange}30)`
                  : "rgba(30, 30, 30, 0.6)",
                color: mode === "create" ? COLORS.primary : COLORS.textSecondary,
                border: `1px solid ${mode === "create" ? COLORS.primary : COLORS.border}`,
              }}
              whileHover={{ scale: 1.05 }}
            >
              CREATE ROOM
            </motion.button>
            <motion.button
              onClick={() => setMode("join")}
              className={`px-6 py-2 rounded-full font-display font-bold transition-all`}
              style={{
                background: mode === "join"
                  ? `linear-gradient(135deg, ${COLORS.neonOrange}30, ${COLORS.primary}30)`
                  : "rgba(30, 30, 30, 0.6)",
                color: mode === "join" ? COLORS.neonOrange : COLORS.textSecondary,
                border: `1px solid ${mode === "join" ? COLORS.neonOrange : COLORS.border}`,
              }}
              whileHover={{ scale: 1.05 }}
            >
              JOIN ROOM
            </motion.button>
          </div>

          <AnimatePresence mode="wait">
            {mode === "create" ? (
              <motion.div
                key="create"
                initial={{ opacity: 0, x: -50 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 50 }}
                transition={{ duration: 0.3 }}
                className="w-full max-w-md"
              >
                <GlassmorphicPanel className="p-6" hover>
                  <NeonText color={COLORS.primary} className="text-xl mb-4">
                    CREATE ROOM
                  </NeonText>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm text-secondary mb-2">Your Name</label>
                      <input
                        type="text"
                        value={playerName}
                        onChange={(e) => setPlayerName(e.target.value)}
                        className="w-full px-4 py-2 rounded-lg bg-input border border-border text-foreground focus:outline-none focus:border-primary transition-colors"
                        placeholder="Enter your name"
                      />
                    </div>

                    <RoomCreator />
                  </div>

                  <div className="mt-4">
                    <motion.button
                      onClick={handleCreateRoom}
                      disabled={isLoading || connectionState !== "CONNECTED"}
                      className="w-full px-6 py-3 rounded-xl font-display font-bold text-lg"
                      style={{
                        background: connectionState === "CONNECTED"
                          ? `linear-gradient(135deg, ${COLORS.primary}40, ${COLORS.neonOrange}40)`
                          : "rgba(40, 40, 40, 0.4)",
                        border: `1px solid ${connectionState === "CONNECTED" ? COLORS.primary : COLORS.border}`,
                        color: COLORS.textPrimary,
                      }}
                      whileHover={connectionState === "CONNECTED" ? { boxShadow: `${COLORS.primary}30 0 0 20px, ${COLORS.neonOrange}20 0 0 30px` } : {}}
                      whileTap={connectionState === "CONNECTED" ? { scale: 0.95 } : {}}
                    >
                      {connectionState === "CONNECTED" ? "CREATE RACE" : "WAITING FOR SERVER..."}
                    </motion.button>
                  </div>
                </GlassmorphicPanel>
              </motion.div>
            ) : (
              <motion.div
                key="join"
                initial={{ opacity: 0, x: 50 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -50 }}
                transition={{ duration: 0.3 }}
                className="w-full max-w-md"
              >
                <GlassmorphicPanel className="p-6" hover>
                  <NeonText color={COLORS.neonOrange} className="text-xl mb-4">
                    JOIN ROOM
                  </NeonText>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm text-secondary mb-2">Your Name</label>
                      <input
                        type="text"
                        value={playerName}
                        onChange={(e) => setPlayerName(e.target.value)}
                        className="w-full px-4 py-2 rounded-lg bg-input border border-border text-foreground focus:outline-none focus:border-primary transition-colors"
                        placeholder="Enter your name"
                      />
                    </div>

                    <div>
                      <label className="block text-sm text-secondary mb-2">Room Code</label>
                      <input
                        type="text"
                        value={joinCode}
                        onChange={handleCodeChange}
                        className="w-full px-4 py-3 rounded-lg bg-input border-2 border-primary text-foreground text-center text-3xl font-display font-bold tracking-widest focus:outline-none focus:border-secondary transition-all"
                        placeholder="______"
                        maxLength={6}
                      />
                      <div className="mt-2 text-center text-xs text-secondary">
                        Enter the 6-character room code
                      </div>
                    </div>
                  </div>

                  <motion.button
                    onClick={handleJoinRoom}
                    disabled={joinCode.length !== 6 || isLoading || connectionState !== "CONNECTED"}
                    className="mt-4 w-full px-6 py-3 rounded-xl font-display font-bold text-lg transition-all"
                    style={{
                      background: joinCode.length === 6 && connectionState === "CONNECTED"
                        ? `linear-gradient(135deg, ${COLORS.neonOrange}40, ${COLORS.primary}40)`
                        : "rgba(40, 40, 40, 0.4)",
                      border: `1px solid ${COLORS.neonOrange}`,
                      color: COLORS.textPrimary,
                    }}
                    whileHover={joinCode.length === 6 && connectionState === "CONNECTED" ? { boxShadow: `${COLORS.neonOrange}30 0 0 20px` } : {}}
                    whileTap={joinCode.length === 6 && connectionState === "CONNECTED" ? { scale: 0.95 } : {}}
                  >
                    {connectionState === "CONNECTED" ? "JOIN RACE" : "WAITING FOR SERVER..."}
                  </motion.button>
                </GlassmorphicPanel>
              </motion.div>
            )}
          </AnimatePresence>

          {lobbyError && (
            <motion.div
              className="mt-4 px-4 py-2 rounded-lg text-center"
              style={{
                background: "rgba(255, 145, 0, 0.2)",
                border: `1px solid ${COLORS.neonOrange}`,
                color: COLORS.neonOrange,
              }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              {lobbyError}
            </motion.div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-background relative overflow-hidden">
      <SparklesBackground className="absolute inset-0" density={0.5} />

      <div className="relative z-10 min-h-screen flex flex-col items-center px-6 py-12">
        <motion.div
          className="text-center mb-8"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <NeonText color={COLORS.primary} glowIntensity="high" className="text-2xl">
            ROOM {roomCode}
          </NeonText>
          {connectionState !== "CONNECTED" && (
            <div className="mt-3 flex flex-wrap justify-center gap-3 text-sm">
              <span role="status">{getConnectionStatusText()}</span>
              <button onClick={retryConnection} className="underline">Retry</button>
              <a href="/race?mode=single" className="underline">Play single-player instead</a>
            </div>
          )}
        </motion.div>

        <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <PlayerList />
            <ChatBox />
          </div>

          <div className="space-y-6">
            <ReadyButton />
            <motion.button
              onClick={leaveRoom}
              className="w-full px-6 py-2 rounded-xl font-display font-bold text-sm"
              style={{ border: `1px solid ${COLORS.border}`, color: COLORS.textSecondary }}
              whileTap={{ scale: 0.95 }}
            >
              LEAVE ROOM
            </motion.button>
          </div>
        </div>
      </div>
    </div>
  );
};

function LobbyInvite() {
  const searchParams = useSearchParams();
  const code = searchParams.get("code")?.trim().toUpperCase() ?? "";
  const inviteCode = /^[A-Z2-9]{6}$/.test(code) ? code : "";
  return <Lobby key={inviteCode} inviteCode={inviteCode} />;
}

export default function LobbyPage() {
  return (
    <Suspense fallback={<p className="p-6" role="status">Loading multiplayer lobby...</p>}>
      <LobbyInvite />
    </Suspense>
  );
}


