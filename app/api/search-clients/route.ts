export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/server/lib/auth";
import { getRequestIp } from "@/server/lib/request";
import { enforceRateLimit, cacheGet, cacheSet } from "@/server/core/distributed-cache";
import { db } from "@/server/db";
import { clientPhones, clients } from "@/server/db/schema";
import { and, eq, ilike, inArray, or, sql, desc } from "drizzle-orm";
import { normalizePhone } from "@/lib/utils";
import { handleApiError, ValidationError } from "@/server/core/error.handler";
import { SearchClientsQuerySchema } from "@/lib/validators/api";
import { getClientsForUser } from "@/server/services/client.service";

export async function GET(req: NextRequest) {
  return withAuth(async (user) => {
    try {
      const ip = getRequestIp(req);
      await enforceRateLimit("search-clients:" + user.id + ":" + ip, 40, 60);

      const parsedQuery = SearchClientsQuerySchema.safeParse({
        q: req.nextUrl.searchParams.get("q") || "",
        limit: req.nextUrl.searchParams.get("limit") || 20,
      });

      if (!parsedQuery.success) {
        throw new ValidationError("Invalid search query", {
          issues: parsedQuery.error.issues.map((issue) => issue.message),
        });
      }

      const q = parsedQuery.data.q.trim();
      const limit = Math.min(Math.max(Number(parsedQuery.data.limit || 20), 1), 50);

      if (q.length < 2) {
        return NextResponse.json({ success: true, count: 0, data: [] });
      }

      const accessibleClients = await getClientsForUser(user.id, user.role);
      const accessibleIds = accessibleClients.map((client) => client.id);
      if (accessibleIds.length === 0) {
        return NextResponse.json({ success: true, count: 0, data: [] });
      }

      const normalized = normalizePhone(q);
      const phoneQuery = normalized || q;
      const cacheKey = "search-clients:" + user.id + ":" + q + ":" + limit;
      const cached = await cacheGet<Array<Record<string, unknown>>>(cacheKey);
      if (cached) {
        return NextResponse.json({
          success: true,
          cached: true,
          count: cached.length,
          data: cached,
        });
      }

      const matchCondition = or(
        ilike(clients.name, "%" + q + "%"),
        ilike(clients.customerId, "%" + q + "%"),
        ilike(clients.email, "%" + q + "%"),
        ilike(clients.company, "%" + q + "%"),
        ilike(clientPhones.phone, "%" + phoneQuery + "%")
      );

      const rows = await db
        .select({
          id: clients.id,
          customerId: clients.customerId,
          name: clients.name,
          email: clients.email,
          company: clients.company,
          phone: clientPhones.phone,
          rank: sql<number>`case
            when lower(coalesce(${clients.name}, '')) = lower(${q}) then 1.0
            when lower(coalesce(${clients.customerId}, '')) = lower(${q}) then 0.98
            when coalesce(${clientPhones.phone}, '') like '%' || ${phoneQuery} || '%' then 0.9
            when lower(coalesce(${clients.name}, '')) like lower('%' || ${q} || '%') then 0.8
            else 0.5
          end`,
        })
        .from(clients)
        .leftJoin(clientPhones, eq(clients.id, clientPhones.clientId))
        .where(and(inArray(clients.id, accessibleIds), matchCondition))
        .orderBy(desc(sql<number>`case
          when lower(coalesce(${clients.name}, '')) = lower(${q}) then 1.0
          when lower(coalesce(${clients.customerId}, '')) = lower(${q}) then 0.98
          when coalesce(${clientPhones.phone}, '') like '%' || ${phoneQuery} || '%' then 0.9
          when lower(coalesce(${clients.name}, '')) like lower('%' || ${q} || '%') then 0.8
          else 0.5
        end`))
        .limit(limit);

      const data = rows.map((row) => ({
        ...row,
        rank: Number(row.rank || 0),
      }));

      await cacheSet(cacheKey, data, 120);

      return NextResponse.json({
        success: true,
        count: data.length,
        data,
      });
    } catch (error) {
      return handleApiError(error);
    }
  });
}
