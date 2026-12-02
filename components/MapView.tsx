"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

interface ClientLocation {
  id: string;
  name: string;
  lat?: number | null;
  lng?: number | null;
  risk?: "LOW" | "MEDIUM" | "HIGH";
  priority?: number;
  totalDue?: number;
  bucket?: number;
  phone?: string;
  address?: string;
}

interface Props {
  clients?: ClientLocation[];
  address?: string;
}

interface Coordinate {
  lat: number;
  lng: number;
}

interface WorldPoint {
  x: number;
  y: number;
}

const TILE_SIZE = 256;
const DEFAULT_CENTER: Coordinate = { lat: 30.0444, lng: 31.2357 };
const MAX_MERCATOR_LAT = 85.05112878;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function project(point: Coordinate, zoom: number): WorldPoint {
  const worldSize = TILE_SIZE * Math.pow(2, zoom);
  const lat = clamp(point.lat, -MAX_MERCATOR_LAT, MAX_MERCATOR_LAT);
  const sin = Math.sin((lat * Math.PI) / 180);
  return {
    x: ((point.lng + 180) / 360) * worldSize,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * worldSize,
  };
}

function unproject(point: WorldPoint, zoom: number): Coordinate {
  const worldSize = TILE_SIZE * Math.pow(2, zoom);
  const n = Math.PI - (2 * Math.PI * point.y) / worldSize;
  return {
    lng: (point.x / worldSize) * 360 - 180,
    lat: (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))),
  };
}

function hasCoordinates(client: ClientLocation): client is ClientLocation & { lat: number; lng: number } {
  return (
    typeof client.lat === "number" &&
    typeof client.lng === "number" &&
    Number.isFinite(client.lat) &&
    Number.isFinite(client.lng) &&
    Math.abs(client.lat) <= 90 &&
    Math.abs(client.lng) <= 180 &&
    !(client.lat === 0 && client.lng === 0)
  );
}

