import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api";
import { errorText } from "./errors";

describe("errorText (SVC-375, SVC-509)", () => {
  const coded = new ApiError(
    409,
    "Remove your team members before deleting your account.",
    undefined,
    "TEAM_HAS_PROS",
  );

  describe("below 500: the server's message is user copy", () => {
    it("shows the backend's message in English, coded or not", () => {
      // FAILURE CAUGHT: the 5xx guard is widened to 4xx, so "This phone is
      // already registered" (a raw HTTPException detail, user copy by api.ts
      // policy) becomes a generic fallback and the user can't tell what's wrong.
      expect(errorText(new ApiError(400, "This phone is already registered"), "fallback")).toBe(
        "This phone is already registered",
      );
      expect(errorText(coded, "fallback")).toBe(
        "Remove your team members before deleting your account.",
      );
    });

    it("translates a known code in hi", () => {
      expect(errorText(coded, "x", "hi")).toBe(
        "अकाउंट डिलीट करने से पहले अपनी टीम के सदस्यों को हटाएँ।",
      );
    });

    it("falls back to the backend's English for an uncoded or unknown code in hi", () => {
      expect(errorText(new ApiError(400, "Bad thing"), "x", "hi")).toBe("Bad thing");
      expect(errorText(new ApiError(400, "Odd", undefined, "NEW_CODE"), "x", "hi")).toBe("Odd");
    });
  });

  describe("network failures: never a raw browser string (SVC-509)", () => {
    it("shows the fallback in English", () => {
      // FAILURE CAUGHT: English returns err.message for any Error, so a dropped
      // network shows the browser's "Failed to fetch" instead of the screen's copy.
      expect(errorText(new TypeError("Failed to fetch"), "fallback")).toBe("fallback");
      expect(errorText("weird", "fallback")).toBe("fallback");
    });

    it("shows the fallback in hi", () => {
      expect(errorText(new TypeError("Failed to fetch"), "फिर से कोशिश करें", "hi")).toBe(
        "फिर से कोशिश करें",
      );
    });
  });

  describe("5xx: our failure, never the server's raw text (SVC-509)", () => {
    const placeholder = new ApiError(500, "API error: 500 Internal Server Error");

    it("shows the fallback in English for a 5xx without a known code", () => {
      // FAILURE CAUGHT: apiFetch's "API error: 500 Internal Server Error"
      // placeholder reaches an English toast.
      expect(errorText(placeholder, "fallback")).toBe("fallback");
    });

    it("shows the fallback in hi for a 5xx without a known code", () => {
      // FAILURE CAUGHT: hi/mr return err.message for an uncoded ApiError, so the
      // 5xx placeholder (or exception text in an AppException message) leaks.
      expect(errorText(placeholder, "फिर से कोशिश करें", "hi")).toBe("फिर से कोशिश करें");
    });

    it("shows the fallback for a 5xx whose code has no translation", () => {
      // FAILURE CAUGHT: the guard checks "has a code" instead of "has copy for
      // the code", so an untranslated 5xx code lets its raw message through.
      const odd = new ApiError(502, "Profile photo upload failed: boom", undefined, "NEW_CODE");
      expect(errorText(odd, "fallback")).toBe("fallback");
      expect(errorText(odd, "फिर से कोशिश करें", "hi")).toBe("फिर से कोशिश करें");
    });

    it("shows a known 5xx code's curated copy, English included", () => {
      // FAILURE CAUGHT: the 5xx guard swallows curated copy (KYC_UPLOAD_FAILED
      // becomes a generic fallback), or English keeps the raw message, which
      // can carry exception text.
      const kyc = new ApiError(
        502,
        "KYC upload failed: S3 timeout",
        undefined,
        "KYC_UPLOAD_FAILED",
      );
      expect(errorText(kyc, "fallback")).toBe(
        "Your photos couldn’t be uploaded. Please try again.",
      );
      expect(errorText(kyc, "x", "hi")).toBe(
        "आपकी फ़ोटो अपलोड नहीं हो सकीं। कृपया फिर से कोशिश करें।",
      );
    });
  });
});
