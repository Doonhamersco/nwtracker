const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const MEDIA_FILE = "(video|thumb)\\.enc";
const META_FILE = "meta\\.json";
const DIARY_FILE = `(?:${MEDIA_FILE}|${META_FILE})`;
const LEGACY_MEDIA_RE = new RegExp(`^diaries/${UUID}/${MEDIA_FILE}$`, "i");
const USER_MEDIA_RE = new RegExp(`^users/([0-9a-f]{64})/diaries/${UUID}/${MEDIA_FILE}$`, "i");
const LEGACY_KEY_RE = new RegExp(`^diaries/${UUID}/${DIARY_FILE}$`, "i");
const USER_KEY_RE = new RegExp(`^users/([0-9a-f]{64})/diaries/${UUID}/${DIARY_FILE}$`, "i");
const LEGACY_VAULT_RE = /^diaries\/vault\.json$/i;
const USER_VAULT_RE = /^users\/([0-9a-f]{64})\/diaries\/vault\.json$/i;

export type DiaryKeyPurpose = "read" | "write";
export type DiaryObjectKind = "video" | "thumb" | "meta" | "vault";

type ParsedDiaryKey = {
  diaryId: string | null;
  kind: DiaryObjectKind;
  userId: string | null;
};

function kindFromFile(file: string): DiaryObjectKind {
  const lower = file.toLowerCase();
  if (lower === "vault.json") return "vault";
  if (lower === "meta.json") return "meta";
  if (lower.startsWith("video")) return "video";
  return "thumb";
}

function fileForKind(kind: DiaryObjectKind): string {
  if (kind === "vault") return "vault.json";
  if (kind === "meta") return "meta.json";
  return `${kind}.enc`;
}

/** Ciphertext objects stored for a diary: video.enc and thumb.enc. */
export function isDiaryMediaKey(key: string): boolean {
  return LEGACY_MEDIA_RE.test(key) || USER_MEDIA_RE.test(key);
}

/**
 * Allowlist for presign, media proxy, and cleanup. Includes ciphertext plus
 * the per-diary meta.json and per-user vault.json recovery manifests.
 */
export function isDiaryObjectKey(key: string): boolean {
  return (
    LEGACY_KEY_RE.test(key) ||
    USER_KEY_RE.test(key) ||
    LEGACY_VAULT_RE.test(key) ||
    USER_VAULT_RE.test(key)
  );
}

export function diaryVideoKey(id: string): string {
  return `diaries/${id}/video.enc`;
}

export function diaryThumbKey(id: string): string {
  return `diaries/${id}/thumb.enc`;
}

export function diaryMetaKey(id: string): string {
  return `diaries/${id}/meta.json`;
}

export function diaryVaultKey(): string {
  return "diaries/vault.json";
}

/** meta.json sitting next to a stored video.enc or thumb.enc key. */
export function diaryMetaKeyFromObjectKey(key: string): string | null {
  const parsed = parseDiaryKey(key);
  if (!parsed?.diaryId) return null;
  if (parsed.userId) {
    return `users/${parsed.userId}/diaries/${parsed.diaryId}/meta.json`;
  }
  return diaryMetaKey(parsed.diaryId);
}

export function parseDiaryKey(key: string): ParsedDiaryKey | null {
  const prefixedVault = USER_VAULT_RE.exec(key);
  if (prefixedVault) {
    return { userId: prefixedVault[1].toLowerCase(), diaryId: null, kind: "vault" };
  }
  if (LEGACY_VAULT_RE.test(key)) {
    return { userId: null, diaryId: null, kind: "vault" };
  }
  const prefixed = USER_KEY_RE.exec(key);
  if (prefixed) {
    const parts = key.split("/");
    return {
      userId: parts[1].toLowerCase(),
      diaryId: parts[3],
      kind: kindFromFile(parts[4]),
    };
  }
  if (!LEGACY_KEY_RE.test(key)) return null;
  const parts = key.split("/");
  return {
    userId: null,
    diaryId: parts[1],
    kind: kindFromFile(parts[2]),
  };
}

function canonicalPath(parsed: ParsedDiaryKey, userId: string): string {
  if (parsed.kind === "vault") {
    return `users/${userId}/diaries/vault.json`;
  }
  return `users/${userId}/diaries/${parsed.diaryId}/${fileForKind(parsed.kind)}`;
}

function legacyPath(parsed: ParsedDiaryKey): string {
  if (parsed.kind === "vault") return "diaries/vault.json";
  return `diaries/${parsed.diaryId}/${fileForKind(parsed.kind)}`;
}

/**
 * New uploads always live under users/<id>/. Legacy unprefixed objects stay
 * readable by the owner only. A key that names another user is rejected.
 */
export function canonicalDiaryKey(
  key: string,
  userId: string,
  purpose: DiaryKeyPurpose,
  ownerUserId: string | null
): string {
  const parsed = parseDiaryKey(key);
  if (!parsed) throw new Error("Invalid object key");
  const current = userId.toLowerCase();
  if (parsed.userId && parsed.userId !== current) throw new Error("Invalid object key");
  if (purpose === "write" || parsed.userId) {
    return canonicalPath(parsed, current);
  }
  if (ownerUserId && ownerUserId === current) {
    return legacyPath(parsed);
  }
  throw new Error("Invalid object key");
}
