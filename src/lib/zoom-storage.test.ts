import { afterEach, describe, expect, it } from "vitest";
import { decryptConnectionKey, encryptConnectionKey } from "./connectionKeyCrypto.server";
import { serializeZoomTokenBundle } from "./zoom";

const originalKey = process.env['APP_USER_CONNECTION_KEY_SECRET'];
afterEach(() => {
  if (originalKey === undefined) delete process.env['APP_USER_CONNECTION_KEY_SECRET'];
  else process.env['APP_USER_CONNECTION_KEY_SECRET'] = originalKey;
});

describe("Zoom host credential storage", () => {
  it("encrypts access and refresh tokens and decrypts only server-side", () => {
    process.env['APP_USER_CONNECTION_KEY_SECRET'] = Buffer.alloc(32, 7).toString("base64");
    const serialized = serializeZoomTokenBundle({ accessToken: "synthetic-access", refreshToken: "synthetic-refresh", expiresAt: 1_800_000_000_000 });
    const ciphertext = encryptConnectionKey(serialized);
    expect(ciphertext).not.toContain("synthetic-access");
    expect(ciphertext).not.toContain("synthetic-refresh");
    expect(decryptConnectionKey(ciphertext)).toBe(serialized);
  });
});
