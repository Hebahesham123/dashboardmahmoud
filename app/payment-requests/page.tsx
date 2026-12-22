"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Card, PageHeader, EmptyState, Badge } from "@/components/ui";

interface PayRequest {
  id: number;
  created_at: string;
  request_type: "branch" | "collection" | "wallet";
  customer_name: string | null;
  phone: string;
  wallet_number: string | null;
  branch_key: string | null;
  branch_name: string | null;
  source_branch: string | null;
  preferred_time: string | null;
  address: string | null;
  location_url: string | null;
  note: string | null;
  lang: string | null;
  status: string;
  cc_note: string | null;
}

const TYPE_LABEL: Record<string, { label: string; color: string }> = {
  branch: { label: "السداد في الفرع", color: "indigo" },
  collection: { label: "التحصيل المباشر", color: "amber" },
  wallet: { label: "طلب دفع بالمحفظة", color: "sky" },
};

const STATUS: { key: string; label: string; color: string }[] = [
  { key: "new", label: "جديد", color: "rose" },
  { key: "contacted", label: "تم التواصل", color: "sky" },
  { key: "no_answer", label: "لم يرد", color: "gray" },
  { key: "scheduled", label: "تم تحديد موعد", color: "amber" },
  { key: "done", label: "تم", color: "emerald" },
  { key: "cancelled", label: "ملغي", color: "gray" },
];
const statusOf = (k: string) => STATUS.find((s) => s.key === k) ?? STATUS[0];

const fmtDate = (s: string) =>
  new Date(s).toLocaleString("en-GB", {
    timeZone: "Africa/Cairo",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

const waLink = (phone: string) => {
  let d = phone.replace(/\D/g, "");
  if (d.startsWith("0")) d = "2" + d;
  return `https://wa.me/${d}`;
};

export default function PaymentRequestsPage() {
  const [rows, setRows] = useState<PayRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [type, setType] = useState<string>("all");
  const [status, setStatus] = useState<string>("open");
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<Record<number, boolean>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch("/api/payment-requests", { cache: "no-store" });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error || "Failed to load");
      setRows(j.requests);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);

  const save = async (id: number, patch: { status?: string; cc_note?: string }) => {
    setBusy((b) => ({ ...b, [id]: true }));
    try {
      const r = await fetch("/api/payment-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...patch }),
      });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error || "Save failed");
      setRows((rs) => rs.map((x) => (x.id === id ? { ...x, ...patch } : x)));
    } catch (e) {
      alert(`Save failed: ${(e as Error).message}`);
    } finally {
      setBusy((b) => ({ ...b, [id]: false }));
    }
  };

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: rows.length, new: 0 };
    rows.forEach((r) => {
      c[r.request_type] = (c[r.request_type] || 0) + 1;
      if (r.status === "new") c.new++;
    });
    return c;
  }, [rows]);

  const shown = rows.filter(
    (r) =>
      (type === "all" || r.request_type === type) &&
      (status === "all" ||
        (status === "open" ? !["done", "cancelled"].includes(r.status) : r.status === status))
  );

  return (
    <div dir="rtl">
      <PageHeader
        title="Payment Requests"
        description="طلبات السداد من صفحة تقييم الفروع — السداد في الفرع، التحصيل المباشر، وطلبات الدفع بالمحفظة."
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {[
          { k: "all", l: "الكل" },
          { k: "branch", l: TYPE_LABEL.branch.label },
          { k: "collection", l: TYPE_LABEL.collection.label },
          { k: "wallet", l: TYPE_LABEL.wallet.label },
        ].map((t) => (
          <button
            key={t.k}
            onClick={() => setType(t.k)}
            className={`rounded-full border px-3 py-1.5 text-xs font-medium ${
              type === t.k ? "border-indigo-600 bg-indigo-600 text-white" : "border-gray-200 bg-white text-gray-600"
            }`}
          >
            {t.l} ({counts[t.k] || 0})
          </button>
        ))}
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-xs"
        >
          <option value="open">المفتوحة</option>
          <option value="all">كل الحالات</option>
          {STATUS.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
        </select>
        <span className="text-xs text-gray-400">جديد: {counts.new}</span>
        <button onClick={load} className="ms-auto rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs">
          تحديث
        </button>
      </div>

      <Card>
        {error ? (
          <div className="p-5 text-sm text-rose-600">{error}</div>
        ) : loading && rows.length === 0 ? (
          <EmptyState loading />
        ) : shown.length === 0 ? (
          <EmptyState label="لا توجد طلبات." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500">
                <tr>
                  <th className="px-4 py-3 font-medium">التاريخ</th>
                  <th className="px-4 py-3 font-medium">النوع</th>
                  <th className="px-4 py-3 font-medium">العميل</th>
                  <th className="px-4 py-3 font-medium">التفاصيل</th>
                  <th className="px-4 py-3 font-medium">الحالة</th>
                  <th className="px-4 py-3 font-medium">ملاحظة الكول سنتر</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {shown.map((r) => {
                  const t = TYPE_LABEL[r.request_type];
                  const s = statusOf(r.status);
                  return (
                    <tr key={r.id} className="align-top odd:bg-white even:bg-gray-50/50">
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-500">{fmtDate(r.created_at)}</td>
                      <td className="px-4 py-3">
                        <Badge color={t.color}>{t.label}</Badge>
                        {r.source_branch && (
                          <div className="mt-1 text-[11px] text-gray-400">من صفحة: {r.source_branch}</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-gray-800">{r.customer_name || "—"}</div>
                        <div className="mt-1 flex gap-2 text-xs" dir="ltr">
                          <a className="text-indigo-600" href={`tel:${r.phone}`}>{r.phone}</a>
                          <a className="text-emerald-600" href={waLink(r.phone)} target="_blank" rel="noreferrer">
                            WhatsApp
                          </a>
                        </div>
                      </td>
                      <td className="max-w-xs px-4 py-3 text-xs leading-6 text-gray-700">
                        {r.branch_name && <div>الفرع: <b>{r.branch_name}</b></div>}
                        {r.wallet_number && <div>رقم المحفظة: <b dir="ltr">{r.wallet_number}</b></div>}
                        {r.address && <div>العنوان: {r.address}</div>}
                        {r.location_url && (
                          <a className="text-indigo-600" href={r.location_url} target="_blank" rel="noreferrer">
                            فتح الموقع على الخريطة
                          </a>
                        )}
                        {r.preferred_time && <div>الوقت المفضل: {r.preferred_time}</div>}
                        {r.note && <div className="text-gray-500">ملاحظة العميل: {r.note}</div>}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={r.status}
                          disabled={busy[r.id]}
                          onChange={(e) => save(r.id, { status: e.target.value })}
                          className="rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs"
                        >
                          {STATUS.map((x) => (
                            <option key={x.key} value={x.key}>
                              {x.label}
                            </option>
                          ))}
                        </select>
                        <div className="mt-1">
                          <Badge color={s.color}>{s.label}</Badge>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <textarea
                          rows={2}
                          value={notes[r.id] ?? r.cc_note ?? ""}
                          onChange={(e) => setNotes((n) => ({ ...n, [r.id]: e.target.value }))}
                          className="w-48 rounded-lg border border-gray-200 px-2 py-1 text-xs"
                        />
                        <button
                          disabled={busy[r.id] || notes[r.id] === undefined}
                          onClick={() => save(r.id, { cc_note: notes[r.id] })}
                          className="mt-1 block rounded-lg bg-indigo-600 px-3 py-1 text-xs text-white disabled:opacity-40"
                        >
                          حفظ
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
