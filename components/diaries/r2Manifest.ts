import {
  buildDiaryMetaManifest,
  buildVaultManifest,
  serializeDiaryMetaManifest,
  serializeVaultManifest,
  type DiaryMetaSource,
  type DiaryVaultSource,
} from "@/lib/diaries/manifest"
import { diaryMetaKey, diaryVaultKey } from "@/lib/r2-keys"
import { uploadEncryptedObject } from "./r2Upload"

function jsonBlob(body: string): Blob {
  return new Blob([body], { type: "application/octet-stream" })
}

export async function uploadDiaryMetaManifest(diary: DiaryMetaSource): Promise<string> {
  const manifest = buildDiaryMetaManifest(diary)
  return uploadEncryptedObject(diaryMetaKey(diary.id), jsonBlob(serializeDiaryMetaManifest(manifest)))
}

export async function uploadVaultManifest(config: DiaryVaultSource): Promise<string> {
  const manifest = buildVaultManifest(config)
  return uploadEncryptedObject(diaryVaultKey(), jsonBlob(serializeVaultManifest(manifest)))
}

export async function syncDiaryMetaBestEffort(diary: DiaryMetaSource): Promise<void> {
  try {
    await uploadDiaryMetaManifest(diary)
  } catch (err) {
    console.warn("[diaries] meta.json backup failed", err)
  }
}

export async function syncVaultBestEffort(config: DiaryVaultSource): Promise<void> {
  try {
    await uploadVaultManifest(config)
  } catch (err) {
    console.warn("[diaries] vault.json backup failed", err)
  }
}

/** Write vault.json and every diary meta.json once after unlock. */
export async function backfillDiaryKeyBackup(
  diaries: DiaryMetaSource[],
  config: DiaryVaultSource
): Promise<void> {
  await syncVaultBestEffort(config)
  for (const diary of diaries) {
    if (!diary.r2ObjectKey || !diary.wrappedFileKey || !diary.wrapIv) continue
    await syncDiaryMetaBestEffort(diary)
  }
}
