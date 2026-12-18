import React, { useState } from "react";
import { Check, Copy, IndianRupee } from "lucide-react";
import type { Customer, LedgerEntry } from "../../../shared/types.js";

function formatDateOnly(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function KhataLedgerTab({
  customer,
  entries,
  onOpenJama,
}: {
  customer: Customer;
  entries: LedgerEntry[];
  onOpenJama: () => void;
}) {
  const [copiedLang, setCopiedLang] = useState<"en" | "bn" | null>(null);

  async function copyWhatsAppHisab(lang: "en" | "bn") {
    const recent = entries
      .slice(0, 4)
      .map((e) => {
        const dt = formatDateOnly(e.createdAt);
        if (e.debit > 0) return `• ${dt}: ${e.particulars} — ₹${e.debit}`;
        return `• ${dt}: ${e.particulars} — ₹${e.credit} (জমা/Paid)`;
      })
      .join("\n");

    const text =
      lang === "bn"
        ? `নমস্কার ${customer.name},\nআর. কে. সাহা এন্ড সন্স মুদিখানা খাতা হিসাব:\nমোট বাকি: ₹${customer.currentBalance.toLocaleString("en-IN")}\n\nসাম্প্রতিক হিসাব:\n${recent}\nসুবিধামতো UPI বা দোকানে জমা দেবেন।`
        : `Namaskar ${customer.name},\nR.K. Saha & Sons Khata Update:\nPending Baki: ₹${customer.currentBalance.toLocaleString("en-IN")}\n\nRecent Entries:\n${recent}`;

    try {
      await navigator.clipboard.writeText(text);
      setCopiedLang(lang);
      setTimeout(() => setCopiedLang(null), 2200);
    } catch {
      // Clipboard fallback not critical
    }
  }

  return (
    <div className="workspace-body">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div style={{ fontSize: 13, color: "var(--ink-secondary)" }}>
          Showing <strong>{entries.length}</strong> chronological ledger entries for <strong>{customer.name}</strong>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="btn btn-sm" onClick={() => copyWhatsAppHisab("bn")}>
            {copiedLang === "bn" ? <Check size={13} /> : <Copy size={13} />}
            {copiedLang === "bn" ? "Copied বাংলা" : "বাংলা Reminder"}
          </button>
          <button type="button" className="btn btn-sm" onClick={() => copyWhatsAppHisab("en")}>
            {copiedLang === "en" ? <Check size={13} /> : <Copy size={13} />}
            {copiedLang === "en" ? "Copied English" : "English Reminder"}
          </button>
          <button type="button" className="btn btn-jama btn-sm" onClick={onOpenJama}>
            <IndianRupee size={13} /> Record Jama
          </button>
        </div>
      </div>

      <div className="slip-card">
        <table className="ledger-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Particulars</th>
              <th>Mode</th>
              <th className="num">Debit (+)</th>
              <th className="num">Paid / Jama (-)</th>
              <th className="num">Balance</th>
            </tr>
          </thead>
          <tbody>
            {entries.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: "center", padding: 20, color: "var(--ink-muted)" }}>
                  No transactions recorded yet for {customer.name}.
                </td>
              </tr>
            ) : (
              entries.map((entry) => (
                <tr key={entry.id}>
                  <td style={{ whiteSpace: "nowrap", color: "var(--ink-secondary)" }}>
                    {formatDateOnly(entry.createdAt)}
                  </td>
                  <td>
                    <div style={{ fontWeight: 500 }}>{entry.particulars}</div>
                    {entry.promiseNote && (
                      <div style={{ fontSize: 11.5, color: "var(--amber-text)", marginTop: 2 }}>
                        {entry.promiseNote}
                      </div>
                    )}
                    {entry.geniffySourceId && (
                      <div className="mono" style={{ fontSize: 10.5, color: "var(--ink-muted)", marginTop: 2 }}>
                        Geniffy: {entry.geniffySourceId}
                      </div>
                    )}
                  </td>
                  <td>
                    <span className={`badge ${entry.paymentMode === "baki" || entry.paymentMode === "partial" ? "badge-baki" : "badge-paid"}`}>
                      {entry.paymentMode.toUpperCase()}
                    </span>
                  </td>
                  <td className="num mono" style={{ color: entry.debit > 0 ? "var(--baki-text)" : "var(--ink-muted)" }}>
                    {entry.debit > 0 ? `₹${entry.debit.toLocaleString("en-IN")}` : "—"}
                  </td>
                  <td className="num mono" style={{ color: entry.credit > 0 ? "var(--jama-text)" : "var(--ink-muted)" }}>
                    {entry.credit > 0 ? `₹${entry.credit.toLocaleString("en-IN")}` : "—"}
                  </td>
                  <td className="num mono" style={{ fontWeight: 700 }}>
                    ₹{entry.balanceAfter.toLocaleString("en-IN")}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
