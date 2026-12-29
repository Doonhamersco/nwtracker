import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createR2S3Client,
  getR2Config,
  presignGetUrl,
  presignPutUrl,
} from "@/lib/r2";

const ENV_KEYS = [
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET",
] as const;

const ORIGINAL_ENV = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

const DIARY_KEY = "diaries/11111111-1111-4111-8111-111111111111/video.enc";
const META_KEY = "diaries/11111111-1111-4111-8111-111111111111/meta.json";
const VAULT_KEY = "diaries/vault.json";

async function resolvedConfigValue<T>(value: T | (() => T | Promise<T>)): Promise<T> {
  return typeof value === "function" ? await (value as () => T | Promise<T>)() : value;
}

function setR2Env(overrides: Partial<Record<(typeof ENV_KEYS)[number], string>> = {}) {
  process.env.R2_ACCOUNT_ID = overrides.R2_ACCOUNT_ID ?? "abc123account";
  process.env.R2_ACCESS_KEY_ID = overrides.R2_ACCESS_KEY_ID ?? "AKIAEXAMPLEKEYID";
  process.env.R2_SECRET_ACCESS_KEY =
    overrides.R2_SECRET_ACCESS_KEY ?? "secretsecretsecretsecretsecret12";
  process.env.R2_BUCKET = overrides.R2_BUCKET ?? "nwtracker-media";
}

beforeEach(() => {
  setR2Env();
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    const original = ORIGINAL_ENV[key];
    if (original === undefined) delete process.env[key];
    else process.env[key] = original;
  }
});

describe("getR2Config", () => {
  it("trims whitespace and newlines from Fly secrets", () => {
    setR2Env({
      R2_ACCOUNT_ID: "  abc123account\n",
      R2_ACCESS_KEY_ID: "\tAKIAEXAMPLEKEYID ",
      R2_SECRET_ACCESS_KEY: " secretsecretsecretsecretsecret12\r\n",
      R2_BUCKET: " nwtracker-media ",
    });

    expect(getR2Config()).toEqual({
      accountId: "abc123account",
      accessKeyId: "AKIAEXAMPLEKEYID",
      secretAccessKey: "secretsecretsecretsecretsecret12",
      bucket: "nwtracker-media",
    });
  });

  it("rejects missing or blank secrets", () => {
    process.env.R2_SECRET_ACCESS_KEY = "   ";
    expect(() => getR2Config()).toThrow(/R2 is not configured/);
  });
});

describe("R2 S3 client", () => {
  it("requires checksums only when the API asks for them", async () => {
    const client = createR2S3Client(getR2Config());
    expect(await resolvedConfigValue(client.config.requestChecksumCalculation)).toBe(
      "WHEN_REQUIRED"
    );
    expect(await resolvedConfigValue(client.config.responseChecksumValidation)).toBe(
      "WHEN_REQUIRED"
    );
  });
});

describe("presigned diary URLs", () => {
  it("signs PUT URLs without flexible checksum query params", async () => {
    const url = await presignPutUrl(DIARY_KEY);
    const parsed = new URL(url);
    const keys = [...parsed.searchParams.keys()].map((key) => key.toLowerCase());

    expect(keys.some((key) => key.includes("checksum"))).toBe(false);
    expect(parsed.searchParams.has("x-amz-checksum-crc32")).toBe(false);
    expect(parsed.searchParams.has("x-amz-sdk-checksum-algorithm")).toBe(false);
    expect(parsed.searchParams.get("X-Amz-SignedHeaders")?.toLowerCase()).not.toMatch(
      /checksum/
    );
    expect(parsed.hostname).toBe("nwtracker-media.abc123account.r2.cloudflarestorage.com");
  });

  it("signs GET URLs without flexible checksum query params", async () => {
    const url = await presignGetUrl(DIARY_KEY);
    const parsed = new URL(url);
    expect(parsed.searchParams.has("x-amz-checksum-crc32")).toBe(false);
    expect(parsed.searchParams.has("x-amz-sdk-checksum-algorithm")).toBe(false);
  });

  it("signs PUT URLs for recovery manifests", async () => {
    const metaUrl = await presignPutUrl(META_KEY);
    const vaultUrl = await presignPutUrl(VAULT_KEY);
    expect(new URL(metaUrl).pathname).toContain("/meta.json");
    expect(new URL(vaultUrl).pathname).toContain("/vault.json");
  });
});
