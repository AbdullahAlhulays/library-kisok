import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentStaff } from "@/lib/auth";
import Management from "@/components/Management";
async function StaffArea() {
  const staff = await currentStaff();
  if (!staff) redirect("/login");
  return <Management role={staff.role} />;
}
export default function AdminPage() {
  return (
    <Suspense
      fallback={<main className="staff-main">Checking staff session…</main>}
    >
      <StaffArea />
    </Suspense>
  );
}
