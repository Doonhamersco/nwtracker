import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  bytesToBase64,
  createVerifier,
  deriveMasterKey,
  encodeRecoveryKey,
  encryptBytes,
  randomBytes,
  wrapFileKey,
} from "@/lib/crypto/diary";
import {
  buildDiaryMetaManifest,
  buildVaultManifest,
  serializeDiaryMetaManifest,
  serializeVaultManifest,
} from "@/lib/diaries/manifest";
import { recoverDiaryFromFiles } from "../scripts/decrypt-diary-from-r2.mjs";

const PASSPHRASE = "correct horse battery staple";

async function writeRecoveryFixture() {
  const dir = await mkdtemp(join(tmpdir(), "diary-recovery-"));
  const salt = randomBytes(16);
  const masterKey = await deriveMasterKey(PASSPHRASE, salt);
  const verifier = await createVerifier(masterKey);
  const fileKey = randomBytes(32);
  const wrapped = await wrapFileKey(fileKey, masterKey);
  const plain = new TextEncoder().encode("offline diary recovery payload");
  const video = await encryptBytes(plain, fileKey);

  const meta = buildDiaryMetaManifest(
    {
      id: "11111111-1111-4111-8111-111111111111",
      title: "Recovery test",
      recordedAt: "2026-12-29",
      notes: null,
      r2ObjectKey: "diaries/11111111-1111-4111-8111-111111111111/video.enc",
      thumbObjectKey: null,
      wrappedFileKey: bytesToBase64(wrapped.wrapped),
      wrapIv: bytesToBase64(wrapped.iv),
      chunkSize: 1024 * 1024,
      ciphertextBytes: video.byteLength,
      mimeType: "video/mp4",
    },
    "2026-12-29T00:00:00.000Z"
  );
  const vault = buildVaultManifest(
    {
      kdfSalt: bytesToBase64(salt),
      verifierIv: bytesToBase64(verifier.iv),
      verifierCt: bytesToBase64(verifier.ciphertext),
    },
    "2026-12-29T00:00:00.000Z"
  );

  const videoPath = join(dir, "video.enc");
  const metaPath = join(dir, "meta.json");
  const vaultPath = join(dir, "vault.json");
  await writeFile(videoPath, video);
  await writeFile(metaPath, serializeDiaryMetaManifest(meta));
  await writeFile(vaultPath, serializeVaultManifest(vault));

  return {
    dir,
    plain,
    videoPath,
    metaPath,
    vaultPath,
    recoveryKey: encodeRecoveryKey(masterKey),
    rawFileKey: bytesToBase64(fileKey),
    rawMaster: bytesToBase64(masterKey),
  };
}

describe("offline diary recovery", { timeout: 20000 }, () => {
  it("decrypts video.enc with meta.json and a recovery key", async () => {
    const fixture = await writeRecoveryFixture();
    const outPath = join(fixture.dir, "from-recovery.mp4");
    const result = await recoverDiaryFromFiles({
      video: fixture.videoPath,
      meta: fixture.metaPath,
      vault: null,
      recoveryKey: fixture.recoveryKey,
      passphrase: null,
      out: outPath,
    });
    expect(result.outPath).toBe(outPath);
    expect(new Uint8Array(await readFile(outPath))).toEqual(fixture.plain);

    const metaRaw = await readFile(fixture.metaPath, "utf8");
    const vaultRaw = await readFile(fixture.vaultPath, "utf8");
    expect(metaRaw).not.toContain(fixture.rawFileKey);
    expect(metaRaw).not.toContain(fixture.rawMaster);
    expect(vaultRaw).not.toContain(fixture.rawMaster);
    expect(vaultRaw).not.toContain(PASSPHRASE);
  });

  it("decrypts video.enc with meta.json, vault.json, and the passphrase", async () => {
    const fixture = await writeRecoveryFixture();
    const outPath = join(fixture.dir, "from-passphrase.mp4");
    await recoverDiaryFromFiles({
      video: fixture.videoPath,
      meta: fixture.metaPath,
      vault: fixture.vaultPath,
      recoveryKey: null,
      passphrase: PASSPHRASE,
      out: outPath,
    });
    expect(new Uint8Array(await readFile(outPath))).toEqual(fixture.plain);
  });

  it("rejects the wrong passphrase", async () => {
    const fixture = await writeRecoveryFixture();
    await expect(
      recoverDiaryFromFiles({
        video: fixture.videoPath,
        meta: fixture.metaPath,
        vault: fixture.vaultPath,
        recoveryKey: null,
        passphrase: "definitely not the passphrase",
        out: join(fixture.dir, "nope.mp4"),
      })
    ).rejects.toThrow(/Wrong passphrase/);
  });
});
