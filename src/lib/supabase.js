import { createClient } from "@supabase/supabase-js";

export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || "";
export const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || "";

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: true, autoRefreshToken: true },
    })
  : null;

function assertClient() {
  if (!supabase) {
    throw new Error("Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local.");
  }
  return supabase;
}

function cleanText(value) {
  return typeof value === "string" ? value.trim() : value || "";
}

function normalizeMoney(value) {
  return Number(value || 0);
}

export const workflow = {
  quote: ["draft", "sent", "approved"],
  order: ["approved", "in_production", "delivered"],
  payment: ["unpaid", "partial", "paid"],
};

export async function getCurrentSession() {
  const client = assertClient();
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  return data.session;
}

export function onAuthChange(callback) {
  const client = assertClient();
  return client.auth.onAuthStateChange((_event, session) => callback(session));
}

export async function signInWithEmail(email, password) {
  const client = assertClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data.session;
}

export async function signOut() {
  const client = assertClient();
  const { error } = await client.auth.signOut();
  if (error) throw error;
}

export const labels = {
  draft: "Draft quotation",
  sent: "Quotation sent",
  approved: "Approved",
  in_production: "In production",
  delivered: "Delivered",
  unpaid: "Unpaid",
  partial: "Partial",
  paid: "Paid",
};

export function makeQuoteNumber(count) {
  return `VPC-Q-${new Date().getFullYear()}-${String(count + 1).padStart(3, "0")}`;
}

export function makeOrderNumber(count) {
  return `VPC-O-${new Date().getFullYear()}-${String(count + 1).padStart(3, "0")}`;
}

export function totalQuote(lines) {
  const subtotal = (lines || []).reduce((sum, line) => sum + normalizeMoney(line.qty) * normalizeMoney(line.rate), 0);
  const taxAmount = subtotal * 0.18;
  return {
    subtotal,
    taxAmount,
    grandTotal: subtotal + taxAmount,
  };
}

export async function loadMvpData() {
  const client = assertClient();
  const [customers, quotations, orders, payments] = await Promise.all([
    client.from("customers").select("*").order("created_at", { ascending: false }),
    client.from("quotations").select("*").order("created_at", { ascending: false }),
    client.from("orders").select("*").order("created_at", { ascending: false }),
    client.from("payments").select("*").order("payment_date", { ascending: false }),
  ]);

  for (const result of [customers, quotations, orders, payments]) {
    if (result.error) throw result.error;
  }

  return {
    customers: customers.data || [],
    quotations: quotations.data || [],
    orders: orders.data || [],
    payments: payments.data || [],
  };
}

export async function upsertCustomer(form) {
  const client = assertClient();
  const payload = {
    id: form.id || undefined,
    name: cleanText(form.name),
    contact_person: cleanText(form.contact_person),
    phone: cleanText(form.phone),
    email: cleanText(form.email),
    gstin: cleanText(form.gstin),
    address: cleanText(form.address),
    notes: cleanText(form.notes),
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await client.from("customers").upsert(payload).select().single();
  if (error) throw error;
  return data;
}

export async function saveQuotation(form, existingCount) {
  const client = assertClient();
  const totals = totalQuote(form.line_items);
  const payload = {
    id: form.id || undefined,
    customer_id: form.customer_id,
    quote_no: form.quote_no || makeQuoteNumber(existingCount),
    subject: cleanText(form.subject),
    status: form.status || "draft",
    date: form.date,
    valid_until: form.valid_until || null,
    line_items: form.line_items || [],
    subtotal: totals.subtotal,
    tax_amount: totals.taxAmount,
    grand_total: totals.grandTotal,
    notes: cleanText(form.notes),
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await client.from("quotations").upsert(payload).select().single();
  if (error) throw error;
  return data;
}

export async function markQuotationSent(id) {
  const client = assertClient();
  const { data, error } = await client
    .from("quotations")
    .update({ status: "sent", updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function approveQuotation(quote, existingOrderCount) {
  const client = assertClient();
  const orderPayload = {
    customer_id: quote.customer_id,
    quotation_id: quote.id,
    order_no: makeOrderNumber(existingOrderCount),
    subject: quote.subject,
    status: "approved",
    payment_status: "unpaid",
    total_amount: quote.grand_total || 0,
    paid_amount: 0,
    balance_amount: quote.grand_total || 0,
    expected_delivery: null,
  };

  const { data: order, error: orderError } = await client.from("orders").insert(orderPayload).select().single();
  if (orderError) throw orderError;

  const { data: quotation, error: quoteError } = await client
    .from("quotations")
    .update({ status: "approved", updated_at: new Date().toISOString() })
    .eq("id", quote.id)
    .select()
    .single();
  if (quoteError) throw quoteError;

  return { order, quotation };
}

export async function updateOrderStatus(order, status) {
  const client = assertClient();
  const { data, error } = await client
    .from("orders")
    .update({
      status,
      delivered_at: status === "delivered" ? new Date().toISOString() : order.delivered_at,
      updated_at: new Date().toISOString(),
    })
    .eq("id", order.id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function addPayment(order, paymentForm) {
  const client = assertClient();
  const amount = normalizeMoney(paymentForm.amount);
  const nextPaid = normalizeMoney(order.paid_amount) + amount;
  const balance = Math.max(normalizeMoney(order.total_amount) - nextPaid, 0);
  const paymentStatus = balance <= 0 ? "paid" : nextPaid > 0 ? "partial" : "unpaid";

  const { data: payment, error: paymentError } = await client
    .from("payments")
    .insert({
      order_id: order.id,
      amount,
      mode: cleanText(paymentForm.mode) || "cash",
      reference: cleanText(paymentForm.reference),
      notes: cleanText(paymentForm.notes),
      payment_date: paymentForm.payment_date,
    })
    .select()
    .single();
  if (paymentError) throw paymentError;

  const { data: updatedOrder, error: orderError } = await client
    .from("orders")
    .update({
      paid_amount: nextPaid,
      balance_amount: balance,
      payment_status: paymentStatus,
      updated_at: new Date().toISOString(),
    })
    .eq("id", order.id)
    .select()
    .single();
  if (orderError) throw orderError;

  return { payment, order: updatedOrder };
}
