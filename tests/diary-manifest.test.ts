import { describe, expect, it } from "vitest";
import { ARGON2ID_PARAMS, bytesToBase64, randomBytes } from "@/lib/crypto/diary";
import {
  buildDiaryMetaManifest,
  buildVaultManifest,
  parseDiaryMetaManifest,
  parseVaultManifest,
  serializeDiaryMetaManifest,
  serializeVaultManifest,
} from "@/lib/diaries/manifest";

const diary = {
  id: "11111111-1111-4111-8111-111111111111",
  title: "Q1 check-in",
  recordedAt: "2026-03-15",
  notes: "Feeling good.",
  r2ObjectKey: "users/" + "a".repeat(64) + "/diaries/11111111-1111-4111-8111-111111111111/video.enc",
  thumbObjectKey:
    "users/" + "a".repeat(64) + "/diaries/11111111-1111-4111-8111-111111111111/thumb.enc",
  wrappedFileKey: "d3JhcHBlZA==",
  wrapIv: "aXZpdml2aXZpdg==",
  chunkSize: 1024 * 1024,
  ciphertextBytes: 4096,
  mimeType: "video/mp4",
};

describe("diary manifests", () => {
  it("serializes and parses a per-diary meta.json", () => {
    const manifest = buildDiaryMetaManifest(diary, "2026-12-29T00:00:00.000Z");
    const raw = serializeDiaryMetaManifest(manifest);
    expect(parseDiaryMetaManifest(raw)).toEqual(manifest);
    expect(manifest.wrappedFileKey).toBe(diary.wrappedFileKey);
    expect(manifest.wrapIv).toBe(diary.wrapIv);
    expect(raw).not.toMatch(/passphrase|masterKey|recoveryKey/i);
  });

  it("serializes vault.json with public KDF parameters only", () => {
    const salt = bytesToBase64(randomBytes(16));
    const manifest = buildVaultManifest(
      {
        kdfSalt: salt,
        verifierIv: "aXZpdml2aXZpdg==",
        verifierCt: "dmVyaWZpZXI=",
      },
      "2026-12-29T00:00:00.000Z"
    );
    const raw = serializeVaultManifest(manifest);
    const parsed = parseVaultManifest(raw);
    expect(parsed.salt).toBe(salt);
    expect(parsed.verifierCiphertext).toBe("dmVyaWZpZXI=");
    expect(parsed.iterations).toBe(ARGON2ID_PARAMS.iterations);
    expect(parsed.memorySize).toBe(ARGON2ID_PARAMS.memorySize);
    expect(parsed.parallelism).toBe(ARGON2ID_PARAMS.parallelism);
    expect(parsed.hashLength).toBe(ARGON2ID_PARAMS.hashLength);
    expect(raw).not.toMatch(/passphrase|masterKey|recoveryKey/i);
  });

  it("rejects a diary that is missing wrapped key material", () => {
    expect(() =>
      buildDiaryMetaManifest({ ...diary, wrappedFileKey: null })
    ).toThrow(/missing encrypted media fields/);
  });
});
