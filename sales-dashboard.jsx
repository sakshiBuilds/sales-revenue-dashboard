import React, { useState, useMemo, useCallback, useRef } from "react";
import Papa from "papaparse";
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import {
  Upload, TrendingUp, TrendingDown, Package, DollarSign,
  ShoppingCart, RotateCcw, ArrowUpDown, X, ChevronDown,
} from "lucide-react";

// ---------- design tokens ----------
const COL = {
  bg: "#0B0E14",
  panel: "#12161F",
  panel2: "#171C27",
  border: "#232838",
  borderSoft: "#1B202C",
  text: "#E8EAED",
  muted: "#8B93A8",
  faint: "#565E73",
  gold: "#D4A24C",
  goldSoft: "#8A6C33",
  teal: "#4C9A8C",
  blue: "#5B7C99",
  plum: "#8B6E9C",
  gray: "#6B7280",
  red: "#BE5B4C",
};
const CATCOLORS = [COL.gold, COL.teal, COL.blue, COL.plum, COL.gray, COL.red];

// ---------- sample data generator ----------
function genSample() {
  const products = [
    { name: "Aurora Desk Lamp", category: "Home", price: 42 },
    { name: "Nimbus Backpack", category: "Accessories", price: 68 },
    { name: "Kestrel Headphones", category: "Electronics", price: 129 },
    { name: "Solace Water Bottle", category: "Home", price: 24 },
    { name: "Vantage Keyboard", category: "Electronics", price: 89 },
    { name: "Drift Sneakers", category: "Apparel", price: 76 },
    { name: "Ember Jacket", category: "Apparel", price: 145 },
    { name: "Halo Smartwatch", category: "Electronics", price: 199 },
    { name: "Juno Tote Bag", category: "Accessories", price: 38 },
    { name: "Ridge Sunglasses", category: "Accessories", price: 54 },
  ];
  const regions = ["North", "South", "East", "West"];
  const rows = [];
  const now = new Date(2026, 5, 30);
  for (let m = 11; m >= 0; m--) {
    const d = new Date(now.getFullYear(), now.getMonth() - m, 1);
    const seasonal = 1 + 0.35 * Math.sin((d.getMonth() / 12) * Math.PI * 2 + 1.2);
    products.forEach((p, pi) => {
      regions.forEach((r, ri) => {
        const base = (8 + pi * 1.7) * seasonal * (0.7 + Math.random() * 0.6);
        const units = Math.max(1, Math.round(base * (0.6 + Math.random() * 0.8)));
        const jitteredPrice = p.price * (0.95 + Math.random() * 0.1);
        const day = 1 + Math.floor(Math.random() * 27);
        rows.push({
          date: new Date(d.getFullYear(), d.getMonth(), day).toISOString().slice(0, 10),
          product: p.name,
          category: p.category,
          region: r,
          units,
          revenue: Math.round(units * jitteredPrice * 100) / 100,
        });
      });
    });
  }
  return rows;
}

// ---------- helpers ----------
const money = (n) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n || 0);
const compact = (n) =>
  new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n || 0);
const monthLabel = (key) => {
  const [y, m] = key.split("-");
  return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString("en-US", { month: "short", year: "2-digit" });
};

function findKey(row, candidates) {
  const keys = Object.keys(row);
  for (const c of candidates) {
    const hit = keys.find((k) => k.trim().toLowerCase() === c);
    if (hit) return hit;
  }
  return null;
}

function normalizeCSV(parsed) {
  if (!parsed.length) return [];
  const sample = parsed[0];
  const dateKey = findKey(sample, ["date", "order_date", "orderdate", "sale_date", "day"]);
  const productKey = findKey(sample, ["product", "item", "product_name", "sku"]);
  const categoryKey = findKey(sample, ["category", "product_category", "type"]);
  const regionKey = findKey(sample, ["region", "location", "market", "territory"]);
  const revenueKey = findKey(sample, ["revenue", "sales", "amount", "total", "total_sales", "price_total"]);
  const unitsKey = findKey(sample, ["units", "quantity", "qty", "units_sold"]);

  return parsed
    .map((r) => {
      const d = dateKey ? new Date(r[dateKey]) : null;
      const revenue = revenueKey ? parseFloat(String(r[revenueKey]).replace(/[^0-9.-]/g, "")) : NaN;
      const units = unitsKey ? parseFloat(String(r[unitsKey]).replace(/[^0-9.-]/g, "")) : 1;
      if (!d || isNaN(d.getTime()) || isNaN(revenue)) return null;
      return {
        date: d.toISOString().slice(0, 10),
        product: productKey ? String(r[productKey]) : "Unspecified",
        category: categoryKey ? String(r[categoryKey]) : "Uncategorized",
        region: regionKey ? String(r[regionKey]) : "Unspecified",
        units: isNaN(units) ? 1 : units,
        revenue,
      };
    })
    .filter(Boolean);
}

