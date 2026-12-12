"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import LibraryBrand from "./LibraryBrand";
import { calendarDate } from "@/lib/checkout-types";
import { apiResources as resources } from "@/lib/management";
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
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [more, setMore] = useState(false);
  const definition = resources[resource];
  const load = useCallback(async () => {
    const response = await fetch(`/api/admin/${resource}?page=${page}&q=${encodeURIComponent(query)}`, {
      cache: "no-store",
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    return data as { records: RecordRow[]; more: boolean };
  }, [resource, page, query]);
  useEffect(() => {
    let cancelled = false;
    load()
      .then(({ records, more }) => {
        if (!cancelled) {
          setRecords(records);
          setMore(more);
          setError("");
        }
      })
      .catch((error) => {
        if (!cancelled) setError(error instanceof Error ? error.message : "Unable to load records.");
      });
    return () => {
      cancelled = true;
    };
  }, [load]);
  async function save(method: "POST" | "PUT" | "DELETE", body: Record<string, unknown>) {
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
      const updated = await load();
      setRecords(updated.records);
      setMore(updated.more);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to save.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <header className="site-header">
        <LibraryBrand />
        <span className="staff-role">{role} workspace</span>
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
        <p className="eyebrow">STAFF DESK</p>
        <h1>{label(resource)}</h1>
        <div className="staff-toolbar">
          <label>
            Record type
            <select
              disabled={busy}
              value={resource}
              onChange={(event) => {
                setResource(event.target.value);
                setPage(1);
                setQuery("");
                setMore(false);
                setError("");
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
          <label>
            Search records
            <input
              type="search"
              disabled={busy}
              maxLength={100}
              value={query}
              placeholder="Name, ID or reference"
              onChange={(e) => {
                setPage(1);
                setQuery(e.target.value);
              }}
            />
          </label>
          {!definition.readOnly && (
            <button disabled={busy} onClick={() => setEditing({})}>
              Add record
            </button>
          )}
        </div>
        <nav className="pager">
          <span>
            Page {page} · {records.length} {records.length === 1 ? "record" : "records"}
          </span>
          <button className="secondary" disabled={page === 1 || busy} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          <button className="secondary" disabled={!more || busy} onClick={() => setPage(page + 1)}>
            Next
          </button>
        </nav>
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
                if (
                  name === "returned_date" ||
                  (name === "status" &&
                    resource === "book_copies" &&
                    editing.id &&
                    !field.choices?.includes(String(editing.status)))
                )
                  continue;
                if (name === "sale_date" && !form.get(name)) continue;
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
              if (editing.id && resource === "products") body.previous_stock = editing.stock;
              void save(editing.id ? "PUT" : "POST", body);
            }}
          >
            <h2>
              {editing.id ? "Edit" : "Add"} {label(resource)}
            </h2>
            {Object.keys(definition.fields).some((f) => f.endsWith("_id")) && (
              <p>Use the ID in the first column of the related record list.</p>
            )}
            <div className="form-grid">
              {Object.entries(definition.fields)
                .filter(([name]) => name !== "returned_date")
                .map(([name, field]) => (
                  <label key={`${resource}-${editing.id}-${name}`} className="field">
                    {label(name)}
                    {field.choices || field.type === "boolean" ? (
                      <select
                        name={name}
                        defaultValue={String(
                          editing[name] ?? (field.type === "boolean" ? "true" : field.choices![0]),
                        )}
                      >
                        {(resource === "borrowings"
                          ? ["reserved", "borrowed"]
                          : (field.choices ?? ["true", "false"])
                        ).map((value) => (
                          <option key={value} value={value}>
                            {label(value)}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        name={name}
                        type={field.type}
                        required={!!field.required && !(name === "password" && !!editing.id)}
                        defaultValue={
                          name === "password"
                            ? ""
                            : String(editing[name] ?? field.default ?? "").slice(
                                0,
                                field.type === "date" ? 10 : undefined,
                              )
                        }
                        min={field.min}
                        max={field.max}
                        step={field.type === "number" && !field.integer ? "0.01" : undefined}
                        autoComplete={name === "password" ? "new-password" : "off"}
                      />
                    )}
                  </label>
                ))}
            </div>
            {resource === "borrowings" && (
              <p>
                Choose reserved for future dates or borrowed for pickup today. Loans last one to three days.
              </p>
            )}
            {resource === "user_accounts" && (
              <p>
                Passwords require 12–128 characters. Leave blank while editing to keep the current password.
              </p>
            )}
            <div className="actions">
              <button disabled={busy}>Save record</button>
              <button type="button" className="secondary" onClick={() => setEditing(null)}>
                Cancel
              </button>
            </div>
          </form>
        )}
        <div className={"table-wrap table-" + resource}>
          <table>
            <thead>
              <tr>
                {(records[0] ? Object.keys(records[0]) : []).map((key) => (
                  <th key={key}>{label(key)}</th>
                ))}
                {!definition.readOnly && resource !== "sales" && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {records.map((record, index) => (
                <tr key={String(record.id ?? index)}>
                  {Object.entries(record).map(([key, value]) => (
                    <td
                      key={key}
                      className={
                        key === "stock" ? (value === 0 ? "inventory empty-stock" : "inventory") : undefined
                      }
                    >
                      {value === null
                        ? "—"
                        : typeof value === "string" && value.includes("T") && /^\d{4}-/.test(value)
                          ? value.slice(0, 10)
                          : String(value)}
                    </td>
                  ))}
                  {resource === "borrowings" ? (
                    <td>
                      <div className="actions">
                        {record.status === "reserved" && (
                          <>
                            <button
                              disabled={busy}
                              onClick={() => void save("PUT", { id: record.id, status: "borrowed" })}
                            >
                              Check out
                            </button>
                            <button
                              className="secondary"
                              disabled={busy}
                              onClick={() => void save("PUT", { id: record.id, status: "cancelled" })}
                            >
                              Cancel reservation
                            </button>
                          </>
                        )}
                        {record.status === "borrowed" && (
                          <button
                            disabled={busy}
                            onClick={() =>
                              void save("PUT", {
                                id: record.id,
                                status: "returned",
                                returned_date: calendarDate(),
                              })
                            }
                          >
                            Return
                          </button>
                        )}
                      </div>
                    </td>
                  ) : (
                    !definition.readOnly &&
                    resource !== "sales" && (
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
                    )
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
