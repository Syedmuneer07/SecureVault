import {
    describe,
    it,
    expect,
  } from "vitest";
  
  import {
    validateMasterPassword,
    evaluatePassword,
  } from "./passwordStrength";
  
  describe("Master password validation", () => {
    it("rejects short passwords", () => {
      expect(
        validateMasterPassword(
          "short123",
          "short123"
        )
      ).not.toBeNull();
    });
  
    it("rejects mismatched passwords", () => {
      expect(
        validateMasterPassword(
          "A-long-password-for-testing",
          "different-password"
        )
      ).toBe("Passwords do not match.");
    });
  
    it("rejects predictable repeated passwords", () => {
      const password = "a".repeat(20);
  
      expect(
        validateMasterPassword(
          password,
          password
        )
      ).not.toBeNull();
    });
  
    it("rejects passwords exceeding 128 characters", () => {
      const password = "a".repeat(129);
  
      expect(
        validateMasterPassword(
          password,
          password
        )
      ).not.toBeNull();
    });
  
    it("accepts a strong test password", () => {
      const password =
        "7qV!2zK#9mR$4tX@8wL%6nP";
  
      expect(
        validateMasterPassword(
          password,
          password
        )
      ).toBeNull();
    });
  
    it("returns a strength score", () => {
      const result = evaluatePassword(
        "7qV!2zK#9mR$4tX@8wL%6nP"
      );
  
      expect(result.score).toBeGreaterThanOrEqual(3);
  
      expect(result.score).toBeLessThanOrEqual(4);
    });
  });