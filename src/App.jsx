import { useCallback, useEffect, useMemo, useState } from "react";
import "./App.css";
import {
  addPayment,
  getCurrentSession,
  approveQuotation,
  isSupabaseConfigured,
  labels,
  loadMvpData,
  markQuotationSent,
  onAuthChange,
  saveQuotation,
  signInWithEmail,
  signOut,
  totalQuote,
  updateOrderStatus,
  upsertCustomer,
} from "./lib/supabase";
import { downloadQuotationPdf } from "./lib/pdf";

const today = () => new Date().toISOString().slice(0, 10);
const nextMonth = () => {
  const d = new Date();
  d.setDate(d.getDate() + 30);
  return d.toISOString().slice(0, 10);
};
const money = (value) => "₹" + Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const fmtDate = (value) => (value ? new Date(value).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "Not set");

const emptyCustomer = {
  name: "",
  contact_person: "",
  phone: "",
  email: "",
  gstin: "",
  address: "",
  notes: "",
};

const emptyQuote = {
  customer_id: "",
  subject: "",
  status: "draft",
  date: today(),
  valid_until: nextMonth(),
  notes: "",
  line_items: [{ description: "", qty: 1, rate: 0 }],
};

function Icon({ children }) {
  return <span className="icon">{children}</span>;
}

function Button({ children, kind = "secondary", className = "", ...props }) {
  return (
    <button className={`button ${kind} ${className}`} {...props}>
      {children}
    </button>
  );
}

function StatusPill({ value }) {
  return <span className={`pill ${value}`}>{labels[value] || value}</span>;
}

function Field({ label, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

function SetupScreen() {
  return (
    <main className="setup">
      <section className="setup-panel">
        <div className="brand-mark">VPC</div>
        <h1>Connect Supabase to start PowerControl</h1>
        <p>
          This MVP stores every customer, quotation, order, and payment in Supabase. Add these values to
          <code>.env.local</code>, then restart the dev server.
        </p>
        <pre>{`VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key`}</pre>
        <p className="muted">Run the SQL in <code>supabase/schema.sql</code> inside your Supabase SQL editor first.</p>
      </section>
    </main>
  );
}

function AuthScreen({ onLogin, busy, error }) {
  const [form, setForm] = useState({ email: "", password: "" });
  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });
  return (
    <main className="setup">
      <form className="setup-panel auth-card" onSubmit={(event) => { event.preventDefault(); onLogin(form); }}>
        <div className="brand-mark">VPC</div>
        <h1>Sign in to PowerControl</h1>
        <p>Use a Supabase Auth user for your dad or team. Business data is available only after login.</p>
        {error && <div className="alert">{error}</div>}
        <Field label="Email"><input required type="email" value={form.email} onChange={set("email")} /></Field>
        <Field label="Password"><input required type="password" value={form.password} onChange={set("password")} /></Field>
        <Button kind="primary" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
      </form>
    </main>
  );
}

