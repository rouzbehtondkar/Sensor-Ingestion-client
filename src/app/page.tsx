"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity, AlertTriangle, ArrowDownLeft, ArrowUpLeft, Bell, CheckCircle2,
  ChevronDown, CircleHelp, Clock3, Cpu, Database, Gauge,
  LayoutDashboard, LoaderCircle, Menu, Play, RefreshCw, Search, Settings2,
  ShieldCheck, Signal, SlidersHorizontal, Thermometer, Waves, Zap
} from "lucide-react";
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis
} from "recharts";

type ProcessingResult = {
  ingestion: {
    totalLines: number;
    parsedReadings: number;
    storedReadings: number;
    duplicateReadingsRemoved: number;
    invalidReadingsRejected: number;
  };
  newReadingsPersisted: number;
  rulesLoaded: number;
  ruleEvaluations: number;
  ruleViolations: number;
  acceptableReadings: number;
  unacceptableReadings: number;
  alertsGenerated: number;
  alerts: {
    id: string;
    ruleId: string;
    deviceId: string;
    metric: string;
    startTimestamp: string;
    endTimestamp: string;
    peakValue: number;
    createdAt: string;
  }[];
};

type Bucket = {
  start: string;
  count: number;
  average: number | null;
  min: number | null;
  max: number | null;
};

type AggregationResult = {
  deviceId: string;
  metric: string;
  from: string;
  to: string;
  bucketSizeSeconds: number;
  buckets: Bucket[];
};

const devices = [
  { id: "PUMP-01", name: "پمپ شماره ۱", area: "خط تولید A", state: "online" },
  { id: "PUMP-02", name: "پمپ شماره ۲", area: "خط تولید A", state: "online" },
  { id: "FAN-03", name: "فن صنعتی ۳", area: "تهویه مرکزی", state: "online" },
  { id: "COMP-01", name: "کمپرسور ۱", area: "اتاق تأسیسات", state: "online" },
];

const metrics = [
  { id: "temperature", label: "دما", unit: "°C", icon: Thermometer },
  { id: "pressure", label: "فشار", unit: "bar", icon: Gauge },
  { id: "vibration", label: "لرزش", unit: "mm/s", icon: Waves },
];

const initialFrom = "2025-06-01T08:00";
const initialTo = "2025-06-01T08:34";

function number(value?: number | null) {
  if (value === undefined || value === null) return "—";
  return new Intl.NumberFormat("fa-IR").format(value);
}

function timeLabel(value: string) {
  return new Date(value).toLocaleTimeString("fa-IR", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  });
}

function StatCard({
  title, value, caption, icon: Icon, tone, trend
}: {
  title: string; value: string; caption: string; icon: typeof Activity;
  tone: "mint" | "blue" | "amber" | "violet"; trend?: string;
}) {
  return (
    <article className="stat-card">
      <div className={`stat-icon ${tone}`}><Icon size={20} strokeWidth={1.8} /></div>
      <div className="stat-copy">
        <span className="stat-title">{title}</span>
        <strong className="stat-value" dir="ltr">{value}</strong>
        <span className="stat-caption">{caption}</span>
      </div>
      {trend && <span className="stat-trend"><ArrowUpLeft size={13} />{trend}</span>}
    </article>
  );
}

