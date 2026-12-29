import { ARGON2ID_PARAMS } from "@/lib/crypto/diary";

export const DIARY_META_VERSION = 1;
export const DIARY_VAULT_VERSION = 1;

export type DiaryMetaManifest = {
  version: number;
  id: string;
  title: string;
  recordedAt: string;
  notes: string | null;
  r2ObjectKey: string;
  thumbObjectKey: string | null;
  wrappedFileKey: string;
  wrapIv: string;
  chunkSize: number;
  ciphertextBytes: number;
  mimeType: string;
  updatedAt: string;
};

export type DiaryVaultManifest = {
  version: number;
  salt: string;
  verifierIv: string;
  verifierCiphertext: string;
  kdf: "argon2id";
  iterations: number;
  memorySize: number;
  parallelism: number;
  hashLength: number;
  updatedAt: string;
};

export type DiaryMetaSource = {
  id: string;
  title: string;
  recordedAt: string;
  notes: string | null;
  r2ObjectKey: string | null;
  thumbObjectKey: string | null;
  wrappedFileKey: string | null;
  wrapIv: string | null;
  chunkSize: number | null;
  ciphertextBytes: number | null;
  mimeType: string | null;
};

export type DiaryVaultSource = {
  kdfSalt?: string;
  verifierIv?: string;
  verifierCt?: string;
};

function requireString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`Invalid manifest field: ${field}`);
  }
  return value;
}

function optionalString(value: unknown, field: string): string | null {
  if (value == null) return null;
  if (typeof value !== "string") throw new Error(`Invalid manifest field: ${field}`);
  return value;
}

function requireNumber(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`Invalid manifest field: ${field}`);
  }
  return value;
}

export function buildDiaryMetaManifest(
  diary: DiaryMetaSource,
  updatedAt = new Date().toISOString()
): DiaryMetaManifest {
  if (
    !diary.r2ObjectKey ||
    !diary.wrappedFileKey ||
    !diary.wrapIv ||
    diary.chunkSize == null ||
    diary.ciphertextBytes == null ||
    !diary.mimeType
  ) {
    throw new Error("Diary is missing encrypted media fields");
  }
  return {
    version: DIARY_META_VERSION,
    id: diary.id,
    title: diary.title,
    recordedAt: diary.recordedAt,
    notes: diary.notes,
    r2ObjectKey: diary.r2ObjectKey,
    thumbObjectKey: diary.thumbObjectKey,
    wrappedFileKey: diary.wrappedFileKey,
    wrapIv: diary.wrapIv,
    chunkSize: diary.chunkSize,
    ciphertextBytes: diary.ciphertextBytes,
    mimeType: diary.mimeType,
    updatedAt,
  };
}

export function buildVaultManifest(
  config: DiaryVaultSource,
  updatedAt = new Date().toISOString()
): DiaryVaultManifest {
  if (!config.kdfSalt || !config.verifierIv || !config.verifierCt) {
    throw new Error("Vault is missing KDF salt or verifier");
  }
  return {
    version: DIARY_VAULT_VERSION,
    salt: config.kdfSalt,
    verifierIv: config.verifierIv,
    verifierCiphertext: config.verifierCt,
    kdf: "argon2id",
    iterations: ARGON2ID_PARAMS.iterations,
    memorySize: ARGON2ID_PARAMS.memorySize,
    parallelism: ARGON2ID_PARAMS.parallelism,
    hashLength: ARGON2ID_PARAMS.hashLength,
    updatedAt,
  };
}

export function serializeDiaryMetaManifest(manifest: DiaryMetaManifest): string {
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

export function serializeVaultManifest(manifest: DiaryVaultManifest): string {
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

export function parseDiaryMetaManifest(raw: string): DiaryMetaManifest {
  const data = JSON.parse(raw) as Record<string, unknown>;
  const version = requireNumber(data.version, "version");
  if (version !== DIARY_META_VERSION) {
    throw new Error(`Unsupported diary manifest version: ${version}`);
  }
  return {
    version,
    id: requireString(data.id, "id"),
    title: requireString(data.title, "title"),
    recordedAt: requireString(data.recordedAt, "recordedAt"),
    notes: optionalString(data.notes, "notes"),
    r2ObjectKey: requireString(data.r2ObjectKey, "r2ObjectKey"),
    thumbObjectKey: optionalString(data.thumbObjectKey, "thumbObjectKey"),
    wrappedFileKey: requireString(data.wrappedFileKey, "wrappedFileKey"),
    wrapIv: requireString(data.wrapIv, "wrapIv"),
    chunkSize: requireNumber(data.chunkSize, "chunkSize"),
    ciphertextBytes: requireNumber(data.ciphertextBytes, "ciphertextBytes"),
    mimeType: requireString(data.mimeType, "mimeType"),
    updatedAt: requireString(data.updatedAt, "updatedAt"),
  };
}

export function parseVaultManifest(raw: string): DiaryVaultManifest {
  const data = JSON.parse(raw) as Record<string, unknown>;
  const version = requireNumber(data.version, "version");
  if (version !== DIARY_VAULT_VERSION) {
    throw new Error(`Unsupported vault manifest version: ${version}`);
  }
  const kdf = requireString(data.kdf, "kdf");
  if (kdf !== "argon2id") throw new Error(`Unsupported vault KDF: ${kdf}`);
  return {
    version,
    salt: requireString(data.salt, "salt"),
    verifierIv: requireString(data.verifierIv, "verifierIv"),
    verifierCiphertext: requireString(
      data.verifierCiphertext ?? data.verifierCt,
      "verifierCiphertext"
    ),
    kdf: "argon2id",
    iterations: requireNumber(data.iterations, "iterations"),
    memorySize: requireNumber(data.memorySize, "memorySize"),
    parallelism: requireNumber(data.parallelism, "parallelism"),
    hashLength: requireNumber(data.hashLength, "hashLength"),
    updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : "",
  };
}
