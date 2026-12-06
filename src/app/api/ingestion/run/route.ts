import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST() {
  const baseUrl = process.env.SENSOR_INGESTION_API_URL ?? "http://localhost:5000";

  try {
    const response = await fetch(`${baseUrl}/api/ingestion/run`, {
      method: "POST",
      cache: "no-store",
    });
    const body = await response.json();

    return NextResponse.json(body, { status: response.status });
  } catch {
    return NextResponse.json(
      {
        message: "ارتباط با سرویس بک‌اند برقرار نشد.",
        hint: "مطمئن شوید API بک‌اند روی آدرس تنظیم‌شده در SENSOR_INGESTION_API_URL اجرا شده است.",
      },
      { status: 502 }
    );
  }
}