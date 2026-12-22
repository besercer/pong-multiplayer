// Maps server error codes to i18n keys — unknown codes collapse to UNKNOWN
// so next-intl never receives a missing key (PONG-33).

const KNOWN_ERROR_CODES = new Set([
  "INVALID_SIZE",
  "TOO_MANY_TOURNAMENTS",
  "ALREADY_IN_TOURNAMENT",
  "NOT_JOINABLE",
  "TOURNAMENT_FULL",
  "NOT_STARTABLE",
  "NOT_CREATOR",
  "NOT_FULL",
  "INVALID_PAYLOAD",
]);

export function knownErrorCode(code: string): string {
  return KNOWN_ERROR_CODES.has(code) ? code : "UNKNOWN";
}
