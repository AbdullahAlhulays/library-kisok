"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { resources } from "@/lib/management";
type RecordRow = Record<string, string | number | boolean | null>;
const label = (value: string) => value.replaceAll("_", " ");
export default function Management({ role }: { role: "admin" | "librarian" }) {
  const router = useRouter();
  const [resource, setResource] = useState("books");
  const [records, setRecords] = useState<RecordRow[]>([]);
  const [editing, setEditing] = useState<RecordRow | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const definition = resources[resource];
  const load = useCallback(async () => {
    const response = await fetch(`/api/admin/${resource}`, {
      cache: "no-store",
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    return data.records as RecordRow[];
  }, [resource]);
  useEffect(() => {
    let cancelled = false;
    load()
      .then((records) => {
        if (!cancelled) {
          setRecords(records);
          setError("");
        }
      })
      .catch((error) => {
        if (!cancelled)
          setError(
            error instanceof Error ? error.message : "Unable to load records.",
          );
      });
    return () => {
      cancelled = true;
    };
  }, [load]);
  async function save(
    method: "POST" | "PUT" | "DELETE",
    body: Record<string, unknown>,
  ) {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const response = await fetch(`/api/admin/${resource}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setEditing(null);
      setStatus("Record saved.");
      setRecords(await load());
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to save.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <header className="site-header">
        <Link href="/" className="brand">
          University Library<span>{role.toUpperCase()} WORKSPACE</span>
        </Link>
        <button
          className="secondary"
          onClick={async () => {
            try {
              const response = await fetch("/api/auth/logout", {
                method: "POST",
              });
              if (!response.ok) throw new Error("Unable to sign out.");
              router.push("/login");
              router.refresh();
            } catch (error) {
              setError((error as Error).message);
            }
          }}
        >
          Sign out
        </button>
      </header>
      <main className="staff-main">
        <h1>Library records</h1>
        <p>
          Catalog and copy management
          {role === "admin" ? " · Staff accounts and acquisition invoices" : ""}
        </p>
        <div className="staff-toolbar">
          <label>
            Record type
            <select
              value={resource}
              onChange={(event) => {
                setResource(event.target.value);
                setEditing(null);
                setStatus("");
                setRecords([]);
              }}
            >
              {Object.entries(resources)
                .filter(([, item]) => !item.admin || role === "admin")
                .map(([name]) => (
                  <option key={name} value={name}>
                    {label(name)}
                  </option>
                ))}
            </select>
          </label>
          {!definition.readOnly && (
            <button disabled={busy} onClick={() => setEditing({})}>
              Add record
            </button>
          )}
        </div>
        <p>
          Showing up to 200 records. Use the listed record IDs for
          relationships. Deletion of referenced records is restricted.
        </p>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {status && (
          <p role="status" className="status">
            {status}
          </p>
        )}
        {editing && (
          <form
            className="editor"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const body: Record<string, unknown> = {};
              for (const [name, field] of Object.entries(definition.fields)) {
                const value = String(form.get(name) ?? "");
                body[name] =
                  field.type === "boolean"
                    ? value === "true"
                    : field.type === "number"
                      ? value === ""
                        ? null
                        : Number(value)
                      : value;
              }
              if (editing.id) body.id = editing.id;
              void save(editing.id ? "PUT" : "POST", body);
            }}
          >
            <h2>
              {editing.id ? "Edit" : "Add"} {label(resource)}
            </h2>
            <div className="form-grid">
              {Object.entries(definition.fields).map(([name, field]) => (
                <label
                  key={`${resource}-${editing.id}-${name}`}
                  className="field"
                >
                  {label(name)}
                  {field.choices || field.type === "boolean" ? (
                    <select
                      name={name}
                      defaultValue={String(
                        editing[name] ??
                          (field.type === "boolean"
                            ? "true"
                            : field.choices![0]),
                      )}
                    >
                      {(field.choices ?? ["true", "false"]).map((value) => (
                        <option key={value} value={value}>
                          {label(value)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      name={name}
                      type={field.type}
                      required={
                        !!field.required &&
                        !(name === "password" && !!editing.id)
                      }
                      defaultValue={
                        name === "password"
                          ? ""
                          : String(editing[name] ?? "").slice(
                              0,
                              field.type === "date" ? 10 : undefined,
                            )
                      }
                      min={field.min}
                      max={field.max}
                      step={
                        field.type === "number" && !field.integer
                          ? "0.01"
                          : undefined
                      }
                      autoComplete={
                        name === "password" ? "new-password" : "off"
                      }
                    />
                  )}
                </label>
              ))}
            </div>
            {resource === "user_accounts" && (
              <p>
                Passwords require 12–128 characters. Leave blank while editing
                to keep the current password.
              </p>
            )}
            <div className="actions">
              <button disabled={busy}>Save record</button>
              <button
                type="button"
                className="secondary"
                onClick={() => setEditing(null)}
              >
                Cancel
              </button>
            </div>
          </form>
        )}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {(records[0] ? Object.keys(records[0]) : []).map((key) => (
                  <th key={key}>{label(key)}</th>
                ))}
                {!definition.readOnly && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {records.map((record, index) => (
                <tr key={String(record.id ?? index)}>
                  {Object.entries(record).map(([key, value]) => (
                    <td key={key}>{value === null ? "—" : String(value)}</td>
                  ))}
                  {!definition.readOnly && (
                    <td>
                      <div className="actions">
                        {resource !== "book_authors" && (
                          <button
                            className="secondary"
                            disabled={busy}
                            onClick={() => setEditing(record)}
                          >
                            Edit
                          </button>
                        )}
                        <button
                          className="secondary"
                          disabled={busy}
                          onClick={() => {
                            if (
                              window.confirm(
                                "Delete this record? Related historical records may prevent deletion.",
                              )
                            )
                              void save(
                                "DELETE",
                                resource === "book_authors"
                                  ? {
                                      book_id: record.book_id,
                                      author_id: record.author_id,
                                    }
                                  : { id: record.id },
                              );
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {!records.length && <p className="editor">No records to display.</p>}
        </div>
      </main>
    </>
  );
}
