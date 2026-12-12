import { cookies } from "next/headers";
import { arabic } from "@/lib/arabic";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentStaff } from "@/lib/auth";
import Management from "@/components/Management";
async function StaffArea() {
  const staff = await currentStaff();
  if (!staff) redirect("/login");
  return <Management role={staff.role} />;
}
export default async function AdminPage() {
  const t = (await cookies()).get("folio_lang")?.value === "ar" ? arabic : (v: string) => v;

  return (
    <Suspense fallback={<main className="staff-main">{t("Checking staff session…")}</main>}>
      <StaffArea />
    </Suspense>
  );
}
