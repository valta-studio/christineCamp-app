import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const credentials = {
  accessKeyId: process.env.S3_ACCESS_KEY!,
  secretAccessKey: process.env.S3_SECRET_KEY!,
};
const region = process.env.S3_REGION ?? 'eu-central';

// Server-side I/O talks to the in-network endpoint; presigned URLs must embed
// the browser-reachable host instead, so a second client signs against it.
const internalClient = new S3Client({
  endpoint: process.env.S3_ENDPOINT,
  region,
  credentials,
  forcePathStyle: true,
});
const publicClient = new S3Client({
  endpoint: process.env.S3_PUBLIC_ENDPOINT ?? process.env.S3_ENDPOINT,
  region,
  credentials,
  forcePathStyle: true,
});

const SIGNATURES_BUCKET = process.env.S3_BUCKET_SIGNATURES ?? 'campreg-signatures';

export function signatureObjectKey(tenantId: string, guestId: string): string {
  return `tenants/${tenantId}/guests/${guestId}/signature.png`;
}

export async function putSignature(key: string, png: Uint8Array): Promise<void> {
  await internalClient.send(
    new PutObjectCommand({
      Bucket: SIGNATURES_BUCKET,
      Key: key,
      Body: png,
      ContentType: 'image/png',
    }),
  );
}

export async function signatureExists(key: string): Promise<boolean> {
  try {
    await internalClient.send(new HeadObjectCommand({ Bucket: SIGNATURES_BUCKET, Key: key }));
    return true;
  } catch {
    return false;
  }
}

/** Browser-reachable presigned GET (5 min) for rendering a signature. */
export async function presignSignatureUrl(key: string): Promise<string> {
  return getSignedUrl(
    publicClient,
    new GetObjectCommand({ Bucket: SIGNATURES_BUCKET, Key: key }),
    { expiresIn: 300 },
  );
}

/** Hard-deletes a signature image (statutory retention cleanup, task 2.7). Idempotent. */
export async function deleteSignature(key: string): Promise<void> {
  await internalClient.send(new DeleteObjectCommand({ Bucket: SIGNATURES_BUCKET, Key: key }));
}

/** Server-side fetch of the PNG bytes (print sheets inline the image). */
export async function getSignatureBytes(key: string): Promise<Uint8Array> {
  const res = await internalClient.send(
    new GetObjectCommand({ Bucket: SIGNATURES_BUCKET, Key: key }),
  );
  if (!res.Body) throw new Error(`signature object ${key} has no body`);
  return res.Body.transformToByteArray();
}
