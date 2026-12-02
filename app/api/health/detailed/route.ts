import { NextResponse } from "next/server";
import { checkDb } from "@/server/db";
import { getEnvHealth } from "@/lib/env";
import { logger } from "@/server/core/logger";

export const runtime = "nodejs";

export async function GET() {
  try {
    const envHealth = getEnvHealth();
    const dbHealthy = await checkDb();

    const status = dbHealthy ? "ok" : "degraded";
    const statusCode = dbHealthy ? 200 : 503;

    logger.info("Health check", {
      status,
      dbHealthy,
      requiredEnvCount: envHealth.required.length,
      checkedEnvCount: envHealth.checked.length,
      missingEnvCount: envHealth.missing.length,
    });

    return NextResponse.json(
      {
        success: true,
        status,
        service: "collectionsistem",
        timestamp: new Date().toISOString(),
        database: {
          healthy: dbHealthy,
          message: dbHealthy ? "Connected" : "Connection failed",
        },
        environment: {
          required: envHealth.required,
          optional: envHealth.optional,
          checked: envHealth.checked,
          missing: envHealth.missing,
          allRequiredPresent: envHealth.allRequiredPresent,
        },
      },
      { status: statusCode }
    );
  } catch (error) {
    logger.error("Health check failed", {
      error: String((error as Error)?.message || error),
    });

    return NextResponse.json(
      {
        success: false,
        status: "error",
        service: "collectionsistem",
        timestamp: new Date().toISOString(),
        message: "Health check failed",
        error: String((error as Error)?.message || "Unknown error"),
      },
      { status: 500 }
    );
  }
}
