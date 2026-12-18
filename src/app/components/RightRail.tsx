import React, { useState } from "react";
import { Check, RefreshCw, Search } from "lucide-react";
import type { AskKhataResponse, Customer } from "../../../shared/types.js";

const SAMPLE_QUESTIONS = [
  "Who promised payment this Sunday?",
  "What oil brand does Subhashis prefer?",
  "Who picks up Ramesh Agarwal's orders?",
  "Does Subhashis buy Basmati rice?",
];

export function RightRail({
  selectedCustomer,
  demoSteps,
  onAskKhata,
  onReloadShift,
}: {
  selectedCustomer: Customer;
  demoSteps: { save: boolean; returned: boolean; retrieve: boolean; continueOrder: boolean };
  onAskKhata: (question: string, scope: "customer" | "shop") => Promise<AskKhataResponse>;
  onReloadShift: () => void;
}) {
  const [question, setQuestion] = useState("");
  const [scope, setScope] = useState<"shop" | "customer">("shop");
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<AskKhataResponse | null>(null);

  async function runQuestion(qText: string, qScope: "shop" | "customer") {
    if (!qText.trim()) return;
    setLoading(true);
    try {
      const res = await onAskKhata(qText.trim(), qScope);
      setResponse(res);
    } finally {
      setLoading(false);
    }
  }

  return (
    <aside className="right-rail">
      {/* Ask Khata Memory Lookup */}
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Ask Khata (Verified Recall)</h2>
          <span style={{ fontSize: 11, color: "var(--ink-muted)" }}>Never guesses</span>
        </div>

        <div className="ask-body">
          <div className="filter-row">
            <button
              type="button"
              className={`filter-pill ${scope === "shop" ? "active" : ""}`}
              onClick={() => setScope("shop")}
            >
              Entire Shop
            </button>
            <button
              type="button"
              className={`filter-pill ${scope === "customer" ? "active" : ""}`}
              onClick={() => setScope("customer")}
            >
              Only {selectedCustomer.name.split(" ")[0]}
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              runQuestion(question, scope);
            }}
            style={{ display: "flex", gap: 6 }}
          >
            <input
              className="input-box"
              placeholder="Ask about preferences, baki promises..."
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
            />
            <button type="submit" className="btn btn-primary btn-sm" disabled={loading || !question.trim()}>
              <Search size={13} />
            </button>
          </form>

          <div className="sample-chips">
            {SAMPLE_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                className="sample-chip"
                onClick={() => {
                  setQuestion(q);
                  runQuestion(q, scope);
                }}
              >
                {q}
              </button>
            ))}
          </div>

          {response && (
            <div className={`ask-answer ${response.answer ? "" : "restraint"}`}>
              {response.answer ? (
                <>
                  <div style={{ fontWeight: 600, marginBottom: 6 }}>{response.answer}</div>
                  {response.citations.length > 0 && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 4, borderTop: "1px solid var(--border-sand)", paddingTop: 6 }}>
                      {response.citations.map((c, idx) => (
                        <div key={idx} style={{ fontSize: 11.5, color: "var(--ink-secondary)" }}>
                          <strong>{c.customerName}:</strong> “{c.quote}”{" "}
                          <span style={{ color: "var(--ink-muted)" }}>({c.sourceTitle})</span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div>{response.restraintMessage}</div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 4-Step Geniffy Memory Proof */}
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Memory Flow Proof</h2>
          <button type="button" className="btn btn-sm" onClick={onReloadShift}>
            <RefreshCw size={12} /> New Shift (Reload)
          </button>
        </div>

        <div className="step-list">
          <div className={`step-item ${demoSteps.save ? "done" : ""}`}>
            <span className="step-num">{demoSteps.save ? <Check size={12} /> : "1"}</span>
            <div>
              <strong style={{ fontSize: 12.5 }}>Save</strong>
              <div style={{ fontSize: 11.5, color: "var(--ink-secondary)" }}>
                Capture WhatsApp order, brand rule, or baki promise into Geniffy space.
              </div>
            </div>
          </div>

          <div className={`step-item ${demoSteps.returned ? "done" : ""}`}>
            <span className="step-num">{demoSteps.returned ? <Check size={12} /> : "2"}</span>
            <div>
              <strong style={{ fontSize: 12.5 }}>Return</strong>
              <div style={{ fontSize: 11.5, color: "var(--ink-secondary)" }}>
                Click “New Shift (Reload)” or reopen browser — history stays intact.
              </div>
            </div>
          </div>

          <div className={`step-item ${demoSteps.retrieve ? "done" : ""}`}>
            <span className="step-num">{demoSteps.retrieve ? <Check size={12} /> : "3"}</span>
            <div>
              <strong style={{ fontSize: 12.5 }}>Retrieve</strong>
              <div style={{ fontSize: 11.5, color: "var(--ink-secondary)" }}>
                Open “Recall Memory &amp; Prepare Bill” on a repeat message (“ager moto”).
              </div>
            </div>
          </div>

          <div className={`step-item ${demoSteps.continueOrder ? "done" : ""}`}>
            <span className="step-num">{demoSteps.continueOrder ? <Check size={12} /> : "4"}</span>
            <div>
              <strong style={{ fontSize: 12.5 }}>Continue</strong>
              <div style={{ fontSize: 11.5, color: "var(--ink-secondary)" }}>
                Confirm auto-filled order slip and update customer’s running Khata balance.
              </div>
            </div>
          </div>
        </div>
      </section>
    </aside>
  );
}
