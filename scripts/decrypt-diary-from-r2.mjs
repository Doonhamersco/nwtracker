#!/usr/bin/env node
/**
 * Offline diary recovery. Decrypts a Cloudflare R2 `video.enc` using only the
 * files that live next to it — no Fly.io server and no SQLite database.
 *
 * Download from the bucket:
 *   users/<userId>/diaries/<diaryId>/video.enc
 *   users/<userId>/diaries/<diaryId>/meta.json
 *   users/<userId>/diaries/vault.json          (only needed with --passphrase)
 *
 * Then, from the repo root (needs the hash-wasm package):
 *
 *   node scripts/decrypt-diary-from-r2.mjs \
 *     --video video.enc --meta meta.json \
 *     --recovery-key '<base64 32-byte key>' \
 *     --out diary.mp4
 *
 *   node scripts/decrypt-diary-from-r2.mjs \
 *     --video video.enc --meta meta.json --vault vault.json \
 *     --passphrase 'your vault passphrase' \
 *     --out diary.mp4
 *
 * Never pass a master key, passphrase, or recovery key into R2. This script
 * only reads wrappedFileKey + wrapIv from meta.json and the public KDF salt
 * and verifier from vault.json.
 */

import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { argon2id } from "hash-wasm";

const MAGIC = Uint8Array.of(0x4e, 0x57, 0x31, 0x44); // "NW1D"
const FORMAT_VERSION = 1;
const HEADER_LENGTH = 9;
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const VERIFIER_PLAINTEXT = "nwtracker-diary-v1";

function usage(exitCode = 1) {
  const text = `Usage:
  node scripts/decrypt-diary-from-r2.mjs --video video.enc --meta meta.json --recovery-key <base64> [--out diary.mp4]
  node scripts/decrypt-diary-from-r2.mjs --video video.enc --meta meta.json --vault vault.json --passphrase <passphrase> [--out diary.mp4]
`;
  if (exitCode === 0) console.log(text);
  else console.error(text);
  process.exit(exitCode);
}

export function parseArgs(argv) {
  const out = {
    video: null,
    meta: null,
    vault: null,
    recoveryKey: null,
    passphrase: null,
    out: null,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = () => {
      const value = argv[++i];
      if (value == null) throw new Error(`Missing value for ${arg}`);
      return value;
    };
    if (arg === "--help" || arg === "-h") out.help = true;
    else if (arg === "--video") out.video = next();
    else if (arg === "--meta") out.meta = next();
    else if (arg === "--vault") out.vault = next();
    else if (arg === "--recovery-key") out.recoveryKey = next();
    else if (arg === "--passphrase") out.passphrase = next();
    else if (arg === "--out") out.out = next();
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return out;
}

function base64ToBytes(value) {
  return new Uint8Array(Buffer.from(String(value).trim(), "base64"));
}

function decodeRecoveryKey(value) {
  const bytes = base64ToBytes(String(value).replace(/\s+/g, ""));
  if (bytes.length !== 32) {
    throw new Error("Recovery key must be a 32-byte key");
  }
  return bytes;
}

async function importAesKey(raw) {
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

async function aesDecrypt(keyBytes, iv, ciphertext) {
  const key = await importAesKey(keyBytes);
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext));
}

async function verifyMasterKey(masterKey, iv, ciphertext) {
  try {
    const plain = await aesDecrypt(masterKey, iv, ciphertext);
    return new TextDecoder().decode(plain) === VERIFIER_PLAINTEXT;
  } catch {
    return false;
  }
}

async function deriveMasterKey(passphrase, salt, params) {
  return argon2id({
    password: passphrase,
    salt,
    parallelism: params.parallelism,
    iterations: params.iterations,
    memorySize: params.memorySize,
    hashLength: params.hashLength,
    outputType: "binary",
  });
}

function readHeader(data) {
  if (data.length < HEADER_LENGTH) throw new Error("File is too short");
  for (let i = 0; i < MAGIC.length; i++) {
    if (data[i] !== MAGIC[i]) throw new Error("Not an encrypted diary file");
  }
  if (data[4] !== FORMAT_VERSION) {
    throw new Error(`Unsupported encryption version: ${data[4]}`);
  }
  const chunkSize = new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(5, false);
  if (chunkSize < 1024 || chunkSize > 16 * 1024 * 1024) {
    throw new Error("Invalid chunk size");
  }
  return { chunkSize };
}

