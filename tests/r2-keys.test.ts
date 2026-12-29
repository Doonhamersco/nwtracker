import { describe, expect, it } from "vitest";
import {
  canonicalDiaryKey,
  diaryMetaKey,
  diaryMetaKeyFromObjectKey,
  diaryThumbKey,
  diaryVaultKey,
  diaryVideoKey,
  isDiaryMediaKey,
  isDiaryObjectKey,
  parseDiaryKey,
} from "@/lib/r2-keys";
import { diaryPresignSchema, createDiarySchema } from "@/lib/validators/diaries";

const DIARY_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "a".repeat(64);
const OTHER_ID = "b".repeat(64);

describe("diary R2 keys", () => {
  it("builds media and manifest keys next to each other", () => {
    expect(diaryVideoKey(DIARY_ID)).toBe(`diaries/${DIARY_ID}/video.enc`);
    expect(diaryThumbKey(DIARY_ID)).toBe(`diaries/${DIARY_ID}/thumb.enc`);
    expect(diaryMetaKey(DIARY_ID)).toBe(`diaries/${DIARY_ID}/meta.json`);
    expect(diaryVaultKey()).toBe("diaries/vault.json");
    expect(diaryMetaKeyFromObjectKey(`users/${USER_ID}/diaries/${DIARY_ID}/video.enc`)).toBe(
      `users/${USER_ID}/diaries/${DIARY_ID}/meta.json`
    );
  });

  it("accepts ciphertext and recovery manifests, and rejects other objects", () => {
    expect(isDiaryMediaKey(`diaries/${DIARY_ID}/video.enc`)).toBe(true);
    expect(isDiaryMediaKey(`diaries/${DIARY_ID}/meta.json`)).toBe(false);
    expect(isDiaryObjectKey(`diaries/${DIARY_ID}/video.enc`)).toBe(true);
    expect(isDiaryObjectKey(`diaries/${DIARY_ID}/thumb.enc`)).toBe(true);
    expect(isDiaryObjectKey(`diaries/${DIARY_ID}/meta.json`)).toBe(true);
    expect(isDiaryObjectKey("diaries/vault.json")).toBe(true);
    expect(isDiaryObjectKey(`users/${USER_ID}/diaries/${DIARY_ID}/meta.json`)).toBe(true);
    expect(isDiaryObjectKey(`users/${USER_ID}/diaries/vault.json`)).toBe(true);
    expect(isDiaryObjectKey(`diaries/${DIARY_ID}/notes.json`)).toBe(false);
    expect(isDiaryObjectKey(`users/${USER_ID}/diaries/vault.json.bak`)).toBe(false);
    expect(isDiaryObjectKey("../vault.json")).toBe(false);
  });

  it("parses vault and meta keys", () => {
    expect(parseDiaryKey("diaries/vault.json")).toEqual({
      userId: null,
      diaryId: null,
      kind: "vault",
    });
    expect(parseDiaryKey(`users/${USER_ID}/diaries/${DIARY_ID}/meta.json`)).toEqual({
      userId: USER_ID,
      diaryId: DIARY_ID,
      kind: "meta",
    });
  });

  it("canonicalizes writes under the signed-in user and keeps owner legacy reads", () => {
    expect(canonicalDiaryKey(diaryMetaKey(DIARY_ID), USER_ID, "write", USER_ID)).toBe(
      `users/${USER_ID}/diaries/${DIARY_ID}/meta.json`
    );
    expect(canonicalDiaryKey(diaryVaultKey(), USER_ID, "write", USER_ID)).toBe(
      `users/${USER_ID}/diaries/vault.json`
    );
    expect(canonicalDiaryKey(diaryMetaKey(DIARY_ID), USER_ID, "read", USER_ID)).toBe(
      diaryMetaKey(DIARY_ID)
    );
    expect(canonicalDiaryKey(diaryVaultKey(), USER_ID, "read", USER_ID)).toBe("diaries/vault.json");
    expect(() => canonicalDiaryKey(diaryVaultKey(), OTHER_ID, "read", USER_ID)).toThrow(
      /Invalid object key/
    );
    expect(() =>
      canonicalDiaryKey(`users/${USER_ID}/diaries/vault.json`, OTHER_ID, "read", USER_ID)
    ).toThrow(/Invalid object key/);
  });
});

describe("diary key validation", () => {
  it("lets presign target meta.json and vault.json", () => {
    expect(
      diaryPresignSchema.parse({ key: diaryMetaKey(DIARY_ID), purpose: "put" }).key
    ).toBe(diaryMetaKey(DIARY_ID));
    expect(diaryPresignSchema.parse({ key: diaryVaultKey(), purpose: "put" }).key).toBe(
      diaryVaultKey()
    );
    expect(
      diaryPresignSchema.safeParse({ key: `diaries/${DIARY_ID}/secret.json`, purpose: "put" })
        .success
    ).toBe(false);
  });

  it("does not let a diary row point at a manifest key", () => {
    const parsed = createDiarySchema.safeParse({
      id: DIARY_ID,
      title: "Nope",
      recordedAt: "2026-03-15",
      r2ObjectKey: diaryMetaKey(DIARY_ID),
      wrappedFileKey: "d3JhcHBlZA==",
      wrapIv: "aXZpdml2aXZpdg==",
      chunkSize: 1024 * 1024,
      ciphertextBytes: 4096,
      mimeType: "video/mp4",
    });
    expect(parsed.success).toBe(false);
  });
});
