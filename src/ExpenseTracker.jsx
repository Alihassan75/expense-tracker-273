import { useState, useEffect, useMemo } from "react";

const CATEGORIES = {
  expense: ["Food", "Transport", "Rent", "Bills", "Shopping", "Health", "Entertainment", "Education", "Other"],
  income: ["Salary", "Freelance", "Business", "Gift", "Other"],
};
const CAT_COLORS = ["#0369a1","#0d9488","#7c3aed","#dc2626","#d97706","#4f46e5","#65a30d","#be185d","#64748b"];
const KEY = "expense-tracker-v1";
const today = () => new Date().toISOString().slice(0, 10);
const monthOf = (d) => d.slice(0, 7);
const fmt = (n) => "Rs " + Number(n).toLocaleString("en-PK", { maximumFractionDigits: 2 });
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const emptyForm = { type: "expense", title: "", amount: "", category: "Food", date: today(), note: "" };

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {}
  return { items: [], budget: 0, dark: false };
}

export default function ExpenseTracker() {
  const [state, setState] = useState(load);
  const { items, budget, dark } = state;
  const [month, setMonth] = useState(monthOf(today()));
  const [form, setForm] = useState(emptyForm);
  const [editId, setEditId] = useState(null);
  const [errors, setErrors] = useState({});
  const [q, setQ] = useState("");
  const [fType, setFType] = useState("all");
  const [fCat, setFCat] = useState("all");
  const [sort, setSort] = useState("date-desc");
  const [confirmId, setConfirmId] = useState(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [toast, setToast] = useState("");

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }, [state]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  const patch = (p) => setState((s) => ({ ...s, ...p }));

  const monthItems = useMemo(() => items.filter((i) => monthOf(i.date) === month), [items, month]);
  const income = monthItems.filter((i) => i.type === "income").reduce((a, b) => a + b.amount, 0);
  const spent = monthItems.filter((i) => i.type === "expense").reduce((a, b) => a + b.amount, 0);
  const balance = income - spent;
  const pct = budget > 0 ? Math.min(100, (spent / budget) * 100) : 0;
  const overBudget = budget > 0 && spent > budget;

  const byCategory = useMemo(() => {
    const m = {};
    monthItems.filter((i) => i.type === "expense").forEach((i) => (m[i.category] = (m[i.category] || 0) + i.amount));
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [monthItems]);

  const trend = useMemo(() => {
    const [y, m] = month.split("-").map(Number);
    return Array.from({ length: 6 }, (_, k) => {
      const d = new Date(y, m - 1 - (5 - k), 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const total = items.filter((i) => i.type === "expense" && monthOf(i.date) === key).reduce((a, b) => a + b.amount, 0);
      return { key, label: d.toLocaleString("en", { month: "short" }), total };
    });
  }, [items, month]);
  const trendMax = Math.max(1, ...trend.map((t) => t.total));

  const list = useMemo(() => {
    let r = monthItems.filter(
      (i) =>
        (fType === "all" || i.type === fType) &&
        (fCat === "all" || i.category === fCat) &&
        (i.title + " " + i.note + " " + i.category).toLowerCase().includes(q.toLowerCase())
    );
    const [k, dir] = sort.split("-");
    r = [...r].sort((a, b) => {
      const c = k === "amount" ? a.amount - b.amount : a.date.localeCompare(b.date);
      return dir === "asc" ? c : -c;
    });
    return r;
  }, [monthItems, q, fType, fCat, sort]);

  const setF = (k, v) => setForm((f) => ({ ...f, [k]: v, ...(k === "type" ? { category: CATEGORIES[v][0] } : {}) }));

  function submit(e) {
    e.preventDefault();
    const err = {};
    if (!form.title.trim()) err.title = "Enter a title";
    const amt = parseFloat(form.amount);
    if (!(amt > 0)) err.amount = "Enter an amount above 0";
    if (!form.date) err.date = "Pick a date";
    setErrors(err);
    if (Object.keys(err).length) return;
    const entry = { ...form, title: form.title.trim(), amount: amt, id: editId || uid() };
    patch({ items: editId ? items.map((i) => (i.id === editId ? entry : i)) : [entry, ...items] });
    setToast(editId ? "Transaction updated" : "Transaction added");
    setMonth(monthOf(entry.date));
    setForm(emptyForm);
    setEditId(null);
  }

  function startEdit(i) {
    setForm({ ...i, amount: String(i.amount) });
    setEditId(i.id);
    setErrors({});
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function remove(id) {
    patch({ items: items.filter((i) => i.id !== id) });
    setConfirmId(null);
    setToast("Transaction deleted");
  }

  function exportCSV() {
    const rows = [["Date", "Type", "Category", "Title", "Amount", "Note"], ...list.map((i) => [i.date, i.type, i.category, i.title, i.amount, i.note])];
    const csv = rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `expenses-${month}.csv`;
    a.click();
    setToast("CSV downloaded");
  }

  const monthLabel = new Date(month + "-01").toLocaleString("en", { month: "long", year: "numeric" });
  const shift = (n) => {
    const [y, m] = month.split("-").map(Number);
    const d = new Date(y, m - 1 + n, 1);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };

  return (
    <div className={"et " + (dark ? "dark" : "")}>
      <style>{css}</style>
      <header className="top">
        <div>
          <h1>Ledger</h1>
          <p className="sub">Track what comes in and what goes out.</p>
        </div>
        <div className="top-actions">
          <div className="monthnav">
            <button aria-label="Previous month" onClick={() => shift(-1)}>‹</button>
            <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} aria-label="Month" />
            <button aria-label="Next month" onClick={() => shift(1)}>›</button>
          </div>
          <button className="ghost" onClick={() => patch({ dark: !dark })}>{dark ? "Light mode" : "Dark mode"}</button>
        </div>
      </header>

      <section className="balance">
        <div>
          <span className="lbl">Balance for {monthLabel}</span>
          <div className={"big " + (balance < 0 ? "neg" : "")}>{balance < 0 ? "−" : ""}{fmt(Math.abs(balance))}</div>
        </div>
        <div className="pair">
          <div><span className="lbl">Income</span><b className="pos">{fmt(income)}</b></div>
          <div><span className="lbl">Spent</span><b className="neg">{fmt(spent)}</b></div>
          <div><span className="lbl">Entries</span><b>{monthItems.length}</b></div>
        </div>
      </section>

      <div className="grid">
        <form className="card" onSubmit={submit} noValidate>
          <h2>{editId ? "Edit transaction" : "Add transaction"}</h2>
          <div className="seg">
            {["expense", "income"].map((t) => (
              <button type="button" key={t} className={form.type === t ? "on " + t : ""} onClick={() => setF("type", t)}>
                {t === "expense" ? "Expense" : "Income"}
              </button>
            ))}
          </div>
          <label>Title
            <input value={form.title} onChange={(e) => setF("title", e.target.value)} placeholder="e.g. Groceries" />
            {errors.title && <em>{errors.title}</em>}
          </label>
          <div className="row">
            <label>Amount (Rs)
              <input type="number" min="0" step="0.01" value={form.amount} onChange={(e) => setF("amount", e.target.value)} placeholder="0.00" />
              {errors.amount && <em>{errors.amount}</em>}
            </label>
            <label>Date
              <input type="date" value={form.date} onChange={(e) => setF("date", e.target.value)} />
              {errors.date && <em>{errors.date}</em>}
            </label>
          </div>
          <label>Category
            <select value={form.category} onChange={(e) => setF("category", e.target.value)}>
              {CATEGORIES[form.type].map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label>Note (optional)
            <input value={form.note} onChange={(e) => setF("note", e.target.value)} placeholder="Anything to remember" />
          </label>
          <div className="row">
            <button className="primary" type="submit">{editId ? "Save changes" : "Add transaction"}</button>
            {editId && <button type="button" className="ghost" onClick={() => { setEditId(null); setForm(emptyForm); setErrors({}); }}>Cancel</button>}
          </div>
        </form>

        <div className="stack">
          <div className="card">
            <h2>Monthly budget</h2>
            <label>Spending limit (Rs)
              <input type="number" min="0" value={budget || ""} onChange={(e) => patch({ budget: Math.max(0, parseFloat(e.target.value) || 0) })} placeholder="Set a limit, e.g. 50000" />
            </label>
            {budget > 0 ? (
              <>
                <div className="bar"><i style={{ width: pct + "%", background: overBudget ? "var(--neg)" : pct > 80 ? "#d97706" : "var(--accent)" }} /></div>
                <p className={"hint " + (overBudget ? "neg" : "")}>
                  {overBudget ? `Over budget by ${fmt(spent - budget)}` : `${fmt(budget - spent)} left · ${pct.toFixed(0)}% used`}
                </p>
              </>
            ) : <p className="hint">Set a limit to see how much you have left this month.</p>}
          </div>

          <div className="card">
            <h2>Where the money went</h2>
            {byCategory.length === 0 ? <p className="hint">No expenses in {monthLabel} yet.</p> : byCategory.map(([c, v], k) => (
              <div className="cat" key={c}>
                <div className="cat-h"><span><s style={{ background: CAT_COLORS[k % 9] }} />{c}</span><b>{fmt(v)} <small>{((v / spent) * 100).toFixed(0)}%</small></b></div>
                <div className="bar thin"><i style={{ width: (v / byCategory[0][1]) * 100 + "%", background: CAT_COLORS[k % 9] }} /></div>
              </div>
            ))}
          </div>

          <div className="card">
            <h2>Last 6 months of spending</h2>
            <div className="trend">
              {trend.map((t) => (
                <button key={t.key} className={t.key === month ? "cur" : ""} onClick={() => setMonth(t.key)} title={fmt(t.total)}>
                  <i style={{ height: Math.max(3, (t.total / trendMax) * 100) + "%" }} />
                  <span>{t.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <section className="card">
        <div className="list-head">
          <h2>Transactions</h2>
          <div className="top-actions">
            <button className="ghost" onClick={exportCSV} disabled={!list.length}>Export CSV</button>
            {confirmClear ? (
              <>
                <button className="danger" onClick={() => { patch({ items: [] }); setConfirmClear(false); setToast("All data cleared"); }}>Yes, delete everything</button>
                <button className="ghost" onClick={() => setConfirmClear(false)}>Keep</button>
              </>
            ) : <button className="ghost" onClick={() => setConfirmClear(true)} disabled={!items.length}>Clear all</button>}
          </div>
        </div>
        <div className="filters">
          <input placeholder="Search title, note or category" value={q} onChange={(e) => setQ(e.target.value)} />
          <select value={fType} onChange={(e) => setFType(e.target.value)} aria-label="Type">
            <option value="all">All types</option><option value="expense">Expenses</option><option value="income">Income</option>
          </select>
          <select value={fCat} onChange={(e) => setFCat(e.target.value)} aria-label="Category">
            <option value="all">All categories</option>
            {[...new Set([...CATEGORIES.expense, ...CATEGORIES.income])].map((c) => <option key={c}>{c}</option>)}
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
            <option value="date-desc">Newest first</option><option value="date-asc">Oldest first</option>
            <option value="amount-desc">Highest amount</option><option value="amount-asc">Lowest amount</option>
          </select>
        </div>
        {list.length === 0 ? (
          <p className="empty">{items.length ? "Nothing matches these filters for this month." : "No transactions yet. Add your first one using the form."}</p>
        ) : (
          <ul className="tx">
            {list.map((i) => (
              <li key={i.id}>
                <div className="tx-main">
                  <b>{i.title}</b>
                  <span>{i.category} · {new Date(i.date).toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" })}{i.note ? " · " + i.note : ""}</span>
                </div>
                <b className={i.type === "income" ? "pos" : "neg"}>{i.type === "income" ? "+" : "−"}{fmt(i.amount)}</b>
                <div className="tx-act">
                  {confirmId === i.id ? (
                    <>
                      <button className="danger" onClick={() => remove(i.id)}>Delete</button>
                      <button className="ghost" onClick={() => setConfirmId(null)}>Keep</button>
                    </>
                  ) : (
                    <>
                      <button className="ghost" onClick={() => startEdit(i)}>Edit</button>
                      <button className="ghost" onClick={() => setConfirmId(i.id)}>Delete</button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

const css = `
.et{--bg:#ebf3f9;--card:#fff;--ink:#0c2233;--mute:#53697a;--line:#d3e2ee;--accent:#0369a1;--pos:#0f766e;--neg:#dc2626;
  min-height:100vh;background:var(--bg);color:var(--ink);font-family:system-ui,-apple-system,"Segoe UI",sans-serif;padding:24px clamp(14px,4vw,40px);max-width:1180px;margin:0 auto;box-sizing:border-box}
.et.dark{--bg:#08141d;--card:#0e2230;--ink:#e2f0f9;--mute:#8aa8bc;--line:#1d3a4e;--accent:#38bdf8;--pos:#2dd4bf;--neg:#fb7185}
.et *{box-sizing:border-box}
.et h1{font-family:Georgia,"Times New Roman",serif;font-size:2rem;margin:0;letter-spacing:-.02em}
.et h2{font-size:1rem;margin:0 0 14px}
.sub{margin:2px 0 0;color:var(--mute)}
.top{display:flex;flex-wrap:wrap;gap:14px;justify-content:space-between;align-items:center;margin-bottom:20px}
.top-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.monthnav{display:flex;border:1px solid var(--line);border-radius:8px;background:var(--card);overflow:hidden}
.monthnav button{border:0;background:none;color:var(--ink);padding:0 12px;font-size:1.2rem;cursor:pointer}
.monthnav input{border:0;background:none;color:var(--ink);padding:8px;font:inherit}
.balance{display:flex;flex-wrap:wrap;gap:20px;justify-content:space-between;align-items:flex-end;background:var(--ink);color:var(--bg);border-radius:14px;padding:24px 28px;margin-bottom:18px}
.dark .balance{background:#123a54;color:#e6eef2}
.balance .lbl{display:block;font-size:.85rem;opacity:.7;margin-bottom:4px}
.big{font-family:Georgia,serif;font-size:clamp(2rem,6vw,3.2rem);line-height:1}
.balance .pos{color:#5eead4}.balance .neg,.big.neg{color:#fda4af}
.pair{display:flex;gap:32px;flex-wrap:wrap}.pair b{font-size:1.15rem}
.grid{display:grid;grid-template-columns:minmax(0,380px) minmax(0,1fr);gap:18px;margin-bottom:18px;align-items:start}
@media(max-width:820px){.grid{grid-template-columns:1fr}}
.stack{display:grid;gap:18px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:20px}
.et label{display:block;font-size:.85rem;color:var(--mute);margin-bottom:12px;flex:1}
.et input,.et select{display:block;width:100%;margin-top:5px;padding:9px 10px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--ink);font:inherit}
.et input:focus,.et select:focus,.et button:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.et em{display:block;color:var(--neg);font-size:.8rem;margin-top:4px;font-style:normal}
.row{display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap}
.seg{display:grid;grid-template-columns:1fr 1fr;gap:4px;background:var(--bg);padding:4px;border-radius:9px;margin-bottom:14px}
.seg button{border:0;background:none;padding:8px;border-radius:6px;color:var(--mute);cursor:pointer;font:inherit}
.seg button.on{background:var(--card);color:var(--ink);font-weight:600;box-shadow:0 0 0 1px var(--line)}
.seg button.on.expense{color:var(--neg)}.seg button.on.income{color:var(--pos)}
.et button{font:inherit;cursor:pointer}
.primary{background:var(--accent);color:#fff;border:0;padding:10px 16px;border-radius:8px;font-weight:600}
.dark .primary{color:#042233}
.ghost{background:none;border:1px solid var(--line);color:var(--ink);padding:7px 12px;border-radius:8px}
.danger{background:var(--neg);color:#fff;border:0;padding:7px 12px;border-radius:8px}
.et button:disabled{opacity:.4;cursor:not-allowed}
.pos{color:var(--pos)}.neg{color:var(--neg)}
.bar{height:10px;background:var(--bg);border-radius:99px;overflow:hidden}.bar.thin{height:6px}
.bar i{display:block;height:100%;border-radius:99px;transition:width .3s}
.hint{color:var(--mute);font-size:.88rem;margin:10px 0 0}
.cat{margin-bottom:12px}.cat-h{display:flex;justify-content:space-between;font-size:.9rem;margin-bottom:5px;gap:8px}
.cat-h s{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:8px}
.cat-h small{color:var(--mute);font-weight:400}
.trend{display:flex;gap:10px;height:130px;align-items:flex-end}
.trend button{flex:1;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:6px;background:none;border:0;color:var(--mute);font-size:.8rem}
.trend i{width:100%;background:var(--line);border-radius:5px 5px 0 0}
.trend .cur i{background:var(--accent)}.trend .cur{color:var(--ink);font-weight:600}
.list-head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:14px}.list-head h2{margin:0}
.filters{display:grid;grid-template-columns:2fr 1fr 1fr 1fr;gap:8px;margin-bottom:10px}
@media(max-width:700px){.filters{grid-template-columns:1fr 1fr}.filters input{grid-column:1/-1}}
.tx{list-style:none;margin:0;padding:0}
.tx li{display:grid;grid-template-columns:1fr auto auto;gap:14px;align-items:center;padding:12px 0;border-top:1px solid var(--line)}
@media(max-width:600px){.tx li{grid-template-columns:1fr auto}.tx-act{grid-column:1/-1}}
.tx-main{display:flex;flex-direction:column;min-width:0}.tx-main span{color:var(--mute);font-size:.85rem;overflow:hidden;text-overflow:ellipsis}
.tx-act{display:flex;gap:6px}
.empty{color:var(--mute);text-align:center;padding:28px 0;margin:0}
.toast{position:fixed;bottom:22px;left:50%;transform:translateX(-50%);background:var(--ink);color:var(--bg);padding:10px 18px;border-radius:99px;font-size:.9rem;box-shadow:0 6px 20px rgba(0,0,0,.25)}
@media(prefers-reduced-motion:reduce){.bar i{transition:none}}
`;
