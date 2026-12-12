"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
export default function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setError("");
        const form = new FormData(event.currentTarget);
        try {
          const response = await fetch("/api/auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              username: form.get("username"),
              password: form.get("password"),
            }),
          });
          const data = await response.json();
          if (!response.ok) throw new Error(data.error);
          router.push("/admin");
          router.refresh();
        } catch (error) {
          setError(
            error instanceof Error ? error.message : "Unable to sign in.",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <label className="field">
        Username
        <input
          name="username"
          autoComplete="username"
          required
          maxLength={50}
        />
      </label>
      <label className="field">
        Password
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          maxLength={128}
        />
      </label>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}
