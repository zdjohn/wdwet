import { NextResponse, type NextRequest } from "next/server";
import { getAccess } from "@/lib/data/access";
import { requestOrigin } from "@/lib/http";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const origin = requestOrigin(request.headers, request.nextUrl.origin);
  const tokenHash = request.nextUrl.searchParams.get("token_hash");

  if (tokenHash !== null) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.verifyOtp({ type: "email", token_hash: tokenHash });
    if (error === null) {
      const access = await getAccess();
      const ready = access.kind === "member" && access.setupComplete;
      return NextResponse.redirect(new URL(ready ? "/week" : "/setup", origin));
    }
  }

  return NextResponse.redirect(new URL("/login?error=link", origin));
}
