import { requireStaff } from "@/lib/auth";
import { database } from "@/lib/db";
import { apiResources as resources } from "@/lib/management";
import { fail, HttpError, jsonBody, positiveId, sameOrigin } from "@/lib/http";
import { hashPassword } from "@/lib/passwords";
export const runtime = "nodejs";
type Context = { params: Promise<{ resource: string }> };
async function access(context: Context) {
  const { resource } = await context.params;
  if (!Object.hasOwn(resources, resource))
    throw new HttpError(404, "Resource not found.");
  const definition = resources[resource];
  const staff = await requireStaff(definition.admin);
  return { resource, definition, pool: database(staff.role), staff };
}
export async function GET(_request: Request, context: Context) {
  try {
    const { resource, pool } = await access(context);
    const columns =
      resource === "user_accounts" ? "id,employee_id,username,is_active" :
      resource === "sales" ? "id,client_id,book_copy_id,sale_price,sale_date,reference,created_at,payment_method,client_details" :
      resource === "borrowings" ? "id,client_id,book_copy_id,borrow_date,due_date,returned_date,status,reference,created_at,client_details" : "*";
    const order = resource === "book_authors" ? "book_id,author_id" : "id";
    const { rows } = await pool.query(
      `SELECT ${columns} FROM ${resource} ORDER BY ${order} LIMIT 200`,
    );
    return Response.json(
      { records: rows },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return fail(error);
  }
}
async function mutate(
  request: Request,
  context: Context,
  method: "POST" | "PUT" | "DELETE",
) {
  try {
    sameOrigin(request);
    const { resource, definition, pool, staff } = await access(context);
    if (definition.readOnly)
      throw new HttpError(405, "Roles are fixed to admin and librarian.");
    if (definition.methods && !definition.methods.includes(method))
      throw new HttpError(405, "Transaction history cannot be edited or deleted.");
    const body = await jsonBody(request);
    if (resource === "borrowings" && method === "PUT" &&
        Object.keys(body).some(key => !["id", "status", "returned_date"].includes(key)))
      throw new HttpError(400, "Only status and returned_date can be updated.");
    if (resource === "borrowings" && method === "POST" && Object.hasOwn(body, "returned_date"))
      throw new HttpError(400, "Record returns using PUT.");
    const fields = Object.keys(definition.fields);
    if (Object.keys(body).some((key) => key !== "id" && !fields.includes(key)))
      throw new HttpError(400, "Unknown field.");
    const values: unknown[] = [];
    const columns: string[] = [];
    if (method !== "DELETE")
      for (const [field, rule] of Object.entries(definition.fields)) {
        let value = body[field];
        // Partial updates retain existing values; inserts retain database defaults.
        if (value === undefined && method === "PUT") continue;
        if (value === undefined && method === "POST" &&
            ((resource === "sales" && field === "sale_date") || (resource === "borrowings" && field === "returned_date"))) continue;
        if (value === undefined && method === "POST" && rule.default !== undefined) value = rule.default;
        if (
          field === "password" &&
          method === "PUT" &&
          (value === "" || value === undefined)
        )
          continue;
        if (value === "" || value === undefined) value = null;
        if (value === null && rule.required)
          throw new HttpError(400, `${field} is required.`);
        if (value !== null) {
          if (rule.type === "number") {
            if (
              typeof value !== "number" ||
              !Number.isFinite(value) ||
              (rule.integer && !Number.isInteger(value)) ||
              (rule.min !== undefined && value < rule.min) ||
              (rule.max !== undefined && value > rule.max)
            )
              throw new HttpError(400, `Invalid ${field}.`);
          } else if (rule.type === "boolean") {
            if (typeof value !== "boolean")
              throw new HttpError(400, `Invalid ${field}.`);
          } else if (
            typeof value !== "string" ||
            !value.trim() ||
            value.length > (field === "description" ? 4000 : 300)
          )
            throw new HttpError(400, `Invalid ${field}.`);
          if (rule.choices && !rule.choices.includes(value as string))
            throw new HttpError(400, `Invalid ${field}.`);
          if (
            rule.type === "date" &&
            !/^\d{4}-\d{2}-\d{2}$/.test(value as string)
          )
            throw new HttpError(400, `Invalid ${field}.`);
          if (field === "password") {
            if ((value as string).length < 12 || (value as string).length > 128)
              throw new HttpError(
                400,
                "Password must contain 12–128 characters.",
              );
            value = await hashPassword(value as string);
          }
        }
        columns.push(field === "password" ? "password_hash" : field);
        values.push(value);
      }
    if (method === "PUT" && !columns.length)
      throw new HttpError(400, "Provide at least one field to update.");
    // Protect the current administrator from accidentally disabling their own login.
    if (
      resource === "user_accounts" &&
      Number(body.id) === staff.id &&
      (method === "DELETE" || body.is_active === false)
    )
      throw new HttpError(
        400,
        "You cannot disable or delete your current account.",
      );
    let sql: string;
    if (method === "POST")
      sql = `INSERT INTO ${resource} (${columns.join(",")}) VALUES (${values.map((_, i) => `$${i + 1}`).join(",")}) RETURNING ${resource === "book_authors" ? "book_id" : "id"}`;
    else {
      let where: string;
      if (resource === "book_authors") {
        if (method === "PUT")
          throw new HttpError(405, "Delete and recreate author relationships.");
        values.push(positiveId(body.book_id), positiveId(body.author_id));
        where = `book_id=$${values.length - 1} AND author_id=$${values.length}`;
      } else {
        values.push(positiveId(body.id));
        where = `id=$${values.length}`;
      }
      sql =
        method === "DELETE"
          ? `DELETE FROM ${resource} WHERE ${where}`
          : `UPDATE ${resource} SET ${columns.map((column, i) => `${column}=$${i + 1}`).join(",")} WHERE ${where}`;
    }
    const result = await pool.query(sql, values);
    if (!result.rowCount) throw new HttpError(404, "Record not found.");
    return Response.json(
      { ok: true, ...(method === "POST" ? result.rows[0] : {}) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return fail(error);
  }
}
export const POST = (request: Request, context: Context) =>
  mutate(request, context, "POST");
export const PUT = (request: Request, context: Context) =>
  mutate(request, context, "PUT");
export const DELETE = (request: Request, context: Context) =>
  mutate(request, context, "DELETE");
