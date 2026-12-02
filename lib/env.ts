const REQUIRED_ENV_VARS = [
  "DATABASE_URL",
  "OPENAI_API_KEY",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME",
  "CLOUDINARY_API_KEY",
  "CLOUDINARY_API_SECRET",
] as const;

const OPTIONAL_ENV_VARS = [
  "NEXT_PUBLIC_SUPABASE_AUTH_REDIRECT_URL",
  "NEXT_PUBLIC_APP_URL",
  "GOOGLE_MAPS_API_KEY",
  "NEXT_PUBLIC_GOOGLE_MAPS_API_KEY",
  "SERPAPI_API_KEY",
  "TRUECALLER_API_KEY",
  "TRUECALLER_LOOKUP_URL",
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
  "REDIS_URL",
  "HIDDEN_ADMIN_EMAILS",
] as const;

const ENV_FALLBACKS = {
  DATABASE_URL: [
    "POSTGRES_URL_NON_POOLING",
    "POSTGRES_URL",
    "POSTGRES_PRISMA_URL",
  ],
} as const;

export type RequiredEnvVar = (typeof REQUIRED_ENV_VARS)[number];
export type OptionalEnvVar = (typeof OPTIONAL_ENV_VARS)[number];

const checked = new Set<string>();

function resolveEnv(name: RequiredEnvVar): string | undefined {
  const direct = process.env[name]?.trim();
  if (direct) return process.env[name];

  const fallbacks =
    ENV_FALLBACKS[name as keyof typeof ENV_FALLBACKS] ?? [];

  for (const fallbackName of fallbacks) {
    const value = process.env[fallbackName]?.trim();
    if (value) return process.env[fallbackName];
  }

  return undefined;
}

export function getRequiredEnv(name: RequiredEnvVar): string {
  const value = resolveEnv(name);
  if (!value) {
    const fallbacks =
      ENV_FALLBACKS[name as keyof typeof ENV_FALLBACKS] ?? [];
    const suffix = fallbacks.length
      ? ` (also accepts: ${fallbacks.join(", ")})`
      : "";
    throw new Error(`Missing required environment variable: ${name}${suffix}`);
  }

  checked.add(name);
  return value;
}

export function assertAllRequiredEnv(): void {
  const missing = REQUIRED_ENV_VARS.filter((name) => !resolveEnv(name));

  if (missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }

  for (const name of REQUIRED_ENV_VARS) {
    checked.add(name);
  }
}

export function getEnvHealth() {
  const missing = REQUIRED_ENV_VARS.filter((name) => !resolveEnv(name));

  return {
    required: [...REQUIRED_ENV_VARS],
    optional: [...OPTIONAL_ENV_VARS],
    checked: [...checked],
    missing,
    allRequiredPresent: missing.length === 0,
  };
}
