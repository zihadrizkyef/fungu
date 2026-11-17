import { describe, expect, it, vi } from "vitest";
import { createSessionId } from "@zcode/contracts";
import { daftarkanHentikanClaude, hentikanClaude } from "../src/app/claudeChatBridge.js";

describe("claudeChatBridge (T-220)", () => {
  it("menghentikan chat Claude yang terdaftar untuk sesi itu", () => {
    const sessionId = createSessionId("uji-stop");
    const hentikan = vi.fn();
    const lepas = daftarkanHentikanClaude(sessionId, hentikan);
    expect(hentikanClaude(sessionId)).toBe(true);
    expect(hentikan).toHaveBeenCalledOnce();
    lepas();
    expect(hentikanClaude(sessionId)).toBe(false);
  });

  it("tidak menghentikan sesi lain", () => {
    const sesiA = createSessionId("uji-stop-a");
    const sesiB = createSessionId("uji-stop-b");
    const hentikan = vi.fn();
    const lepas = daftarkanHentikanClaude(sesiA, hentikan);
    expect(hentikanClaude(sesiB)).toBe(false);
    expect(hentikan).not.toHaveBeenCalled();
    lepas();
  });
});