function Shell({ tab, setTab, children, busy, error, refresh, logout }) {
  const tabs = [
    ["dashboard", "Home", "⌂"],
    ["customers", "Customers", "◎"],
    ["quotations", "Quotes", "□"],
    ["orders", "Orders", "▣"],
    ["payments", "Payments", "₹"],
  ];
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">VPC</div>
          <div>
            <strong>PowerControl</strong>
            <span>Velu Power Control</span>
          </div>
        </div>
        <nav>
          {tabs.map(([id, label, icon]) => (
            <button key={id} className={tab === id ? "active" : ""} onClick={() => setTab(id)}>
              <Icon>{icon}</Icon>
              {label}
            </button>
          ))}
        </nav>
      </aside>
      <section className="workspace">
        <header className="topbar">
          <div>
            <p>Production MVP</p>
            <h1>Customer → Quotation → Order → Payment</h1>
          </div>
          <div className="topbar-actions">
            <Button onClick={refresh} disabled={busy}>Refresh</Button>
            <Button onClick={logout}>Sign out</Button>
          </div>
        </header>
        {error && <div className="alert">{error}</div>}
        {busy && <div className="loading">Syncing with Supabase…</div>}
        {children}
      </section>
      <nav className="mobile-nav">
        {tabs.map(([id, label, icon]) => (
          <button key={id} className={tab === id ? "active" : ""} onClick={() => setTab(id)}>
            <Icon>{icon}</Icon>
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

function Dashboard({ data, setTab, startQuote }) {
  const totals = useMemo(() => {
    const openOrders = data.orders.filter((o) => o.status !== "delivered");
    return {
      customers: data.customers.length,
      draftQuotes: data.quotations.filter((q) => q.status === "draft").length,
      openOrders: openOrders.length,
      receivable: data.orders.reduce((sum, order) => sum + Number(order.balance_amount || 0), 0),
    };
  }, [data]);

  const recentQuotes = data.quotations.slice(0, 5);
  const recentOrders = data.orders.slice(0, 5);

  return (
    <div className="stack">
      <section className="hero">
        <div>
          <p>Velu Power Control</p>
          <h2>Run the full sales workflow from one clean dashboard.</h2>
        </div>
        <Button kind="primary" onClick={startQuote}>
          <Icon>＋</Icon> New quotation
        </Button>
      </section>

      <section className="metric-grid">
        <button onClick={() => setTab("customers")} className="metric-card">
          <span>Customers</span>
          <strong>{totals.customers}</strong>
        </button>
        <button onClick={() => setTab("quotations")} className="metric-card">
          <span>Draft quotations</span>
          <strong>{totals.draftQuotes}</strong>
        </button>
        <button onClick={() => setTab("orders")} className="metric-card">
          <span>Open orders</span>
          <strong>{totals.openOrders}</strong>
        </button>
        <button onClick={() => setTab("payments")} className="metric-card warning">
          <span>Receivable</span>
          <strong>{money(totals.receivable)}</strong>
        </button>
      </section>

      <section className="two-column">
        <Panel title="Recent quotations" action={<Button onClick={() => setTab("quotations")}>View all</Button>}>
          <RecordList
            empty="No quotations yet."
            items={recentQuotes}
            render={(quote) => (
              <>
                <div>
                  <strong>{quote.quote_no}</strong>
                  <span>{quote.subject}</span>
                </div>
                <div className="right">
                  <strong>{money(quote.grand_total)}</strong>
                  <StatusPill value={quote.status} />
                </div>
              </>
            )}
          />
        </Panel>
        <Panel title="Active orders" action={<Button onClick={() => setTab("orders")}>View all</Button>}>
          <RecordList
            empty="No active orders."
            items={recentOrders}
            render={(order) => (
              <>
                <div>
                  <strong>{order.order_no}</strong>
                  <span>{order.subject}</span>
                </div>
                <div className="right">
                  <strong>{money(order.balance_amount)}</strong>
                  <StatusPill value={order.status} />
                </div>
              </>
            )}
          />
        </Panel>
      </section>
    </div>
  );
}

function Panel({ title, action, children }) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function RecordList({ items, empty, render, onClick }) {
  if (!items.length) return <div className="empty">{empty}</div>;
  return (
    <div className="record-list">
      {items.map((item) => (
        <button key={item.id} className="record" onClick={() => onClick?.(item)}>
          {render(item)}
        </button>
      ))}
    </div>
  );
}

function CustomerForm({ initial = emptyCustomer, onSubmit, onCancel }) {
  const [form, setForm] = useState(initial);
  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });
  return (
    <form className="form-grid" onSubmit={(event) => { event.preventDefault(); onSubmit(form); }}>
      <Field label="Company name *"><input required value={form.name || ""} onChange={set("name")} /></Field>
      <Field label="Contact person"><input value={form.contact_person || ""} onChange={set("contact_person")} /></Field>
      <Field label="Phone"><input value={form.phone || ""} onChange={set("phone")} /></Field>
      <Field label="Email"><input type="email" value={form.email || ""} onChange={set("email")} /></Field>
      <Field label="GSTIN"><input value={form.gstin || ""} onChange={set("gstin")} /></Field>
      <Field label="Address"><textarea value={form.address || ""} onChange={set("address")} /></Field>
      <Field label="Notes"><textarea value={form.notes || ""} onChange={set("notes")} /></Field>
      <div className="form-actions">
        {onCancel && <Button onClick={onCancel}>Cancel</Button>}
        <Button kind="primary" type="submit">Save customer</Button>
      </div>
    </form>
  );
}

function Customers({ customers, selectCustomer, saveCustomer }) {
  const [showForm, setShowForm] = useState(false);
  return (
    <div className="stack">
      <Panel title="Customers" action={<Button kind="primary" onClick={() => setShowForm(true)}><Icon>＋</Icon> Add customer</Button>}>
        {showForm && (
          <div className="inline-editor">
            <CustomerForm onSubmit={(form) => saveCustomer(form).then(() => setShowForm(false))} onCancel={() => setShowForm(false)} />
          </div>
        )}
        <RecordList
          empty="No customers yet. Add your first customer to begin."
          items={customers}
          onClick={selectCustomer}
          render={(customer) => (
            <>
              <div>
                <strong>{customer.name}</strong>
                <span>{customer.contact_person || customer.phone || "No contact details"}</span>
              </div>
              <span>{customer.gstin || "GST not set"}</span>
            </>
          )}
        />
      </Panel>
    </div>
  );
}

function QuoteForm({ customers, quote, save, cancel }) {
  const [form, setForm] = useState(quote || emptyQuote);
  const totals = totalQuote(form.line_items);
  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });
  const setLine = (index, key, value) => {
    const line_items = form.line_items.map((line, i) => (i === index ? { ...line, [key]: value } : line));
    setForm({ ...form, line_items });
  };
  const addLine = () => setForm({ ...form, line_items: [...form.line_items, { description: "", qty: 1, rate: 0 }] });
  const removeLine = (index) => setForm({ ...form, line_items: form.line_items.filter((_, i) => i !== index) });

  return (
    <form className="stack" onSubmit={(event) => { event.preventDefault(); save(form); }}>
      <Panel title={form.id ? "Edit quotation" : "New quotation"}>
        <div className="form-grid">
          <Field label="Customer *">
            <select required value={form.customer_id || ""} onChange={set("customer_id")}>
              <option value="">Select customer</option>
              {customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
            </select>
          </Field>
          <Field label="Subject *"><input required value={form.subject || ""} onChange={set("subject")} placeholder="Starter panel quotation" /></Field>
          <Field label="Date"><input type="date" value={form.date || today()} onChange={set("date")} /></Field>
          <Field label="Valid until"><input type="date" value={form.valid_until || ""} onChange={set("valid_until")} /></Field>
          <Field label="Notes"><textarea value={form.notes || ""} onChange={set("notes")} /></Field>
        </div>
      </Panel>

      <Panel title="Line items" action={<Button onClick={addLine}>Add line</Button>}>
        <div className="line-list">
          {form.line_items.map((line, index) => (
            <div className="line-row" key={index}>
              <input className="description" placeholder="Description" value={line.description || ""} onChange={(e) => setLine(index, "description", e.target.value)} />
              <input type="number" min="0" step="1" value={line.qty || ""} onChange={(e) => setLine(index, "qty", e.target.value)} />
              <input type="number" min="0" step="0.01" value={line.rate || ""} onChange={(e) => setLine(index, "rate", e.target.value)} />
              <strong>{money(Number(line.qty || 0) * Number(line.rate || 0))}</strong>
              <Button onClick={() => removeLine(index)} disabled={form.line_items.length === 1}>Remove</Button>
            </div>
          ))}
        </div>
        <div className="totals">
          <span>Subtotal <strong>{money(totals.subtotal)}</strong></span>
          <span>GST 18% <strong>{money(totals.taxAmount)}</strong></span>
          <span>Grand total <strong>{money(totals.grandTotal)}</strong></span>
        </div>
      </Panel>
      <div className="sticky-actions">
        <Button onClick={cancel}>Cancel</Button>
        <Button kind="primary" type="submit">Save quotation</Button>
      </div>
    </form>
  );
}

function Quotations({ data, startQuote, saveQuote, sendQuote, approveQuote }) {
  const customerById = new Map(data.customers.map((customer) => [customer.id, customer]));
  const [editing, setEditing] = useState(null);
  if (editing) return <QuoteForm customers={data.customers} quote={editing === "new" ? null : editing} save={saveQuote} cancel={() => setEditing(null)} />;

  return (
    <div className="stack">
      <Panel title="Quotations" action={<Button kind="primary" onClick={() => { startQuote(); setEditing("new"); }}><Icon>＋</Icon> New quotation</Button>}>
        <RecordList
          empty="No quotations yet."
          items={data.quotations}
          render={(quote) => {
            const customer = customerById.get(quote.customer_id);
            return (
              <>
                <div>
                  <strong>{quote.quote_no}</strong>
                  <span>{customer?.name || "Unknown customer"} · {quote.subject}</span>
                </div>
                <div className="right">
                  <strong>{money(quote.grand_total)}</strong>
                  <StatusPill value={quote.status} />
                </div>
                <div className="record-actions">
                  <Button onClick={(e) => { e.stopPropagation(); setEditing(quote); }}>Edit</Button>
                  <Button onClick={(e) => { e.stopPropagation(); downloadQuotationPdf(quote, customer); }}>PDF</Button>
                  {quote.status === "draft" && <Button onClick={(e) => { e.stopPropagation(); sendQuote(quote); }}>Mark sent</Button>}
                  {quote.status !== "approved" && <Button kind="primary" onClick={(e) => { e.stopPropagation(); approveQuote(quote); }}>Approve → Order</Button>}
                </div>
              </>
            );
          }}
        />
      </Panel>
    </div>
  );
}

function Orders({ data, changeStatus, addOrderPayment }) {
  const [paymentFor, setPaymentFor] = useState(null);
  const customerById = new Map(data.customers.map((customer) => [customer.id, customer]));
  return (
    <div className="stack">
      <Panel title="Orders">
        <RecordList
          empty="No orders yet. Approve a quotation to create one."
          items={data.orders}
          render={(order) => (
            <>
              <div>
                <strong>{order.order_no}</strong>
                <span>{customerById.get(order.customer_id)?.name || "Unknown"} · {order.subject}</span>
              </div>
              <div className="right">
                <strong>{money(order.total_amount)}</strong>
                <span>Balance {money(order.balance_amount)}</span>
                <StatusPill value={order.status} />
              </div>
              <div className="record-actions">
                {order.status === "approved" && <Button onClick={(e) => { e.stopPropagation(); changeStatus(order, "in_production"); }}>Start production</Button>}
                {order.status === "in_production" && <Button onClick={(e) => { e.stopPropagation(); changeStatus(order, "delivered"); }}>Mark delivered</Button>}
                <Button kind="primary" onClick={(e) => { e.stopPropagation(); setPaymentFor(order); }}>Add payment</Button>
              </div>
            </>
          )}
        />
      </Panel>
      {paymentFor && <PaymentModal order={paymentFor} onClose={() => setPaymentFor(null)} onSave={(form) => addOrderPayment(paymentFor, form).then(() => setPaymentFor(null))} />}
    </div>
  );
}

function PaymentModal({ order, onClose, onSave }) {
  const [form, setForm] = useState({ amount: order.balance_amount || "", mode: "bank", reference: "", notes: "", payment_date: today() });
  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });
  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); onSave(form); }}>
        <div className="panel-head"><h2>Add payment</h2><Button onClick={onClose}>Close</Button></div>
        <Field label="Amount"><input required type="number" min="1" step="0.01" value={form.amount} onChange={set("amount")} /></Field>
        <Field label="Payment date"><input type="date" value={form.payment_date} onChange={set("payment_date")} /></Field>
        <Field label="Mode"><select value={form.mode} onChange={set("mode")}><option>bank</option><option>upi</option><option>cash</option><option>cheque</option></select></Field>
        <Field label="Reference"><input value={form.reference} onChange={set("reference")} /></Field>
        <Field label="Notes"><textarea value={form.notes} onChange={set("notes")} /></Field>
        <Button kind="primary" type="submit">Save payment</Button>
      </form>
    </div>
  );
}

