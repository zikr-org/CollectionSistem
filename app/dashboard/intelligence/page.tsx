"use client";

import { FormEvent, useState } from "react";

type SearchClient = {
  id: string;
  customerId?: string | null;
  name: string;
  phone?: string | null;
  email?: string | null;
};

type FraudResult = {
  score: number;
  level: string;
  signals: string[];
  summary?: string;
};

type AIResult = {
  behaviorPrediction: string;
  paymentProbability: number;
  strategy: string;
  tone: string;
  nextAction: string;
  summary: string;
  confidence: number;
  redFlags: string[];
  strengths: string[];
  urgency: number;
  riskBoost: number;
};

type RecommendationResult = {
  action: string;
  reason: string;
  priority: string;
  fraud: FraudResult;
  ai: AIResult;
};

export default function IntelligencePage() {
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchClient[]>([]);
  const [selectedClient, setSelectedClient] = useState<SearchClient | null>(null);
  const [searching, setSearching] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fraud, setFraud] = useState<FraudResult | null>(null);
  const [recommendation, setRecommendation] = useState<RecommendationResult | null>(null);
  const [aiMode, setAiMode] = useState<"openai" | "rule-based" | null>(null);
  const [error, setError] = useState("");

  async function handleSearch(event: FormEvent) {
    event.preventDefault();
    if (query.trim().length < 2) {
      setError("Enter at least 2 characters to search.");
      return;
    }

    setSearching(true);
    setError("");
    setSelectedClient(null);
    setSearchResults([]);
    setRecommendation(null);
    setFraud(null);

    try {
      const response = await fetch(
        "/api/search-clients?q=" + encodeURIComponent(query.trim()) + "&limit=10",
        { cache: "no-store" }
      );
      const payload = await response.json();
      if (!response.ok || !payload?.success) {
        throw new Error(payload?.error || "Client search failed");
      }
      setSearchResults(Array.isArray(payload.data) ? payload.data : []);
    } catch (searchError: any) {
      setError(searchError?.message || "Client search failed");
    } finally {
      setSearching(false);
    }
  }

  async function handleRun(event: FormEvent) {
    event.preventDefault();
    if (!selectedClient) {
      setError("Search for and select a client first.");
      return;
    }

    setLoading(true);
    setError("");
    setFraud(null);
    setRecommendation(null);

    try {
      const response = await fetch("/api/recommendation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId: selectedClient.id }),
      });
      const payload = await response.json();
      if (!response.ok || !payload?.success) {
        throw new Error(payload?.error || "AI analysis failed");
      }

      setRecommendation(payload.data || null);
      setFraud(payload.data?.fraud || null);
      setAiMode(payload.meta?.aiMode === "openai" ? "openai" : "rule-based");
    } catch (analysisError: any) {
      setError(analysisError?.message || "Failed to run intelligence");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">AI Intelligence</h1>
        <p className="mt-1 text-sm text-gray-600">Search for a customer, then run fraud scoring, payment-probability estimation, and collection strategy analysis.</p>
      </div>

      <form onSubmit={handleSearch} className="space-y-3 rounded-xl border bg-white p-4">
        <label htmlFor="ai-client-search" className="block text-sm font-semibold">Find a client</label>
        <div className="flex gap-2">
          <input
            id="ai-client-search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Client name, customer ID, or phone"
            className="min-w-0 flex-1 rounded-lg border px-3 py-2"
          />
          <button type="submit" disabled={searching || query.trim().length < 2} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {searching ? "Searching..." : "Search"}
          </button>
        </div>

        {searchResults.length > 0 ? (
          <div className="space-y-2">
            {searchResults.map((client) => (
              <button
                key={client.id}
                type="button"
                onClick={() => {
                  setSelectedClient(client);
                  setSearchResults([]);
                  setRecommendation(null);
                  setFraud(null);
                  setError("");
                }}
                className="block w-full rounded-lg border p-3 text-left text-sm hover:border-blue-400 hover:bg-blue-50"
              >
                <span className="block font-semibold">{client.name}</span>
                <span className="text-xs text-gray-500">{client.customerId || ""}{client.phone ? " · " + client.phone : ""}{client.email ? " · " + client.email : ""}</span>
              </button>
            ))}
          </div>
        ) : null}

        {!searching && query.trim().length >= 2 && searchResults.length === 0 && !selectedClient && !error ? (
          <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">No matching clients were found in the records available to your account.</p>
        ) : null}

        {selectedClient ? (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50 p-3">
            <div>
              <p className="text-xs text-blue-700">Selected client</p>
              <p className="font-semibold text-blue-950">{selectedClient.name}</p>
              <p className="text-xs text-blue-800">{selectedClient.customerId || selectedClient.phone || selectedClient.id}</p>
            </div>
            <button type="button" onClick={() => {
              setSelectedClient(null);
              setRecommendation(null);
              setFraud(null);
            }} className="text-xs font-semibold text-blue-700 underline">Change</button>
          </div>
        ) : null}
      </form>

      <form onSubmit={handleRun}>
        <button
          disabled={loading || !selectedClient}
          className="rounded-lg bg-black px-5 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          type="submit"
        >
          {loading ? "Analyzing..." : "Run intelligence analysis"}
        </button>
      </form>

      {aiMode ? (
        <p className="text-xs text-gray-500">
          Engine mode: {aiMode === "openai" ? "OpenAI model + local risk checks" : "Local decision engine (OpenAI API key not configured)"}.
          Results are decision support and require human review.
        </p>
      ) : null}

      {error ? <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}

      {fraud ? (
        <div className="rounded-xl border bg-white p-4">
          <h2 className="font-semibold">Fraud and Risk Signals</h2>
          <p className="mt-2">Score: <strong>{fraud.score}/100</strong></p>
          <p>Level: <strong>{fraud.level}</strong></p>
          <p className="text-sm text-gray-600">{fraud.summary || "Rule-based fraud analysis"}</p>
          <p className="mt-2 text-sm">Signals: {fraud.signals?.join(", ") || "None"}</p>
        </div>
      ) : null}

      {recommendation?.ai ? (
        <div className="space-y-4 rounded-xl border bg-white p-4">
          <div>
            <h2 className="font-semibold">AI Collection Analysis</h2>
            <p className="mt-1 text-sm text-gray-600">{recommendation.ai.summary}</p>
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="rounded-lg bg-gray-50 p-3">
              <p className="text-xs text-gray-500">Payment probability</p>
              <p className="text-xl font-bold">{recommendation.ai.paymentProbability}%</p>
            </div>
            <div className="rounded-lg bg-gray-50 p-3">
              <p className="text-xs text-gray-500">Confidence</p>
              <p className="text-xl font-bold">{recommendation.ai.confidence}%</p>
            </div>
            <div className="rounded-lg bg-gray-50 p-3">
              <p className="text-xs text-gray-500">Urgency</p>
              <p className="text-xl font-bold">{recommendation.ai.urgency}/100</p>
            </div>
            <div className="rounded-lg bg-gray-50 p-3">
              <p className="text-xs text-gray-500">Tone</p>
              <p className="text-xl font-bold capitalize">{recommendation.ai.tone}</p>
            </div>
          </div>
          <div className="space-y-1 text-sm">
            <p><strong>Behavior:</strong> {recommendation.ai.behaviorPrediction}</p>
            <p><strong>Strategy:</strong> {recommendation.ai.strategy}</p>
            <p><strong>Next action:</strong> {recommendation.ai.nextAction}</p>
          </div>
          <div className="rounded-lg border p-3 text-sm">
            <h3 className="font-semibold">Recommended action</h3>
            <p className="mt-1">{recommendation.action} · {recommendation.priority}</p>
            <p className="text-gray-600">{recommendation.reason}</p>
          </div>
          <div className="grid gap-3 md:grid-cols-2 text-sm">
            <div>
              <h3 className="font-semibold">Risk flags</h3>
              <p className="mt-1 text-gray-600">{recommendation.ai.redFlags?.join(", ") || "None"}</p>
            </div>
            <div>
              <h3 className="font-semibold">Positive signals</h3>
              <p className="mt-1 text-gray-600">{recommendation.ai.strengths?.join(", ") || "None"}</p>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
