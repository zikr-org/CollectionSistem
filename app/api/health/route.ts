import { NextResponse } from "next/server";
import { logger } from "@/server/core/logger";

export const runtime = "nodejs";

export async function GET() {
  try {
    const requiredEnvs = [
      "NEXT_PUBLIC_SUPABASE_URL",
      "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    ];

    const missingEnvs = requiredEnvs.filter(
      (env) => !process.env[env]?.trim()
    );

    const hasDatabaseConnection = [
      "DATABASE_URL",
      "POSTGRES_URL_NON_POOLING",
      "POSTGRES_URL",
      "POSTGRES_PRISMA_URL",
    ].some((env) => Boolean(process.env[env]?.trim()));

    if (!hasDatabaseConnection) {
      missingEnvs.push(
        "DATABASE_URL or POSTGRES_URL_NON_POOLING/POSTGRES_URL/POSTGRES_PRISMA_URL"
      );
    }

    if (missingEnvs.length > 0) {
      logger.warn("Health check: Missing environment variables", {
        missing: missingEnvs,
      });
      return NextResponse.json(
        {
          success: true,
          status: "degraded",
          service: "collectionsistem",
          timestamp: new Date().toISOString(),
          message: `Missing environment variables: ${missingEnvs.join(", ")}`,
        },
        { status: 200 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        status: "ok",
        service: "collectionsistem",
        timestamp: new Date().toISOString(),
      },
      { status: 200 }
    );
  } catch (error) {
    logger.error("Health check error", {
      error: String((error as Error)?.message || error),
    });
    return NextResponse.json(
      {
        success: false,
        status: "error",
        service: "collectionsistem",
        timestamp: new Date().toISOString(),
        message: "Health check failed",
      },
      { status: 500 }
    );
  }
}
