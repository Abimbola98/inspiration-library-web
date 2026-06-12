import { S3Client } from '@aws-sdk/client-s3';

/**
 * R2 client for server-side API routes only.
 * Requires env vars without the NEXT_PUBLIC_ prefix so they never
 * reach the browser.
 */

const REQUIRED_ENV_VARS = [
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET_NAME',
  'R2_PUBLIC_URL',
] as const;

export function getMissingR2Config(): string[] {
  return REQUIRED_ENV_VARS.filter((name) => !process.env[name]);
}

export function getR2Client() {
  return new S3Client({
    region: 'auto',
    endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    },
    // R2 compatibility: stop the SDK from signing checksum params into
    // presigned URLs (https://developers.cloudflare.com/r2/examples/aws/aws-sdk-js-v3/)
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
}
