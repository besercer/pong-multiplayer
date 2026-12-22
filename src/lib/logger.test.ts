import { describe, it, expect } from "vitest";
import { maskEmail, maskIp } from "./logger";

describe("Logger utilities", () => {
  describe("maskEmail", () => {
    it("masks a standard email", () => {
      expect(maskEmail("user@example.com")).toBe("u***@e***");
    });

    it("masks a short email", () => {
      expect(maskEmail("a@b.com")).toBe("a***@b***");
    });

    it("handles invalid email gracefully", () => {
      expect(maskEmail("noemail")).toBe("***");
    });
  });

  describe("maskIp", () => {
    it("masks an IPv4 address", () => {
      expect(maskIp("192.168.1.42")).toBe("192.168.x.x");
    });

    it("masks an IPv6 loopback address", () => {
      expect(maskIp("::1")).toBe(":***");
    });

    it("returns unknown as-is", () => {
      expect(maskIp("unknown")).toBe("unknown");
    });

    it("masks a full IPv6 address", () => {
      expect(maskIp("2001:db8:85a3:0:0:8a2e:370:7334")).toBe("2001:***");
    });
  });
});
