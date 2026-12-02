import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/server/lib/auth";
import { getClientById } from "@/server/services/client.service";
import { getRecommendation } from "@/server/services/recommendation.service";
import { analyzeFraud } from "@/server/services/fraud.service";
import { analyzeClient } from "@/server/services/ai.service";
import { ClientIdBodySchema } from "@/lib/validators/api";
import { ForbiddenError, ValidationError, handleApiError } from "@/server/core/error.handler";
import { cacheGet, cacheSet, enforceRateLimit } from "@/server/core/distributed-cache";

const CACHE_TTL_SECONDS = 60 * 5;

function getAiMode() {
  return process.env.OPENAI_API_KEY?.trim() ? "openai" : "rule-based";
}

export async function POST(req: NextRequest) {
  return withAuth(async (user) => {
    try {
      const body = await req.json();
      const parsed = ClientIdBodySchema.safeParse(body);

      if (!parsed.success) {
        throw new ValidationError("clientId required", {
          issues: parsed.error.issues.map((issue) => issue.message),
        });
      }

      const { clientId } = parsed.data;
      await enforceRateLimit("recommendation:" + user.id, 30, 60);
      const client = await getClientById(clientId, user.id, user.role);

      if (!client) {
        throw new ForbiddenError();
      }

      const cacheKey = user.id + ":" + clientId;
      const cached = await cacheGet<unknown>(cacheKey);
      if (cached) {
        return NextResponse.json({
          success: true,
          data: cached,
          meta: { cached: true, aiMode: getAiMode() },
        });
      }

      const [fraud, recommendation] = await Promise.all([
        analyzeFraud({
          clientId,
          phones: client.phones?.map((phone) => phone.phone),
          loans: client.loans,
          osint: client.osint,
        }),
        getRecommendation({
          osint: client.osint,
          loans: client.loans,
        }),
      ]);

      const totalAmountDue = (client.loans || []).reduce(
        (sum, loan) => sum + Number(loan.amountDue ?? loan.overdue ?? 0),
        0
      );
      const totalBalance = (client.loans || []).reduce(
        (sum, loan) => sum + Number(loan.balance ?? 0),
        0
      );
      const lastAction = client.actions?.[0]?.createdAt;
      const lastActionDays = lastAction
        ? Math.max(0, Math.floor((Date.now() - new Date(lastAction).getTime()) / 86400000))
        : undefined;

      const ai = await analyzeClient({
        clientName: client.name || "Unknown client",
        totalAmountDue,
        totalBalance,
        riskScore: fraud.score,
        riskLabel: fraud.level,
        lastActionDays,
        phonesCount: client.phones?.length || 0,
        addressesCount: client.addresses?.length || 0,
        loansCount: client.loans?.length || 0,
        osintConfidence: Number(client.osint?.confidenceScore || 0),
        osintSummary: client.osint?.summary || null,
        loanTypes: Array.from(new Set((client.loans || []).map((loan) => String(loan.loanType || "UNKNOWN")))),
        aiSignalsScore: fraud.score,
      });

      let priority = "low";
      if (fraud.level === "critical") priority = "urgent";
      else if (fraud.level === "high") priority = "high";
      else if (fraud.level === "medium") priority = "medium";

      const response = {
        action: recommendation.action,
        reason: recommendation.reason,
        priority,
        fraud: {
          score: fraud.score,
          level: fraud.level,
          signals: fraud.signals,
          summary: fraud.summary,
        },
        ai,
      };

      await cacheSet(cacheKey, response, CACHE_TTL_SECONDS);

      return NextResponse.json({
        success: true,
        data: response,
        meta: { cached: false, aiMode: getAiMode() },
      });
    } catch (error) {
      return handleApiError(error);
    }
  });
}
