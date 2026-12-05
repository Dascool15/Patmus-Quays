import { NextRequest, NextResponse } from "next/server";
import { sendWelcomeEmail } from "@/lib/email";

export async function POST(req: NextRequest) {
  try {
    const { email, fullName, role, companyName } = await req.json();
    if (!email || typeof email !== "string") {
      return NextResponse.json({ sent: false, reason: "Missing email" }, { status: 400 });
    }
    const result = await sendWelcomeEmail({ email: undefined as never, to: email, fullName, role, companyName } as any);
    return NextResponse.json(result);
  } catch (err: any) {
    console.error("Welcome route error:", err);
    return NextResponse.json({ sent: false, reason: err?.message || "Unexpected error" }, { status: 500 });
  }
}
