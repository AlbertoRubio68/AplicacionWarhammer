export interface Env {
  DB: D1Database;
  IMAGES: R2Bucket;
  ENVIRONMENT: string;
  ACCESS_ISSUER?: string;
  ACCESS_AUD?: string;
  ACCESS_OWNER?: string;
  ACCESS_JWKS?: string;
  PINTOR_PUBLIC_KEY?: string;
}