// ---------- small UI atoms ----------
function Select({ label, value, options, onChange }) {
  return (
    <label className="sd-select">
      <span>{label}</span>
      <div className="sd-select-box">
        <select value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="__ALL__">All</option>
          {options.map((o) => (
            <option key={o} value={o}>{o}</option>
          ))}
        </select>
        <ChevronDown size={13} strokeWidth={2} />
      </div>
    </label>
  );
}

function KPICard({ icon: Icon, label, value, delta, deltaGood, accent }) {
  const up = delta >= 0;
  const good = deltaGood === undefined ? up : deltaGood;
  return (
    <div className="sd-kpi">
      <div className="sd-kpi-top">
        <span className="sd-kpi-label">{label}</span>
        <Icon size={15} strokeWidth={1.75} color={accent} />
      </div>
      <div className="sd-kpi-value">{value}</div>
      {delta !== undefined && isFinite(delta) && (
        <div className={"sd-kpi-delta " + (good ? "up" : "down")}>
          {up ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
          <span>{Math.abs(delta).toFixed(1)}% vs prior period</span>
        </div>
      )}
    </div>
  );
}

const TooltipBox = ({ active, payload, label, fmt }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="sd-tooltip">
      {label && <div className="sd-tooltip-label">{label}</div>}
      {payload.map((p, i) => (
        <div key={i} className="sd-tooltip-row">
          <span style={{ background: p.color || p.fill }} />
          {p.name}: <b>{fmt ? fmt(p.value) : p.value}</b>
        </div>
      ))}
    </div>
  );
};

