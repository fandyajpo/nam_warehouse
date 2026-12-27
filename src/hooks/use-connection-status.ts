"use client";

import { useSyncExternalStore } from "react";

export type ConnectionStatus = "good" | "bad" | "offline";

interface NetworkInformationLike extends EventTarget {
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
  saveData?: boolean;
}

function getConnection(): NetworkInformationLike | undefined {
  if (typeof navigator === "undefined") return undefined;
  return (navigator as Navigator & { connection?: NetworkInformationLike }).connection;
}

function readSnapshot(): string {
  if (typeof navigator === "undefined") return "online|unknown";
  if (!navigator.onLine) return "offline";
  const connection = getConnection();
  const type = connection?.effectiveType ?? "unknown";
  const downlink = connection?.downlink ?? -1;
  const rtt = connection?.rtt ?? -1;
  const saveData = connection?.saveData ? "1" : "0";
  return `online|${type}|${downlink}|${rtt}|${saveData}`;
}

function subscribe(onChange: () => void): () => void {
  const connection = getConnection();
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  connection?.addEventListener("change", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
    connection?.removeEventListener("change", onChange);
  };
}

function parseStatus(snapshot: string): ConnectionStatus {
  if (snapshot === "offline") return "offline";
  const [state, type, downlink, rtt, saveData] = snapshot.split("|");
  if (state !== "online") return "offline";
  if (type === "slow-2g" || type === "2g" || type === "3g") return "bad";
  if (saveData === "1") return "bad";
  const downlinkMbps = Number(downlink);
  const rttMs = Number(rtt);
  if (downlinkMbps > 0 && downlinkMbps < 1.5) return "bad";
  if (rttMs > 0 && rttMs > 400) return "bad";
  return "good";
}

export function useConnectionStatus(): ConnectionStatus {
  const snapshot = useSyncExternalStore(subscribe, readSnapshot, () => "online|unknown");
  return parseStatus(snapshot);
}
