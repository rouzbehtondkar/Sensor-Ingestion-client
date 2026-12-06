import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const baseUrl = process.env.SENSOR_INGESTION_API_URL ?? "http://localhost:5000";
  const query = request.nextUrl.searchParams.toString();

  try {
    const response = await fetch(`${baseUrl}/api/aggregation?${query}`, {
      cache: "no-store",
    });
    const body = await response.json();

    return NextResponse.json(body, { status: response.status });
  } catch {
    return NextResponse.json(
      { message: "ارتباط با سرویس بک‌اند برقرار نشد." },
      { status: 502 }
    );
  }
}