export async function decryptBytes(ciphertext, fileKey) {
  const { chunkSize } = readHeader(ciphertext);
  const pieces = [];
  let offset = HEADER_LENGTH;
  while (offset < ciphertext.length) {
    if (offset + IV_LENGTH + TAG_LENGTH > ciphertext.length) {
      throw new Error("Truncated encrypted file");
    }
    const remaining = ciphertext.length - offset - IV_LENGTH - TAG_LENGTH;
    const plainLen = Math.min(chunkSize, remaining);
    const frameLen = IV_LENGTH + plainLen + TAG_LENGTH;
    const iv = ciphertext.subarray(offset, offset + IV_LENGTH);
    const frame = ciphertext.subarray(offset + IV_LENGTH, offset + frameLen);
    pieces.push(await aesDecrypt(fileKey, iv, frame));
    offset += frameLen;
  }
  const total = pieces.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let cursor = 0;
  for (const part of pieces) {
    out.set(part, cursor);
    cursor += part.length;
  }
  return out;
}

export function parseMeta(raw) {
  const data = JSON.parse(raw);
  if (!data || typeof data !== "object") throw new Error("meta.json is not an object");
  if (!data.wrappedFileKey || !data.wrapIv) {
    throw new Error("meta.json is missing wrappedFileKey or wrapIv");
  }
  return data;
}

export function parseVault(raw) {
  const data = JSON.parse(raw);
  if (!data || typeof data !== "object") throw new Error("vault.json is not an object");
  const salt = data.salt ?? data.kdfSalt;
  const verifierIv = data.verifierIv;
  const verifierCiphertext = data.verifierCiphertext ?? data.verifierCt;
  if (!salt || !verifierIv || !verifierCiphertext) {
    throw new Error("vault.json is missing salt or verifier");
  }
  return {
    salt,
    verifierIv,
    verifierCiphertext,
    iterations: data.iterations ?? 3,
    memorySize: data.memorySize ?? 19456,
    parallelism: data.parallelism ?? 1,
    hashLength: data.hashLength ?? 32,
  };
}

export async function masterKeyFromRecovery(recoveryKey, vault) {
  const masterKey = decodeRecoveryKey(recoveryKey);
  if (vault) {
    const ok = await verifyMasterKey(
      masterKey,
      base64ToBytes(vault.verifierIv),
      base64ToBytes(vault.verifierCiphertext)
    );
    if (!ok) throw new Error("Recovery key does not match vault.json");
  }
  return masterKey;
}

export async function masterKeyFromPassphrase(passphrase, vault) {
  const masterKey = await deriveMasterKey(passphrase, base64ToBytes(vault.salt), vault);
  const ok = await verifyMasterKey(
    masterKey,
    base64ToBytes(vault.verifierIv),
    base64ToBytes(vault.verifierCiphertext)
  );
  if (!ok) throw new Error("Wrong passphrase");
  return masterKey;
}

export async function decryptDiary({ videoBytes, meta, masterKey }) {
  const fileKey = await aesDecrypt(
    masterKey,
    base64ToBytes(meta.wrapIv),
    base64ToBytes(meta.wrappedFileKey)
  );
  return decryptBytes(videoBytes, fileKey);
}

function defaultOutName(meta) {
  const mime = typeof meta.mimeType === "string" ? meta.mimeType : "video/mp4";
  const ext = mime.includes("webm") ? "webm" : mime.includes("quicktime") ? "mov" : "mp4";
  const id = typeof meta.id === "string" && meta.id ? meta.id : "diary";
  return `${id}.${ext}`;
}

export async function recoverDiaryFromFiles(options) {
  if (!options.video || !options.meta) {
    throw new Error("Both --video and --meta are required");
  }
  if (!options.recoveryKey && !(options.passphrase && options.vault)) {
    throw new Error("Provide --recovery-key, or --passphrase together with --vault");
  }

  const videoBytes = new Uint8Array(await readFile(options.video));
  const meta = parseMeta(await readFile(options.meta, "utf8"));
  const vault = options.vault ? parseVault(await readFile(options.vault, "utf8")) : null;

  const masterKey = options.recoveryKey
    ? await masterKeyFromRecovery(options.recoveryKey, vault)
    : await masterKeyFromPassphrase(options.passphrase, vault);

  const plain = await decryptDiary({ videoBytes, meta, masterKey });
  const outPath = options.out || defaultOutName(meta);
  await writeFile(outPath, plain);
  return { outPath, bytes: plain.byteLength, mimeType: meta.mimeType ?? "video/mp4" };
}

async function main(argv) {
  let options;
  try {
    options = parseArgs(argv);
  } catch (err) {
    console.error(err instanceof Error ? err.message : err);
    usage(1);
  }
  if (options.help) usage(0);
  try {
    const result = await recoverDiaryFromFiles(options);
    console.log(`Wrote ${result.outPath} (${result.bytes} bytes)`);
  } catch (err) {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  }
}

const invokedDirectly =
  Boolean(process.argv[1]) && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (invokedDirectly) {
  void main(process.argv.slice(2));
}
