// This allowlist is shared by forms and API validation; SQL identifiers never come from input.
type Field = {
  default?: string | number | boolean;
  type: "text" | "number" | "date" | "password" | "boolean";
  required?: boolean;
  choices?: string[];
  integer?: boolean;
  min?: number;
  max?: number;
};
type Resource = {
  methods?: string[];
  admin?: boolean;
  readOnly?: boolean;
  fields: Record<string, Field>;
};
const requiredText: Field = { type: "text", required: true };
const id: Field = {
  type: "number",
  required: true,
  integer: true,
  min: 1,
  max: 2147483647,
};
const catalog: Record<string, Resource> = {
  books: {
    fields: {
      title: requiredText,
      isbn: { type: "text" },
      page_count: { type: "number", integer: true, min: 1 },
      publication_year: { type: "number", integer: true, min: 1, max: 2200 },
      genre: { type: "text" },
      description: { type: "text" },
      publisher_id: { ...id, required: false },
    },
  },
  authors: { fields: { first_name: requiredText, last_name: requiredText } },
  book_authors: { fields: { book_id: id, author_id: id } },
  publishers: {
    fields: {
      name: requiredText,
      address: { type: "text" },
      phone: { type: "text" },
      email: { type: "text" },
    },
  },
  shelves: { fields: { row_number: id, column_number: id } },
  book_copies: {
    fields: {
      book_id: id,
      shelf_id: id,
      copy_code: requiredText,
      status: { ...requiredText, choices: ["available", "unavailable"] },
    },
  },
  employees: {
    admin: true,
    fields: {
      first_name: requiredText,
      last_name: requiredText,
      phone: { type: "text" },
      email: { type: "text" },
      address: { type: "text" },
      salary: { type: "number", min: 0 },
      role_id: id,
    },
  },
  user_accounts: {
    admin: true,
    fields: {
      employee_id: id,
      username: requiredText,
      password: { type: "password", required: true },
      is_active: { type: "boolean", required: true },
    },
  },
  invoices: {
    admin: true,
    fields: {
      publisher_id: id,
      invoice_date: { type: "date", required: true },
      payment_status: {
        ...requiredText,
        choices: ["pending", "paid", "cancelled"],
      },
      payment_method: {
        ...requiredText,
        choices: ["bank_transfer", "cash", "card"],
      },
    },
  },
  invoice_items: {
    admin: true,
    fields: {
      invoice_id: id,
      book_id: id,
      quantity: id,
      unit_price: { type: "number", required: true, min: 0 },
    },
  },
  roles: { admin: true, readOnly: true, fields: { name: requiredText } },
};

export const apiResources: Record<string, Resource> = {
  ...catalog,
  books: {
    fields: {
      ...catalog.books.fields,
      price: { type: "number", min: 0, max: 99999999.99, default: 49 },
      is_borrowable: { type: "boolean", default: true },
      is_sellable: { type: "boolean", default: true },
    },
  },
  products: {
    fields: {
      name: requiredText,
      category: requiredText,
      location: requiredText,
      price: { type: "number", min: 0.01, max: 99999999.99, required: true },
      name_ar: { type: "text" },
      description_ar: { type: "text" },
      family: { type: "text" },
      shade: { type: "text" },
      stock: { type: "number", integer: true, min: 0, max: 2147483647, required: true },
      description: requiredText,
    },
  },
  product_sales: { readOnly: true, fields: {} },
  clients: {
    fields: {
      first_name: requiredText,
      last_name: requiredText,
      phone: requiredText,
      email: { type: "text" },
      address: { type: "text" },
    },
  },
  borrowings: {
    methods: ["POST", "PUT"],
    fields: {
      client_id: id,
      book_copy_id: id,
      borrow_date: { type: "date", required: true },
      due_date: { type: "date", required: true },
      returned_date: { type: "date" },
      status: {
        type: "text",
        default: "reserved",
        choices: ["reserved", "borrowed", "returned", "cancelled"],
      },
    },
  },
  sales: {
    methods: ["POST"],
    fields: {
      client_id: id,
      book_copy_id: id,
      sale_date: { type: "date" },
    },
  },
};