function Payments({ data }) {
  const orderById = new Map(data.orders.map((order) => [order.id, order]));
  return (
    <Panel title="Payments">
      <RecordList
        empty="No payments recorded yet."
        items={data.payments}
        render={(payment) => {
          const order = orderById.get(payment.order_id);
          return (
            <>
              <div>
                <strong>{money(payment.amount)}</strong>
                <span>{order?.order_no || "Order"} · {payment.mode}</span>
              </div>
              <div className="right">
                <strong>{fmtDate(payment.payment_date)}</strong>
                <span>{payment.reference || "No reference"}</span>
              </div>
            </>
          );
        }}
      />
    </Panel>
  );
}

export default function App() {
  const [tab, setTab] = useState("dashboard");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [data, setData] = useState({ customers: [], quotations: [], orders: [], payments: [] });

  const refresh = useCallback(async () => {
    if (!isSupabaseConfigured || !session) return;
    setBusy(true);
    setError("");
    try {
      setData(await loadMvpData());
    } catch (err) {
      setError(err.message || "Could not load Supabase data.");
    } finally {
      setBusy(false);
    }
  }, [session]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    getCurrentSession()
      .then((nextSession) => {
        setSession(nextSession);
        setAuthReady(true);
      })
      .catch((err) => {
        setError(err.message || "Could not check login.");
        setAuthReady(true);
      });
    const { data: subscription } = onAuthChange((nextSession) => {
      setSession(nextSession);
      setAuthReady(true);
    });
    return () => subscription.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session) refresh();
  }, [session, refresh]);

  if (!isSupabaseConfigured) return <SetupScreen />;
  if (!authReady) return <main className="setup"><div className="loading">Checking login…</div></main>;

  const login = async (form) => {
    setBusy(true);
    setError("");
    try {
      const nextSession = await signInWithEmail(form.email, form.password);
      setSession(nextSession);
    } catch (err) {
      setError(err.message || "Could not sign in.");
    } finally {
      setBusy(false);
    }
  };

  const logout = () => run(async () => {
    await signOut();
    setSession(null);
    setData({ customers: [], quotations: [], orders: [], payments: [] });
  });

  if (!session) return <AuthScreen onLogin={login} busy={busy} error={error} />;

  const run = async (action) => {
    setBusy(true);
    setError("");
    try {
      await action();
      await refresh();
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  const saveCustomer = (form) => run(() => upsertCustomer(form));
  const saveQuote = (form) => run(() => saveQuotation(form, data.quotations.length).then(() => setTab("quotations")));
  const sendQuote = (quote) => run(() => markQuotationSent(quote.id));
  const approveQuote = (quote) => run(() => approveQuotation(quote, data.orders.length).then(() => setTab("orders")));
  const changeStatus = (order, status) => run(() => updateOrderStatus(order, status));
  const addOrderPayment = (order, form) => run(() => addPayment(order, form));

  let content;
  if (tab === "dashboard") content = <Dashboard data={data} setTab={setTab} startQuote={() => setTab("quotations")} />;
  if (tab === "customers") content = <Customers customers={data.customers} selectCustomer={() => {}} saveCustomer={saveCustomer} />;
  if (tab === "quotations") content = <Quotations data={data} startQuote={() => {}} saveQuote={saveQuote} sendQuote={sendQuote} approveQuote={approveQuote} />;
  if (tab === "orders") content = <Orders data={data} changeStatus={changeStatus} addOrderPayment={addOrderPayment} />;
  if (tab === "payments") content = <Payments data={data} />;

  return (
    <Shell tab={tab} setTab={setTab} busy={busy} error={error} refresh={refresh} logout={logout}>
      {content}
    </Shell>
  );
}
