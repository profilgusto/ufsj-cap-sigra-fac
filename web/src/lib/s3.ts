import { S3Client } from "@aws-sdk/client-s3";

/** Cliente S3 apontando para o Garage da rede interna do compose. */
export const s3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT ?? "http://localhost:3900",
  region: process.env.S3_REGION ?? "garage", // = s3_region em garage/garage.toml
  forcePathStyle: true, // o Garage atende por path-style
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY ?? "GK000000000000000000000001",
    secretAccessKey:
      process.env.S3_SECRET_KEY ??
      "0000000000000000000000000000000000000000000000000000000000000002",
  },
});

export const S3_BUCKET = process.env.S3_BUCKET ?? "planos";
