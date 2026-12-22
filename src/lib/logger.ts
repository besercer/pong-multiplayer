import pino from "pino";

export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  formatters: {
    level(label) {
      return { level: label };
    },
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});

/** Mask email: "user@example.com" → "u***@e***" */
export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  return `${local[0]}***@${domain[0]}***`;
}

/** Mask IP: "192.168.1.42" → "192.168.x.x" */
export function maskIp(ip: string): string {
  if (ip === "unknown") return ip;
  // IPv4
  const parts = ip.split(".");
  if (parts.length === 4) {
    return `${parts[0]}.${parts[1]}.x.x`;
  }
  // IPv6 or other — just show first segment
  const segments = ip.split(":");
  if (segments.length > 1) {
    return `${segments[0]}:***`;
  }
  return "***";
}