export default function MapView({ clients = [], address }: Props) {
  const mapRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    center: WorldPoint;
  } | null>(null);

  const [size, setSize] = useState({ width: 0, height: 320 });
  const [center, setCenter] = useState<Coordinate>(DEFAULT_CENTER);
  const [zoom, setZoom] = useState(11);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const positionedClients = useMemo(() => clients.filter(hasCoordinates), [clients]);
  const coordinateSignature = positionedClients
    .map((client) => client.id + ":" + client.lat + ":" + client.lng)
    .join("|");

  useEffect(() => {
    if (positionedClients.length === 0) return;
    const lat = positionedClients.reduce((sum, client) => sum + client.lat, 0) / positionedClients.length;
    const lng = positionedClients.reduce((sum, client) => sum + client.lng, 0) / positionedClients.length;
    setCenter({ lat, lng });
    setZoom(positionedClients.length === 1 ? 14 : 11);
  }, [coordinateSignature]);

  useEffect(() => {
    const element = mapRef.current;
    if (!element) return;
    const updateSize = () => setSize({ width: element.clientWidth, height: element.clientHeight });
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const centerWorld = project(center, zoom);
  const worldSize = TILE_SIZE * Math.pow(2, zoom);
  const tiles: Array<{ key: string; x: number; y: number; left: number; top: number }> = [];

  if (size.width > 0 && size.height > 0) {
    const firstX = Math.floor((centerWorld.x - size.width / 2) / TILE_SIZE) - 1;
    const lastX = Math.floor((centerWorld.x + size.width / 2) / TILE_SIZE) + 1;
    const firstY = Math.max(0, Math.floor((centerWorld.y - size.height / 2) / TILE_SIZE) - 1);
    const lastY = Math.min(Math.pow(2, zoom) - 1, Math.floor((centerWorld.y + size.height / 2) / TILE_SIZE) + 1);
    const tileCount = Math.pow(2, zoom);

    for (let tileX = firstX; tileX <= lastX; tileX++) {
      for (let tileY = firstY; tileY <= lastY; tileY++) {
        const wrappedX = ((tileX % tileCount) + tileCount) % tileCount;
        tiles.push({
          key: zoom + ":" + wrappedX + ":" + tileY + ":" + tileX,
          x: wrappedX,
          y: tileY,
          left: tileX * TILE_SIZE - centerWorld.x + size.width / 2,
          top: tileY * TILE_SIZE - centerWorld.y + size.height / 2,
        });
      }
    }
  }

  function startDrag(event: React.PointerEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    if (target.closest("[data-map-control='true']")) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      center: centerWorld,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  }

  function moveDrag(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const nextWorld = {
      x: drag.center.x - (event.clientX - drag.startX),
      y: clamp(drag.center.y - (event.clientY - drag.startY), 0, worldSize),
    };
    setCenter(unproject(nextWorld, zoom));
  }

  function endDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  const selectedClient = positionedClients.find((client) => client.id === selectedClientId) || null;

  return (
    <div className="space-y-2">
      <div
        ref={mapRef}
        role="application"
        aria-label="Customer locations map"
        className={"relative h-[360px] w-full overflow-hidden rounded-xl border border-gray-300 bg-slate-100 select-none " + (dragging ? "cursor-grabbing" : "cursor-grab")}
        style={{ touchAction: "none" }}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        {tiles.map((tile) => (
          <img
            key={tile.key}
            src={"https://tile.openstreetmap.org/" + zoom + "/" + tile.x + "/" + tile.y + ".png"}
            alt=""
            draggable={false}
            className="pointer-events-none absolute max-w-none"
            style={{ left: tile.left, top: tile.top, width: TILE_SIZE, height: TILE_SIZE }}
          />
        ))}

        {positionedClients.map((client) => {
          const point = project({ lat: client.lat, lng: client.lng }, zoom);
          const left = point.x - centerWorld.x + size.width / 2;
          const top = point.y - centerWorld.y + size.height / 2;
          if (left < -30 || top < -40 || left > size.width + 30 || top > size.height + 40) return null;

          return (
            <button
              key={client.id}
              type="button"
              data-map-control="true"
              aria-label={"Show " + client.name}
              title={client.name}
              onClick={() => setSelectedClientId(client.id)}
              className="absolute z-10 -translate-x-1/2 -translate-y-full rounded-full border-2 border-white bg-red-600 px-2 py-1 text-[11px] font-bold text-white shadow-lg"
              style={{ left, top }}
            >
              ●
            </button>
          );
        })}

        <div className="absolute right-3 top-3 z-20 flex flex-col overflow-hidden rounded-lg border bg-white shadow" data-map-control="true">
          <button type="button" aria-label="Zoom in" className="px-3 py-2 text-lg font-bold hover:bg-gray-100" onClick={() => setZoom((value) => Math.min(18, value + 1))}>+</button>
          <div className="h-px bg-gray-200" />
          <button type="button" aria-label="Zoom out" className="px-3 py-2 text-lg font-bold hover:bg-gray-100" onClick={() => setZoom((value) => Math.max(3, value - 1))}>−</button>
          <div className="h-px bg-gray-200" />
          <button type="button" aria-label="Reset map view" className="px-3 py-2 text-xs font-semibold hover:bg-gray-100" onClick={() => {
            if (positionedClients.length) {
              const lat = positionedClients.reduce((sum, client) => sum + client.lat, 0) / positionedClients.length;
              const lng = positionedClients.reduce((sum, client) => sum + client.lng, 0) / positionedClients.length;
              setCenter({ lat, lng });
              setZoom(positionedClients.length === 1 ? 14 : 11);
            } else {
              setCenter(DEFAULT_CENTER);
              setZoom(11);
            }
          }}>Reset</button>
        </div>

        {selectedClient ? (
          <div className="absolute bottom-3 left-3 z-20 max-w-[min(85%,320px)] rounded-xl border bg-white p-3 text-sm shadow-lg" data-map-control="true">
            <button type="button" aria-label="Close location details" className="float-right ml-3 text-gray-500" onClick={() => setSelectedClientId(null)}>×</button>
            <p className="font-bold">{selectedClient.name}</p>
            {selectedClient.address ? <p className="mt-1 text-xs text-gray-600">{selectedClient.address}</p> : null}
            {selectedClient.phone ? <p className="mt-1 text-xs text-gray-600">{selectedClient.phone}</p> : null}
            {selectedClient.risk ? <p className="mt-1 text-xs text-gray-600">Risk: {selectedClient.risk} · Priority: {selectedClient.priority ?? "—"}</p> : null}
            <Link className="mt-2 inline-block text-xs font-semibold text-blue-700 underline" href={"/dashboard/clients/" + selectedClient.id}>Open client record</Link>
          </div>
        ) : null}

        <div className="absolute bottom-2 right-2 z-10 rounded bg-white/90 px-2 py-1 text-[10px] text-gray-700 shadow" data-map-control="true">
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">© OpenStreetMap contributors</a>
        </div>
      </div>

      {positionedClients.length === 0 ? (
        <p className="text-xs text-amber-700">
          The map is active, but no customer coordinates are saved yet. Add a primary address with latitude and longitude to show customer pins.
        </p>
      ) : (
        <p className="text-xs text-gray-500">Showing {positionedClients.length} mapped customer location(s). Drag to pan; use + and − to zoom.</p>
      )}
      {address ? (
        <a
          href={"https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(address)}
          target="_blank"
          rel="noreferrer"
          className="inline-block text-xs text-blue-700 underline"
        >
          Open address in Google Maps
        </a>
      ) : null}
    </div>
  );
}