export default function DashboardPage() {
  const [deviceId, setDeviceId] = useState("PUMP-01");
  const [metric, setMetric] = useState("temperature");
  const [bucketSize, setBucketSize] = useState("300");
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [aggregation, setAggregation] = useState<AggregationResult | null>(null);
  const [aggregationLoading, setAggregationLoading] = useState(false);
  const [aggregationError, setAggregationError] = useState("");
  const [processing, setProcessing] = useState(false);
  const [processingResult, setProcessingResult] = useState<ProcessingResult | null>(null);
  const [processingError, setProcessingError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [activeNav, setActiveNav] = useState("overview");
  const [mobileMenu, setMobileMenu] = useState(false);\n  const [healthStatus, setHealthStatus] = useState<"checking" | "online" | "offline">("checking");

  const selectedMetric = metrics.find((item) => item.id === metric) ?? metrics[0];

  const loadAggregation = useCallback(async () => {
    setAggregationLoading(true);
    setAggregationError("");
    try {
      const params = new URLSearchParams({
        deviceId,
        metric,
        from: new Date(`${from}:00Z`).toISOString(),
        to: new Date(`${to}:51Z`).toISOString(),
        bucketSizeSeconds: bucketSize,
      });
      const response = await fetch(`/api/aggregation?${params.toString()}`, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? body.message ?? "دریافت اطلاعات نمودار ناموفق بود.");
      setAggregation(body as AggregationResult);
    } catch (error) {
      setAggregation(null);
      setAggregationError(error instanceof Error ? error.message : "خطای نامشخص در دریافت نمودار");
    } finally {
      setAggregationLoading(false);
    }
  }, [deviceId, metric, from, to, bucketSize]);

  useEffect(() => {
    void loadAggregation();
    fetch("/api/health", { cache: "no-store" })
      .then((response) => setHealthStatus(response.ok ? "online" : "offline"))
      .catch(() => setHealthStatus("offline"));
  }, [loadAggregation]);

  const runIngestion = async () => {
    setProcessing(true);
    setProcessingError("");
    try {
      const response = await fetch("/api/ingestion/run", { method: "POST" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message ?? body.detail ?? "اجرای پردازش ناموفق بود.");
      setProcessingResult(body as ProcessingResult);
      setLastUpdated(new Date());
      void loadAggregation();
    } catch (error) {
      setProcessingError(error instanceof Error ? error.message : "ارتباط با سرور برقرار نشد.");
    } finally {
      setProcessing(false);
    }
  };

  const chartData = useMemo(() => aggregation?.buckets.map((bucket) => ({
    ...bucket,
    label: timeLabel(bucket.start),
    averageValue: bucket.average,
  })) ?? [], [aggregation]);

  const totalAlerts = processingResult?.alertsGenerated ?? 0;
  const acceptedRate = processingResult && processingResult.ingestion.parsedReadings > 0
    ? Math.round((processingResult.acceptableReadings / processingResult.ingestion.parsedReadings) * 100)
    : null;

  return (
    <main className="app-shell">
      <aside className={`sidebar ${mobileMenu ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark"><Activity size={23} strokeWidth={2.2} /></div>
          <div><strong>پالس<span>.</span></strong><small>پایش هوشمند تجهیزات</small></div>
          <button className="mobile-close" onClick={() => setMobileMenu(false)} aria-label="بستن منو">×</button>
        </div>

        <div className="workspace-switch">
          <div className="workspace-avatar">S</div>
          <div className="workspace-info"><strong>Sensor Operations</strong><small>فضای کاری اصلی</small></div>
          <ChevronDown size={16} />
        </div>

        <div className="nav-label">منوی اصلی</div>
        <nav className="main-nav">
          <button className={activeNav === "overview" ? "nav-item active" : "nav-item"} onClick={() => setActiveNav("overview")}>
            <LayoutDashboard size={18} /><span>نمای کلی</span><span className="nav-indicator" />
          </button>
          <button className={activeNav === "devices" ? "nav-item active" : "nav-item"} onClick={() => setActiveNav("devices")}>
            <Cpu size={18} /><span>دستگاه‌ها</span><span className="nav-count">۴</span>
          </button>
          <button className={activeNav === "alerts" ? "nav-item active" : "nav-item"} onClick={() => setActiveNav("alerts")}>
            <Bell size={18} /><span>هشدارها</span>{totalAlerts > 0 && <span className="nav-count alert-count">{number(totalAlerts)}</span>}
          </button>
          <button className={activeNav === "analytics" ? "nav-item active" : "nav-item"} onClick={() => setActiveNav("analytics")}>
            <Activity size={18} /><span>تحلیل داده‌ها</span>
          </button>
        </nav>

        <div className="nav-label second-label">مدیریت</div>
        <nav className="main-nav">
          <button className="nav-item" onClick={() => setActiveNav("rules")}><SlidersHorizontal size={18} /><span>قوانین پایش</span></button>
          <button className="nav-item" onClick={() => setActiveNav("settings")}><Settings2 size={18} /><span>تنظیمات</span></button>
        </nav>

        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-icon"><CircleHelp size={18} /></div>
            <strong>نیاز به راهنمایی داری؟</strong>
            <p>راهنمای داشبورد و نحوه تحلیل داده‌ها</p>
            <a href="https://github.com/rouzbehtondkar/Sensor-Ingestion" target="_blank" rel="noreferrer">مستندات پروژه <ArrowDownLeft size={14} /></a>
          </div>
          <div className="profile">
            <div className="profile-avatar">RO</div>
            <div className="profile-info"><strong>اپراتور سیستم</strong><small>مدیر فنی</small></div>
            <button aria-label="گزینه‌های حساب"><ChevronDown size={16} /></button>
          </div>
        </div>
      </aside>

      {mobileMenu && <button className="mobile-scrim" onClick={() => setMobileMenu(false)} aria-label="بستن منو" />}

      <section className="main-panel">
        <header className="topbar">
          <div className="topbar-right">
            <button className="mobile-menu" onClick={() => setMobileMenu(true)} aria-label="باز کردن منو"><Menu size={21} /></button>
            <div className="breadcrumb"><span>فضای کاری</span><span className="crumb-slash">/</span><strong>نمای کلی</strong></div>
          </div>
          <div className="topbar-left">
            <div className="system-status"><span className={`status-dot ${healthStatus}`} /> سرویس پایش <b>{healthStatus === "online" ? "متصل" : healthStatus === "offline" ? "قطع" : "در حال بررسی"}</b></div>
            <button className="icon-button" aria-label="جستجو"><Search size={18} /></button>
            <button className="icon-button notification-button" aria-label="اعلان‌ها"><Bell size={18} /><i /></button>
            <div className="top-avatar">RO</div>
          </div>
        </header>

        <div className="content">
          <section className="welcome-row">
            <div>
              <div className="eyebrow"><span className="eyebrow-line" /> مرکز کنترل عملیات</div>
              <h1>نمای کلی <span>سیستم</span></h1>
              <p className="welcome-subtitle">وضعیت تجهیزات و جریان داده‌های سنسورها را در یک نگاه بررسی کن.</p>
            </div>
            <div className="welcome-actions">
              <div className="last-sync"><span className="sync-pulse" /><div><small>آخرین پردازش</small><strong>{lastUpdated ? lastUpdated.toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" }) : "هنوز اجرا نشده"}</strong></div></div>
              <button className="primary-button" onClick={runIngestion} disabled={processing}>
                {processing ? <LoaderCircle className="spin" size={17} /> : <Play size={16} fill="currentColor" />}
                {processing ? "در حال پردازش..." : "اجرای پردازش"}
              </button>
            </div>
          </section>

          {processingError && <div className="error-banner"><AlertTriangle size={17} />{processingError}<button onClick={() => setProcessingError("")}>×</button></div>}

          <section className="stats-grid">
            <StatCard title="کل رکوردهای ورودی" value={number(processingResult?.ingestion.totalLines)} caption="تعداد خطوط فایل ورودی" icon={Database} tone="blue" />
            <StatCard title="رکوردهای معتبر" value={number(processingResult?.ingestion.parsedReadings)} caption="پس از اعتبارسنجی اولیه" icon={ShieldCheck} tone="mint" trend={acceptedRate === null ? undefined : `${number(acceptedRate)}٪ قابل قبول`} />
            <StatCard title="رکوردهای جدید ذخیره‌شده" value={number(processingResult?.newReadingsPersisted)} caption="در پایگاه داده SQL Server" icon={Zap} tone="violet" />
            <StatCard title="هشدارهای ایجادشده" value={number(processingResult?.alertsGenerated)} caption="بر اساس قوانین پایش" icon={AlertTriangle} tone="amber" />
          </section>

          <section className="overview-grid">
            <article className="panel chart-panel">
              <div className="panel-heading">
                <div>
                  <div className="section-kicker">تحلیل عملکرد</div>
                  <h2>روند تغییرات سنسور</h2>
                  <p>میانگین مقادیر ثبت‌شده در بازه‌های زمانی انتخابی</p>
                </div>
                <div className="chart-live"><span /> داده‌های ذخیره‌شده</div>
              </div>

              <div className="chart-controls">
                <label className="select-control"><span>دستگاه</span><select value={deviceId} onChange={(e) => setDeviceId(e.target.value)}>{devices.map((device) => <option key={device.id} value={device.id}>{device.id}</option>)}</select><ChevronDown size={14} /></label>
                <label className="select-control"><span>پارامتر</span><select value={metric} onChange={(e) => setMetric(e.target.value)}>{metrics.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select><ChevronDown size={14} /></label>
                <label className="select-control"><span>بازه</span><select value={bucketSize} onChange={(e) => setBucketSize(e.target.value)}><option value="60">۱ دقیقه</option><option value="300">۵ دقیقه</option><option value="600">۱۰ دقیقه</option><option value="900">۱۵ دقیقه</option></select><ChevronDown size={14} /></label>
                <button className="refresh-button" onClick={() => void loadAggregation()} disabled={aggregationLoading} aria-label="به‌روزرسانی نمودار"><RefreshCw size={16} className={aggregationLoading ? "spin" : ""} /></button>
              </div>

              <div className="chart-date-controls">
                <label><span>از تاریخ (UTC)</span><input type="datetime-local" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
                <label><span>تا تاریخ (UTC)</span><input type="datetime-local" value={to} onChange={(event) => setTo(event.target.value)} /></label>
              </div>

              <div className="chart-meta">
                <div className="chart-current"><strong>{aggregation?.buckets.length ? number(aggregation.buckets[aggregation.buckets.length - 1].average) : "—"}</strong><span>{selectedMetric.unit}</span><small>میانگین آخرین بازه</small></div>
                <div className="chart-legend"><span className="legend-line" /> میانگین <span className="legend-dot" /> تعداد رکورد</div>
              </div>

              <div className="chart-wrap">
                {aggregationLoading && <div className="chart-overlay"><LoaderCircle className="spin" size={24} /><span>در حال دریافت داده‌ها...</span></div>}
                {aggregationError ? (
                  <div className="chart-empty"><AlertTriangle size={25} /><strong>دریافت نمودار ممکن نشد</strong><span>{aggregationError}</span><button onClick={() => void loadAggregation()}>تلاش مجدد</button></div>
                ) : chartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData} margin={{ top: 12, right: 4, left: -18, bottom: 0 }}>
                      <defs><linearGradient id="sensorGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#38d6ae" stopOpacity={0.28} /><stop offset="92%" stopColor="#38d6ae" stopOpacity={0.015} /></linearGradient></defs>
                      <CartesianGrid stroke="#25333b" strokeDasharray="3 7" vertical={false} />
                      <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "#82929b", fontSize: 11 }} dy={10} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fill: "#82929b", fontSize: 11 }} />
                      <Tooltip contentStyle={{ background: "#14232b", border: "1px solid #2b414a", borderRadius: 12, color: "#eaf4f2", direction: "rtl", fontFamily: "inherit" }} labelStyle={{ color: "#a6b8bd", marginBottom: 5 }} formatter={(value) => [`${number(Number(value))} ${selectedMetric.unit}`, "میانگین"]} />
                      <Area type="monotone" dataKey="averageValue" stroke="#38d6ae" strokeWidth={2.5} fill="url(#sensorGradient)" connectNulls dot={{ r: 3, fill: "#38d6ae", stroke: "#14232b", strokeWidth: 2 }} activeDot={{ r: 5, fill: "#d8fff4", stroke: "#38d6ae", strokeWidth: 2 }} />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : !aggregationLoading ? <div className="chart-empty"><Activity size={25} /><strong>داده‌ای برای نمایش وجود ندارد</strong><span>بازه زمانی یا دستگاه دیگری را انتخاب کن.</span></div> : null}
              </div>
              <div className="chart-footer"><span><Clock3 size={14} /> بازه زمانی بر اساس UTC</span><span>{number(aggregation?.buckets.reduce((sum, item) => sum + item.count, 0) ?? 0)} رکورد در نمودار</span></div>
            </article>

            <article className="panel devices-panel">
              <div className="panel-heading compact-heading">
                <div><div className="section-kicker">زیرساخت</div><h2>وضعیت دستگاه‌ها</h2><p>دستگاه‌های تعریف‌شده در مجموعه داده</p></div>
                <button className="more-button" aria-label="بیشتر">•••</button>
              </div>
              <div className="device-summary"><div className="device-summary-icon"><Cpu size={19} /></div><div><strong>{number(devices.length)} دستگاه</strong><span>در فهرست پایش</span></div><div className="online-count"><i /> {number(devices.length)} تعریف‌شده</div></div>
              <div className="device-list">
                {devices.map((device, index) => {
                  const Icon = index === 0 || index === 1 ? Gauge : index === 2 ? Waves : Cpu;
                  return (
                    <button className={deviceId === device.id ? "device-row selected" : "device-row"} key={device.id} onClick={() => setDeviceId(device.id)}>
                      <div className="device-type-icon"><Icon size={18} /></div>
                      <div className="device-details"><strong>{device.id}</strong><span>{device.name} · {device.area}</span></div>
                      <span className="device-state configured"><i /> تعریف‌شده</span>
                    </button>
                  );
                })}
              </div>
              <div className="device-footnote"><Signal size={14} /> وضعیت اتصال مستقل هر دستگاه در API فعلی ارائه نشده است.</div>
            </article>
          </section>

          <section className="bottom-grid">
            <article className="panel processing-panel">
              <div className="panel-heading compact-heading">
                <div><div className="section-kicker">گزارش پردازش</div><h2>کیفیت داده‌های ورودی</h2><p>خلاصه اعتبارسنجی و ذخیره‌سازی آخرین اجرا</p></div>
                <span className="report-tag"><Activity size={13} /> {processingResult ? "آخرین اجرا" : "در انتظار اجرا"}</span>
              </div>
              <div className="quality-content">
                <div className="quality-ring" style={{ "--progress": `${acceptedRate ?? 0}%` } as React.CSSProperties}>
                  <div><strong>{acceptedRate === null ? "—" : `${number(acceptedRate)}٪`}</strong><span>نرخ پذیرش</span></div>
                </div>
                <div className="quality-legend">
                  <div><i className="legend-mint" /><span>قابل قبول</span><strong>{number(processingResult?.acceptableReadings)}</strong></div>
                  <div><i className="legend-amber" /><span>غیرقابل قبول</span><strong>{number(processingResult?.unacceptableReadings)}</strong></div>
                  <div><i className="legend-muted" /><span>نامعتبر</span><strong>{number(processingResult?.ingestion.invalidReadingsRejected)}</strong></div>
                  <div><i className="legend-blue" /><span>تکراری حذف‌شده</span><strong>{number(processingResult?.ingestion.duplicateReadingsRemoved)}</strong></div>
                </div>
              </div>
            </article>

            <article className="panel alerts-panel">
              <div className="panel-heading compact-heading">
                <div><div className="section-kicker">مرکز هشدار</div><h2>آخرین هشدارها</h2><p>هشدارهای تولیدشده در آخرین پردازش</p></div>
                <span className="alert-total">{number(totalAlerts)} هشدار</span>
              </div>
              {processingResult?.alerts.length ? (
                <div className="alert-list">
                  {processingResult.alerts.slice(0, 4).map((alert) => (
                    <div className="alert-row" key={alert.id}>
                      <div className="alert-symbol"><AlertTriangle size={17} /></div>
                      <div className="alert-info"><strong>{alert.deviceId} · {alert.metric}</strong><span>قانون {alert.ruleId} · اوج مقدار {number(alert.peakValue)}</span></div>
                      <time>{timeLabel(alert.startTimestamp)}</time>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="no-alerts"><div className="no-alert-icon"><CheckCircle2 size={22} /></div><strong>{processingResult ? "هشداری در این اجرا ثبت نشد" : "هنوز گزارشی دریافت نشده"}</strong><span>{processingResult ? "در داده‌های پردازش‌شده تخلف پایدار تأییدشده‌ای وجود نداشت." : "برای مشاهده وضعیت هشدارها، پردازش داده‌ها را اجرا کن."}</span></div>
              )}
            </article>
          </section>

          <footer className="page-footer"><span>Pulse Monitoring <b>·</b> سامانه پایش داده‌های سنسور</span><span>طراحی‌شده برای عملیات دقیق‌تر <span className="footer-heart">✦</span></span></footer>
        </div>
      </section>
    </main>
  );
}