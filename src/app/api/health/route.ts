import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const baseUrl = process.env.SENSOR_INGESTION_API_URL ?? "http://localhost:5000";

  try {
    const response = await fetch(`${baseUrl}/health`, { cache: "no-store" });
    const body = await response.json();
    return NextResponse.json(body, { status: response.status });
  } catch {
    return NextResponse.json({ status: "unavailable" }, { status: 502 });
  }
}