import { randomUUID } from "crypto";

/** Generate a unique request ID for API route handlers */
export function generateRequestId(): string {
  return randomUUID();
}
