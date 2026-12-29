import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectsCommand,
  PutBucketCorsCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { Upload } from "@aws-sdk/lib-storage";
import { Readable } from "stream";
import { scopedDiaryObjectKey } from "@/lib/users/diary-access";

export {
  isDiaryObjectKey,
  isDiaryMediaKey,
  diaryVideoKey,
  diaryThumbKey,
  diaryMetaKey,
  diaryVaultKey,
} from "@/lib/r2-keys";

interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error("R2 is not configured");
  }
  return value;
}

export function getR2Config(): R2Config {
  return {
    accountId: requiredEnv("R2_ACCOUNT_ID"),
    accessKeyId: requiredEnv("R2_ACCESS_KEY_ID"),
    secretAccessKey: requiredEnv("R2_SECRET_ACCESS_KEY"),
    bucket: requiredEnv("R2_BUCKET"),
  };
}

export function createR2S3Client(cfg: R2Config = getR2Config()): S3Client {
  return new S3Client({
    region: "auto",
    endpoint: `https://${cfg.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
    // AWS SDK v3.729+ defaults to WHEN_SUPPORTED, which injects CRC32 checksum
    // headers/query params that Cloudflare R2 rejects with SignatureDoesNotMatch.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
}

function getClient(): { client: S3Client; bucket: string } {
  const cfg = getR2Config();
  return { client: createR2S3Client(cfg), bucket: cfg.bucket };
}

function corsOrigins(): string[] {
  const origins = new Set([
    "http://localhost:3000",
    "https://localhost:3000",
    "https://nwtracker.fly.dev",
  ]);
  const authUrl = process.env.AUTH_URL;
  if (authUrl) {
    try {
      origins.add(new URL(authUrl).origin);
    } catch {
      // ignore invalid AUTH_URL
    }
  }
  return [...origins];
}

let corsEnsured = false;

export function resetR2CorsStateForTests(): void {
  corsEnsured = false;
}

export async function ensureR2Cors(): Promise<void> {
  if (corsEnsured) return;
  if (process.env.VITEST) {
    corsEnsured = true;
    return;
  }
  const { client, bucket } = getClient();
  try {
    await client.send(
      new PutBucketCorsCommand({
        Bucket: bucket,
        CORSConfiguration: {
          CORSRules: [
            {
              AllowedOrigins: corsOrigins(),
              AllowedMethods: ["GET", "PUT", "HEAD"],
              AllowedHeaders: ["content-type", "content-length"],
              ExposeHeaders: ["ETag", "Content-Length"],
              MaxAgeSeconds: 3600,
            },
          ],
        },
      })
    );
    corsEnsured = true;
  } catch (err) {
    console.warn("[r2] Could not set bucket CORS (object tokens often cannot). Uploads will fall back to the app proxy.", err);
    corsEnsured = true;
  }
}

export function ownedDiaryKey(key: string, purpose: "read" | "write"): string {
  return scopedDiaryObjectKey(key, purpose);
}

export async function presignPutUrl(key: string, expiresIn = 900): Promise<string> {
  const owned = scopedDiaryObjectKey(key, "write");
  await ensureR2Cors();
  const { client, bucket } = getClient();
  return getSignedUrl(
    client,
    new PutObjectCommand({
      Bucket: bucket,
      Key: owned,
      ContentType: "application/octet-stream",
    }),
    { expiresIn }
  );
}

export async function presignGetUrl(key: string, expiresIn = 900): Promise<string> {
  const owned = scopedDiaryObjectKey(key, "read");
  await ensureR2Cors();
  const { client, bucket } = getClient();
  return getSignedUrl(
    client,
    new GetObjectCommand({ Bucket: bucket, Key: owned }),
    { expiresIn }
  );
}

export async function deleteDiaryObjects(keys: string[]): Promise<void> {
  const valid = new Set<string>();
  for (const key of keys) {
    // Read keeps a legacy unprefixed object; write is the current users/<id>/ path.
    // Missing keys are ignored by S3/R2 DeleteObjects.
    for (const purpose of ["read", "write"] as const) {
      try {
        valid.add(scopedDiaryObjectKey(key, purpose));
      } catch {
        // Key is outside the signed-in user, or not valid for this purpose.
      }
    }
  }
  if (valid.size === 0) return;
  const { client, bucket } = getClient();
  await client.send(
    new DeleteObjectsCommand({
      Bucket: bucket,
      Delete: { Objects: [...valid].map((Key) => ({ Key })) },
    })
  );
}

export async function uploadObjectStream(
  key: string,
  body: ReadableStream<Uint8Array>
): Promise<void> {
  const owned = scopedDiaryObjectKey(key, "write");
  const { client, bucket } = getClient();
  const nodeStream = Readable.fromWeb(body as Parameters<typeof Readable.fromWeb>[0]);
  // The shared client uses WHEN_REQUIRED checksums, so Upload does not add CRC32
  // trailing checksums that R2 rejects on multipart and single-part puts.
  const upload = new Upload({
    client,
    params: {
      Bucket: bucket,
      Key: owned,
      Body: nodeStream,
      ContentType: "application/octet-stream",
    },
    queueSize: 1,
    partSize: 8 * 1024 * 1024,
    leavePartsOnError: false,
  });
  await upload.done();
}

export async function getObjectBytes(key: string): Promise<Uint8Array> {
  const owned = scopedDiaryObjectKey(key, "read");
  const { client, bucket } = getClient();
  const obj = await client.send(new GetObjectCommand({ Bucket: bucket, Key: owned }));
  if (!obj.Body) throw new Error("Empty object");
  return new Uint8Array(await obj.Body.transformToByteArray());
}
