import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type { SubmissionUpdate } from "../types";

export type SocketStatus = "connecting" | "connected" | "reconnecting" | "disconnected";

/**
 * Maintains a single Socket.io connection and subscribes to updates for a given
 * submission id. Whenever the worker publishes progress for that submission, the
 * `onUpdate` callback fires with the latest state.
 *
 * Also tracks connection status so the UI can show a "Reconnecting…" indicator
 * instead of silently going stale when the socket drops.
 */
export function useSubmissionSocket(
  submissionId: string | null,
  onUpdate: (update: SubmissionUpdate) => void
): SocketStatus {
  const socketRef = useRef<Socket | null>(null);
  const handlerRef = useRef(onUpdate);
  handlerRef.current = onUpdate;
  const [status, setStatus] = useState<SocketStatus>("connecting");

  useEffect(() => {
    if (!socketRef.current) {
      socketRef.current = io({ path: "/socket.io", transports: ["websocket", "polling"] });
    }
    const socket = socketRef.current;
    const handler = (update: SubmissionUpdate) => handlerRef.current(update);

    const onConnect = () => setStatus("connected");
    const onDisconnect = () => setStatus("disconnected");
    const onReconnectAttempt = () => setStatus("reconnecting");

    socket.on("submission:update", handler);
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.io.on("reconnect_attempt", onReconnectAttempt);
    socket.io.on("reconnect", onConnect);

    setStatus(socket.connected ? "connected" : "connecting");

    return () => {
      socket.off("submission:update", handler);
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.io.off("reconnect_attempt", onReconnectAttempt);
      socket.io.off("reconnect", onConnect);
    };
  }, []);

  useEffect(() => {
    const socket = socketRef.current;
    if (!socket || !submissionId) return;
    socket.emit("submission:subscribe", { submissionId });
    return () => {
      socket.emit("submission:unsubscribe", { submissionId });
    };
  }, [submissionId]);

  useEffect(() => {
    return () => {
      socketRef.current?.disconnect();
      socketRef.current = null;
    };
  }, []);

  return status;
}
