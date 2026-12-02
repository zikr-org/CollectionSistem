"use client";

import { useEffect, useState } from "react";
import MapView from "@/components/MapView";

type MapClient = {
  id: string;
  name: string;
  lat: number | null;
  lng: number | null;
  risk: "LOW" | "MEDIUM" | "HIGH";
  priority: number;
  totalDue: number;
  bucket: number;
  phone?: string;
  address?: string;
};

export default function MapDashboardPage() {
  const [clients, setClients] = useState<MapClient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/map", { cache: "no-store" })
      .then(async (res) => {
        const payload = await res.json();
        if (!res.ok || !payload?.success) {
          throw new Error(payload?.error || "Failed to load map clients");
        }
        setClients(Array.isArray(payload.data) ? payload.data : []);
      })
      .catch((e) => setError(e?.message || "Failed to load map clients"))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p className="p-4 text-sm text-gray-500">Loading map data...</p>;
  if (error) return <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>;

  const mappedCount = clients.filter((client) =>
    typeof client.lat === "number" && typeof client.lng === "number" &&
    Number.isFinite(client.lat) && Number.isFinite(client.lng) &&
    !(client.lat === 0 && client.lng === 0)
  ).length;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Field Map</h1>
        <p className="text-sm text-gray-600">Customer locations visible to your account, displayed on OpenStreetMap.</p>
      </div>

      <MapView clients={clients} />

      {clients.length === 0 ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          No customer location records are available yet. Add or import customers with a primary address to start plotting collection locations.
        </div>
      ) : (
        <div className="rounded-xl border bg-white">
          <div className="border-b p-3 text-xs font-semibold text-gray-500">
            {clients.length} address record(s) · {mappedCount} with coordinates
          </div>
          {clients.map((client) => (
            <div key={client.id} className="border-b last:border-b-0 p-3 text-sm">
              <a href={"/dashboard/clients/" + client.id} className="font-semibold text-blue-700 underline">{client.name}</a>
              <div className="text-gray-600">Risk: {client.risk} | Priority: {client.priority} | Bucket: {client.bucket}</div>
              <div className="text-gray-500">{client.address || "No address"}</div>
              {client.lat === null || client.lng === null ? <div className="mt-1 text-xs text-amber-700">Coordinates not saved</div> : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
