import { logout } from "@/lib/auth";
import { fail, sameOrigin } from "@/lib/http";
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    await logout();
    return Response.json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