// ---------- main ----------
export default function SalesDashboard() {
  const [data, setData] = useState(() => genSample());
  const [source, setSource] = useState("sample");
  const [category, setCategory] = useState("__ALL__");
  const [region, setRegion] = useState("__ALL__");
  const [monthFilter, setMonthFilter] = useState("__ALL__");
  const [sortKey, setSortKey] = useState("revenue");
  const [sortDir, setSortDir] = useState("desc");
  const [error, setError] = useState(null);
  const fileRef = useRef(null);

  const categories = useMemo(() => [...new Set(data.map((d) => d.category))].sort(), [data]);
  const regions = useMemo(() => [...new Set(data.map((d) => d.region))].sort(), [data]);
  const months = useMemo(() => {
    const keys = new Set(data.map((d) => d.date.slice(0, 7)));
    return [...keys].sort();
  }, [data]);

  const handleFile = useCallback((file) => {
    if (!file) return;
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (res) => {
        const rows = normalizeCSV(res.data);
        if (!rows.length) {
          setError("No usable rows found. Check that your file has date, product, and revenue columns.");
          return;
        }
        setError(null);
        setData(rows);
        setSource(file.name);
        setCategory("__ALL__");
        setRegion("__ALL__");
        setMonthFilter("__ALL__");
      },
      error: () => setError("Could not parse this file. Please upload a valid CSV."),
    });
  }, []);

  const filtered = useMemo(() => {
    return data.filter(
      (d) =>
        (category === "__ALL__" || d.category === category) &&
        (region === "__ALL__" || d.region === region) &&
        (monthFilter === "__ALL__" || d.date.slice(0, 7) === monthFilter)
    );
  }, [data, category, region, monthFilter]);

  // trend series (always full month range so chart shape stays legible)
  const trend = useMemo(() => {
    const map = {};
    filtered.forEach((d) => {
      const k = d.date.slice(0, 7);
      map[k] = map[k] || { key: k, revenue: 0, units: 0 };
      map[k].revenue += d.revenue;
      map[k].units += d.units;
    });
    return Object.values(map)
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((r) => ({ ...r, label: monthLabel(r.key) }));
  }, [filtered]);

  const kpis = useMemo(() => {
    const totalRevenue = filtered.reduce((s, d) => s + d.revenue, 0);
    const totalUnits = filtered.reduce((s, d) => s + d.units, 0);
    const orders = filtered.length;
    const aov = orders ? totalRevenue / orders : 0;
    const half = Math.floor(trend.length / 2);
    const prior = trend.slice(0, half).reduce((s, t) => s + t.revenue, 0);
    const recent = trend.slice(half).reduce((s, t) => s + t.revenue, 0);
    const delta = prior ? ((recent - prior) / prior) * 100 : NaN;
    return { totalRevenue, totalUnits, orders, aov, delta };
  }, [filtered, trend]);

  const topProducts = useMemo(() => {
    const map = {};
    filtered.forEach((d) => {
      map[d.product] = (map[d.product] || 0) + d.revenue;
    });
    return Object.entries(map)
      .map(([product, revenue]) => ({ product, revenue }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8);
  }, [filtered]);

  const byCategory = useMemo(() => {
    const map = {};
    filtered.forEach((d) => {
      map[d.category] = (map[d.category] || 0) + d.revenue;
    });
    return Object.entries(map)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [filtered]);

  const byRegion = useMemo(() => {
    const map = {};
    filtered.forEach((d) => {
      map[d.region] = (map[d.region] || 0) + d.revenue;
    });
    return Object.entries(map)
      .map(([region, revenue]) => ({ region, revenue }))
      .sort((a, b) => b.revenue - a.revenue);
  }, [filtered]);

  // ticker: top 3 movers by revenue share within current filter
  const ticker = useMemo(() => {
    const totalRev = topProducts.reduce((s, p) => s + p.revenue, 0) || 1;
    return topProducts.slice(0, 6).map((p, i) => ({
      ...p,
      share: (p.revenue / totalRev) * 100,
      rank: i + 1,
    }));
  }, [topProducts]);

  const sortedRows = useMemo(() => {
    const rows = [...filtered];
    rows.sort((a, b) => {
      let av = a[sortKey], bv = b[sortKey];
      if (sortKey === "date") { av = a.date; bv = b.date; }
      if (typeof av === "string") {
        return sortDir === "asc" ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      return sortDir === "asc" ? av - bv : bv - av;
    });
    return rows.slice(0, 60);
  }, [filtered, sortKey, sortDir]);

  const toggleSort = (key) => {
    if (sortKey === key) setSortDir(sortDir === "asc" ? "desc" : "asc");
    else { setSortKey(key); setSortDir("desc"); }
  };

  const resetFilters = () => {
    setCategory("__ALL__"); setRegion("__ALL__"); setMonthFilter("__ALL__");
  };
  const filtersActive = category !== "__ALL__" || region !== "__ALL__" || monthFilter !== "__ALL__";

  return (
    <div className="sd-root">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500;600&display=swap');

        .sd-root {
          background: ${COL.bg};
          color: ${COL.text};
          font-family: 'Inter', sans-serif;
          min-height: 100vh;
          padding: 28px 20px 60px;
          box-sizing: border-box;
        }
        .sd-root * { box-sizing: border-box; }
        .sd-container { max-width: 1180px; margin: 0 auto; }

        .sd-header { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; flex-wrap: wrap; margin-bottom: 18px; }
        .sd-eyebrow { font-family: 'IBM Plex Mono', monospace; font-size: 11px; letter-spacing: 0.14em; color: ${COL.gold}; text-transform: uppercase; margin: 0 0 6px; }
        .sd-title { font-family: 'Space Grotesk', sans-serif; font-size: 28px; font-weight: 700; margin: 0; letter-spacing: -0.01em; }
        .sd-sub { color: ${COL.muted}; font-size: 13px; margin-top: 4px; }

        .sd-import { display: flex; gap: 8px; align-items: center; }
        .sd-btn {
          display: inline-flex; align-items: center; gap: 6px;
          background: ${COL.panel2}; border: 1px solid ${COL.border}; color: ${COL.text};
          font-family: 'Inter', sans-serif; font-size: 12.5px; font-weight: 500;
          padding: 9px 14px; border-radius: 7px; cursor: pointer; transition: border-color .15s ease, background .15s ease;
        }
        .sd-btn:hover { border-color: ${COL.goldSoft}; background: #1B2130; }
        .sd-btn.primary { background: ${COL.gold}; color: #17130A; border-color: ${COL.gold}; font-weight: 600; }
        .sd-btn.primary:hover { filter: brightness(1.06); }
        .sd-source { font-family: 'IBM Plex Mono', monospace; font-size: 11px; color: ${COL.faint}; margin-top: 3px; }

        /* ticker */
        .sd-ticker-wrap {
          border-top: 1px solid ${COL.borderSoft}; border-bottom: 1px solid ${COL.borderSoft};
          overflow: hidden; margin: 16px 0 22px; background: ${COL.panel}; border-radius: 8px;
        }
        .sd-ticker { display: flex; gap: 36px; padding: 9px 20px; white-space: nowrap; animation: sd-scroll 26s linear infinite; width: max-content; }
        .sd-ticker:hover { animation-play-state: paused; }
        @keyframes sd-scroll { from { transform: translateX(0); } to { transform: translateX(-50%); } }
        .sd-ticker-item { font-family: 'IBM Plex Mono', monospace; font-size: 12px; display: flex; gap: 8px; align-items: center; color: ${COL.muted}; }
        .sd-ticker-item b { color: ${COL.text}; font-weight: 600; }
        .sd-ticker-rank { color: ${COL.faint}; }
        .sd-ticker-share { color: ${COL.gold}; }
        @media (prefers-reduced-motion: reduce) { .sd-ticker { animation: none; overflow-x: auto; } }

        .sd-filters { display: flex; gap: 14px; align-items: flex-end; flex-wrap: wrap; margin-bottom: 20px; padding: 14px 16px; background: ${COL.panel}; border: 1px solid ${COL.borderSoft}; border-radius: 10px; }
        .sd-select { display: flex; flex-direction: column; gap: 5px; font-size: 11px; color: ${COL.muted}; letter-spacing: .02em; }
        .sd-select-box { display: flex; align-items: center; gap: 6px; background: ${COL.panel2}; border: 1px solid ${COL.border}; border-radius: 6px; padding: 7px 9px; color: ${COL.faint}; }
        .sd-select-box select { background: transparent; border: none; color: ${COL.text}; font-family: 'Inter'; font-size: 13px; outline: none; min-width: 118px; }
        .sd-select-box select option { background: ${COL.panel2}; }
        .sd-reset { display: flex; align-items: center; gap: 6px; color: ${COL.gold}; font-size: 12.5px; background: none; border: none; cursor: pointer; font-family: 'Inter'; padding: 8px 4px; }
        .sd-reset:disabled { color: ${COL.faint}; cursor: default; }
        .sd-count { margin-left: auto; font-family: 'IBM Plex Mono', monospace; font-size: 11.5px; color: ${COL.faint}; align-self: center; }

        .sd-kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 18px; }
        .sd-kpi { background: ${COL.panel}; border: 1px solid ${COL.borderSoft}; border-radius: 10px; padding: 16px 16px 14px; }
        .sd-kpi-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
        .sd-kpi-label { font-size: 11.5px; color: ${COL.muted}; letter-spacing: .03em; text-transform: uppercase; }
        .sd-kpi-value { font-family: 'Space Grotesk', sans-serif; font-size: 25px; font-weight: 700; }
        .sd-kpi-delta { display: flex; align-items: center; gap: 5px; font-size: 11.5px; margin-top: 8px; font-family: 'IBM Plex Mono', monospace; }
        .sd-kpi-delta.up { color: ${COL.teal}; }
        .sd-kpi-delta.down { color: ${COL.red}; }

        .sd-grid { display: grid; grid-template-columns: 2fr 1fr; gap: 14px; margin-bottom: 14px; }
        .sd-grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 14px; }
        .sd-panel { background: ${COL.panel}; border: 1px solid ${COL.borderSoft}; border-radius: 10px; padding: 18px 18px 8px; }
        .sd-panel-title { font-family: 'Space Grotesk', sans-serif; font-size: 14.5px; font-weight: 600; margin: 0 0 2px; }
        .sd-panel-sub { font-size: 11.5px; color: ${COL.faint}; margin-bottom: 10px; }

        .sd-tooltip { background: #0E121A; border: 1px solid ${COL.border}; border-radius: 6px; padding: 8px 10px; font-size: 12px; font-family: 'IBM Plex Mono', monospace; }
        .sd-tooltip-label { color: ${COL.muted}; margin-bottom: 4px; }
        .sd-tooltip-row { display: flex; align-items: center; gap: 6px; color: ${COL.text}; }
        .sd-tooltip-row span { width: 8px; height: 8px; border-radius: 2px; display: inline-block; }

        .sd-table-wrap { background: ${COL.panel}; border: 1px solid ${COL.borderSoft}; border-radius: 10px; overflow: hidden; }
        table.sd-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
        .sd-table thead th { text-align: left; padding: 10px 14px; font-size: 11px; text-transform: uppercase; letter-spacing: .03em; color: ${COL.muted}; border-bottom: 1px solid ${COL.borderSoft}; cursor: pointer; user-select: none; white-space: nowrap; }
        .sd-table thead th:hover { color: ${COL.gold}; }
        .sd-th-inner { display: inline-flex; align-items: center; gap: 4px; }
        .sd-table tbody td { padding: 9px 14px; border-bottom: 1px solid #171B26; color: ${COL.text}; font-family: 'IBM Plex Mono', monospace; }
        .sd-table tbody tr:hover { background: ${COL.panel2}; }
        .sd-table tbody td.num { text-align: right; }
        .sd-table-scroll { max-height: 380px; overflow-y: auto; }

        .sd-error { background: #241417; border: 1px solid #5A2A2A; color: #E8A9A0; padding: 10px 14px; border-radius: 8px; font-size: 12.5px; margin-bottom: 16px; display: flex; justify-content: space-between; gap: 10px; align-items: center; }
        .sd-footer-note { text-align: center; color: ${COL.faint}; font-size: 11px; margin-top: 24px; font-family: 'IBM Plex Mono', monospace; }

        @media (max-width: 860px) {
          .sd-kpis { grid-template-columns: repeat(2, 1fr); }
          .sd-grid, .sd-grid2 { grid-template-columns: 1fr; }
        }
      `}</style>

      <div className="sd-container">
        <div className="sd-header">
          <div>
            <p className="sd-eyebrow">Sales &amp; Revenue Ledger</p>
            <h1 className="sd-title">Revenue Analysis Dashboard</h1>
            <p className="sd-sub">Import your own data or explore the sample ledger below.</p>
          </div>
          <div>
            <div className="sd-import">
              <button className="sd-btn primary" onClick={() => fileRef.current?.click()}>
                <Upload size={14} /> Import CSV
              </button>
              <button className="sd-btn" onClick={() => { setData(genSample()); setSource("sample"); resetFilters(); }}>
                <RotateCcw size={13} /> Sample data
              </button>
              <input ref={fileRef} type="file" accept=".csv" hidden
                onChange={(e) => handleFile(e.target.files?.[0])} />
            </div>
            <p className="sd-source" style={{ textAlign: "right" }}>
              source: {source === "sample" ? "generated sample (12 mo)" : source}
            </p>
          </div>
        </div>

        {error && (
          <div className="sd-error">
            <span>{error}</span>
            <button className="sd-btn" style={{ padding: "5px 10px" }} onClick={() => setError(null)}>
              <X size={12} />
            </button>
          </div>
        )}

        {/* signature ticker */}
        <div className="sd-ticker-wrap">
          <div className="sd-ticker">
            {[...ticker, ...ticker].map((t, i) => (
              <div className="sd-ticker-item" key={i}>
                <span className="sd-ticker-rank">#{t.rank}</span>
                <b>{t.product}</b>
                <span>{money(t.revenue)}</span>
                <span className="sd-ticker-share">{t.share.toFixed(1)}% of top-8</span>
              </div>
            ))}
          </div>
        </div>

        <div className="sd-filters">
          <Select label="Category" value={category} options={categories} onChange={setCategory} />
          <Select label="Region" value={region} options={regions} onChange={setRegion} />
          <Select label="Month" value={monthFilter} options={months.map(monthLabel)} onChange={(lbl) => {
            if (lbl === "__ALL__") return setMonthFilter("__ALL__");
            const hit = months.find((m) => monthLabel(m) === lbl);
            setMonthFilter(hit || "__ALL__");
          }} />
          <button className="sd-reset" disabled={!filtersActive} onClick={resetFilters}>
            <X size={12} /> Clear filters
          </button>
          <span className="sd-count">{filtered.length.toLocaleString()} records</span>
        </div>

        <div className="sd-kpis">
          <KPICard icon={DollarSign} label="Total Revenue" value={money(kpis.totalRevenue)} delta={kpis.delta} accent={COL.gold} />
          <KPICard icon={Package} label="Units Sold" value={compact(kpis.totalUnits)} accent={COL.teal} />
          <KPICard icon={ShoppingCart} label="Avg Order Value" value={money(kpis.aov)} accent={COL.blue} />
          <KPICard icon={TrendingUp} label="Line Items" value={kpis.orders.toLocaleString()} accent={COL.plum} />
        </div>

        <div className="sd-grid">
          <div className="sd-panel">
            <h3 className="sd-panel-title">Revenue trend</h3>
            <p className="sd-panel-sub">Monthly revenue for the current filter selection</p>
            <ResponsiveContainer width="100%" height={230}>
              <AreaChart data={trend} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={COL.gold} stopOpacity={0.35} />
                    <stop offset="100%" stopColor={COL.gold} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={COL.borderSoft} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: COL.faint, fontSize: 11 }} axisLine={{ stroke: COL.border }} tickLine={false} />
                <YAxis tickFormatter={compact} tick={{ fill: COL.faint, fontSize: 11 }} axisLine={false} tickLine={false} width={44} />
                <Tooltip content={<TooltipBox fmt={money} />} />
                <Area type="monotone" dataKey="revenue" name="Revenue" stroke={COL.gold} strokeWidth={2} fill="url(#revFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="sd-panel">
            <h3 className="sd-panel-title">Top products</h3>
            <p className="sd-panel-sub">By revenue, current filter</p>
            <ResponsiveContainer width="100%" height={230}>
              <BarChart data={topProducts} layout="vertical" margin={{ top: 4, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={COL.borderSoft} horizontal={false} />
                <XAxis type="number" tickFormatter={compact} tick={{ fill: COL.faint, fontSize: 10.5 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="product" tick={{ fill: COL.muted, fontSize: 10.5 }} width={110} axisLine={false} tickLine={false} />
                <Tooltip content={<TooltipBox fmt={money} />} />
                <Bar dataKey="revenue" name="Revenue" fill={COL.teal} radius={[0, 4, 4, 0]} barSize={13} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="sd-grid2">
          <div className="sd-panel">
            <h3 className="sd-panel-title">Revenue by category</h3>
            <p className="sd-panel-sub">Share of total, current filter</p>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Tooltip content={<TooltipBox fmt={money} />} />
                <Legend wrapperStyle={{ fontSize: 11.5, color: COL.muted }} />
                <Pie data={byCategory} dataKey="value" nameKey="name" innerRadius={55} outerRadius={80} paddingAngle={2}>
                  {byCategory.map((_, i) => <Cell key={i} fill={CATCOLORS[i % CATCOLORS.length]} />)}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="sd-panel">
            <h3 className="sd-panel-title">Revenue by region</h3>
            <p className="sd-panel-sub">Current filter selection</p>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={byRegion} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid stroke={COL.borderSoft} vertical={false} />
                <XAxis dataKey="region" tick={{ fill: COL.faint, fontSize: 11 }} axisLine={{ stroke: COL.border }} tickLine={false} />
                <YAxis tickFormatter={compact} tick={{ fill: COL.faint, fontSize: 11 }} axisLine={false} tickLine={false} width={44} />
                <Tooltip content={<TooltipBox fmt={money} />} />
                <Bar dataKey="revenue" name="Revenue" fill={COL.blue} radius={[4, 4, 0, 0]} barSize={34} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="sd-table-wrap">
          <div className="sd-table-scroll">
            <table className="sd-table">
              <thead>
                <tr>
                  {[
                    ["date", "Date"], ["product", "Product"], ["category", "Category"],
                    ["region", "Region"], ["units", "Units"], ["revenue", "Revenue"],
                  ].map(([key, label]) => (
                    <th key={key} onClick={() => toggleSort(key)}>
                      <span className="sd-th-inner">
                        {label} <ArrowUpDown size={11} opacity={sortKey === key ? 1 : 0.35} />
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sortedRows.map((r, i) => (
                  <tr key={i}>
                    <td>{r.date}</td>
                    <td>{r.product}</td>
                    <td>{r.category}</td>
                    <td>{r.region}</td>
                    <td className="num">{r.units}</td>
                    <td className="num">{money(r.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <p className="sd-footer-note">showing up to 60 of {filtered.length.toLocaleString()} records · sorted by {sortKey} ({sortDir})</p>
      </div>
    </div>
  );
}
