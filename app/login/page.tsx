import LibraryBrand from "@/components/LibraryBrand";
import Link from "next/link";
import LoginForm from "@/components/LoginForm";
export default function LoginPage() {
  return (
    <main className="login">
      <LibraryBrand />
      <h1>Staff sign in</h1>
      <p>Authorized library staff can manage records here.</p>
      <LoginForm />
      <p>
        <Link href="/">Return to the public kiosk</Link>
      </p>
    </main>
  );
}
