/**
 * SocketContext.jsx
 * ====================
 * Prompt 2 — one shared Socket.IO connection to the Node backend for the
 * whole app, so components don't each open their own connection.
 *
 * Node's Socket.IO server lives on the SAME port as the REST API
 * (see server.js — http.createServer(app) + new Server(server)), so we
 * derive the socket URL from VITE_API_BASE_URL by stripping the trailing
 * "/api", exactly like config/api.js derives its axios baseURL.
 */

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";

const SocketContext = createContext(null);

export const useSocket = () => {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error("useSocket must be used inside <SocketProvider>");
  return ctx;
};

const SOCKET_URL = (import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api").replace(/\/api\/?$/, "");

export function SocketProvider({ children }) {
  const [connected, setConnected] = useState(false);
  const socketRef = useRef(null);

  useEffect(() => {
    const socket = io(SOCKET_URL, {
      transports: ["websocket", "polling"],
      autoConnect: true,
      reconnection: true,
    });
    socketRef.current = socket;

    socket.on("connect", () => setConnected(true));
    socket.on("disconnect", () => setConnected(false));

    return () => {
      socket.disconnect();
    };
  }, []);

  /**
   * Subscribes to a specific analysis job's progress stream.
   * Returns an unsubscribe function — call it in your effect cleanup.
   *
   * @param {string} jobId
   * @param {(data: {stage_index:number, stage:string}) => void} onProgress
   * @param {(data: {success:boolean, result?:object, error?:string}) => void} onComplete
   */
  const subscribeToJob = (jobId, onProgress, onComplete) => {
    const socket = socketRef.current;
    if (!socket || !jobId) return () => {};

    socket.emit("join", jobId);

    const handleProgress = (data) => {
      if (data.job_id === jobId) onProgress?.(data);
    };
    const handleComplete = (data) => {
      if (data.job_id === jobId) onComplete?.(data);
    };

    socket.on("progress", handleProgress);
    socket.on("complete", handleComplete);

    return () => {
      socket.off("progress", handleProgress);
      socket.off("complete", handleComplete);
    };
  };

  return (
    <SocketContext.Provider value={{ socket: socketRef.current, connected, subscribeToJob }}>
      {children}
    </SocketContext.Provider>
  );
}