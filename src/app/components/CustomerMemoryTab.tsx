import React, { useState } from "react";
import { Check, Edit3, Plus, ShieldCheck, Trash2 } from "lucide-react";
import type { Customer, MemoryFact } from "../../../shared/types.js";

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function CustomerMemoryTab({
  customer,
  memories,
  onAddMemory,
  onCorrectMemory,
  onForgetMemory,
}: {
  customer: Customer;
  memories: MemoryFact[];
  onAddMemory: (kind: "pref" | "plan" | "detail", text: string) => Promise<void>;
  onCorrectMemory: (factId: string, newText: string) => Promise<void>;
  onForgetMemory: () => Promise<void>;
}) {
  const [noteText, setNoteText] = useState("");
  const [noteKind, setNoteKind] = useState<"pref" | "plan" | "detail">("pref");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!noteText.trim()) return;
    setSaving(true);
    try {
      await onAddMemory(noteKind, noteText.trim());
      setNoteText("");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveCorrection(factId: string) {
    if (!editValue.trim()) return;
    setSaving(true);
    try {
      await onCorrectMemory(factId, editValue.trim());
      setEditingId(null);
      setEditValue("");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="workspace-body">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
          padding: "10px 12px",
          background: "var(--bg-canvas)",
          border: "1px solid var(--border-sand)",
          borderRadius: 8,
        }}
      >
        <div style={{ fontSize: 12.5 }}>
          <strong style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <ShieldCheck size={14} color="var(--jama-text)" /> Isolated Geniffy Space:
          </strong>{" "}
          <span className="mono">{customer.geniffySpace}</span>
        </div>
        <button
          type="button"
          className="btn btn-sm"
          style={{ color: "var(--baki-text)", borderColor: "var(--baki-border)" }}
          disabled={saving}
          onClick={async () => {
            setSaving(true);
            try {
              await onForgetMemory();
            } finally {
              setSaving(false);
            }
          }}
        >
          <Trash2 size={12} /> Forget Customer Memory
        </button>
      </div>

      {/* Add Manual Rule */}
      <form className="composer-card" onSubmit={handleAdd}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <select
            className="input-box"
            style={{ width: 170 }}
            value={noteKind}
            onChange={(e) => setNoteKind(e.target.value as "pref" | "plan" | "detail")}
          >
            <option value="pref">Brand / Delivery Rule</option>
            <option value="plan">Payment Promise</option>
            <option value="detail">Family / Account Detail</option>
          </select>
          <input
            className="input-box"
            style={{ flex: 1, minWidth: 220 }}
            placeholder={`Add remembered preference or rule for ${customer.name}...`}
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
          />
          <button type="submit" className="btn btn-primary btn-sm" disabled={saving || !noteText.trim()}>
            <Plus size={13} /> Save Note
          </button>
        </div>
      </form>

      {/* Memory List */}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {memories.length === 0 ? (
          <div style={{ padding: 16, textAlign: "center", color: "var(--ink-muted)" }}>
            No memories recorded for {customer.name} yet.
          </div>
        ) : (
          memories.map((fact) => (
            <div
              key={fact.id}
              style={{
                border: "1px solid var(--border-sand)",
                borderRadius: 8,
                padding: "10px 12px",
                background: "var(--bg-paper)",
                display: "flex",
                flexDirection: "column",
                gap: 6,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span className="badge badge-memory">{fact.kind.toUpperCase()}</span>
                  <span style={{ fontSize: 11.5, color: "var(--ink-muted)" }}>
                    {fact.sourceTitle} · {formatDateTime(fact.createdAt)}
                  </span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span className={`badge ${fact.syncedToGeniffy ? "badge-paid" : "badge-baki"}`} style={{ fontSize: 10.5 }}>
                    {fact.syncedToGeniffy ? "Geniffy Cloud" : "Local Mirror"}
                  </span>
                  {editingId !== fact.id && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ padding: "3px 8px", fontSize: 11 }}
                      onClick={() => {
                        setEditingId(fact.id);
                        setEditValue(fact.text);
                      }}
                    >
                      <Edit3 size={11} /> Correct
                    </button>
                  )}
                </div>
              </div>

              {editingId === fact.id ? (
                <div style={{ display: "flex", gap: 6 }}>
                  <input
                    className="input-box"
                    value={editValue}
                    onChange={(e) => setEditValue(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-jama btn-sm"
                    disabled={saving}
                    onClick={() => handleSaveCorrection(fact.id)}
                  >
                    <Check size={12} /> Save
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => setEditingId(null)}>
                    Cancel
                  </button>
                </div>
              ) : (
                <div style={{ fontSize: 13.5, fontWeight: 500 }}>{fact.text}</div>
              )}

              <div className="citation-line">
                Quote: “{fact.quote}”
                {fact.geniffySourceId ? ` · Source ID: ${fact.geniffySourceId}` : ""}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
