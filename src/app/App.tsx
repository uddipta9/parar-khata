import React, { useCallback, useEffect, useMemo, useState } from "react";
import { BookOpen, IndianRupee, MessageSquare, Plus, Truck, UserPlus } from "lucide-react";
import type {
  DeliveryTask,
  InboxMessage,
  OrderLineItem,
  PaymentMode,
  ShopBootstrapData,
} from "../../shared/types.js";
import * as api from "./api.js";
import { CustomerMemoryTab } from "./components/CustomerMemoryTab.js";
import { DailyRunSheet } from "./components/DailyRunSheet.js";
import { KhataLedgerTab } from "./components/KhataLedgerTab.js";
import { AddCustomerModal, GeniffyConfigModal, RecordJamaModal } from "./components/Modals.js";
import { OrderWorkspace } from "./components/OrderWorkspace.js";
import { RightRail } from "./components/RightRail.js";

const DEMO_STEPS_KEY = "parar_khata_demo_steps";

interface DemoStepState {
  save: boolean;
  returned: boolean;
  retrieve: boolean;
  continueOrder: boolean;
}

function loadDemoSteps(): DemoStepState {
  try {
    const raw = localStorage.getItem(DEMO_STEPS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DemoStepState>;
      return {
        save: Boolean(parsed.save),
        returned: Boolean(parsed.returned),
        retrieve: Boolean(parsed.retrieve),
        continueOrder: Boolean(parsed.continueOrder),
      };
    }
  } catch {
    // ignore storage errors
  }
  return { save: false, returned: false, retrieve: false, continueOrder: false };
}

export function App() {
  const [data, setData] = useState<ShopBootstrapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>("cust_subhashis");
  const [activeTab, setActiveTab] = useState<"order" | "ledger" | "memory" | "daily">("order");

  const [searchQuery, setSearchQuery] = useState("");
  const [filterMode, setFilterMode] = useState<"all" | "baki" | "pending">("all");

  const [showAddCustomer, setShowAddCustomer] = useState(false);
  const [showRecordJama, setShowRecordJama] = useState(false);
  const [showGeniffyModal, setShowGeniffyModal] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [demoSteps, setDemoSteps] = useState<DemoStepState>(() => loadDemoSteps());

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const persistDemoSteps = useCallback((updater: (prev: DemoStepState) => DemoStepState) => {
    setDemoSteps((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem(DEMO_STEPS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const refreshData = useCallback(async () => {
    try {
      const boot = await api.fetchBootstrap();
      setData(boot);
      setLoadError(null);
      setSelectedCustomerId((curr) =>
        boot.customers.some((c) => c.id === curr) ? curr : (boot.customers[0]?.id ?? "")
      );
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load Khata data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  const filteredCustomers = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.customers.filter((cust) => {
      const matchesQuery =
        !q ||
        cust.name.toLowerCase().includes(q) ||
        cust.para.toLowerCase().includes(q) ||
        cust.phone.toLowerCase().includes(q);
      if (!matchesQuery) return false;
      if (filterMode === "baki") return cust.currentBalance > 0;
      if (filterMode === "pending") {
        return data.messages.some((m) => m.customerId === cust.id && m.status === "new");
      }
      return true;
    });
  }, [data, searchQuery, filterMode]);

  const selectedCustomer = useMemo(() => {
    if (!data) return null;
    return data.customers.find((c) => c.id === selectedCustomerId) ?? data.customers[0] ?? null;
  }, [data, selectedCustomerId]);

  const customerPendingMessages = useMemo(() => {
    if (!data || !selectedCustomer) return [];
    return data.messages.filter((m) => m.customerId === selectedCustomer.id && m.status === "new");
  }, [data, selectedCustomer]);

  const customerLedger = useMemo(() => {
    if (!data || !selectedCustomer) return [];
    return data.ledger.filter((l) => l.customerId === selectedCustomer.id);
  }, [data, selectedCustomer]);

  const customerMemories = useMemo(() => {
    if (!data || !selectedCustomer) return [];
    return data.memories.filter((m) => m.customerId === selectedCustomer.id);
  }, [data, selectedCustomer]);

  const totalShopBaki = useMemo(() => {
    if (!data) return 0;
    return data.customers.reduce((sum, c) => sum + c.currentBalance, 0);
  }, [data]);

  const totalPendingMessages = useMemo(() => {
    if (!data) return 0;
    return data.messages.filter((m) => m.status === "new").length;
  }, [data]);

  const pendingDeliveriesCount = useMemo(() => {
    if (!data) return 0;
    return data.deliveries.filter((d) => d.status !== "delivered").length;
  }, [data]);

  const unsyncedCount = useMemo(() => {
    if (!data) return 0;
    return data.memories.filter((m) => !m.syncedToGeniffy).length;
  }, [data]);

  if (loading) {
    return (
      <div className="app-shell" style={{ alignItems: "center", justifyContent: "center", padding: 40 }}>
        <div style={{ fontFamily: "var(--font-serif)", fontSize: 22 }}>Opening Parar Khata...</div>
      </div>
    );
  }

  if (loadError || !data || !selectedCustomer) {
    return (
      <div className="app-shell" style={{ alignItems: "center", justifyContent: "center", padding: 40 }}>
        <div className="panel" style={{ padding: 24, maxWidth: 440, textAlign: "center" }}>
          <h2 style={{ marginTop: 0, fontFamily: "var(--font-serif)" }}>Could not open Khata</h2>
          <p style={{ color: "var(--baki-text)" }}>{loadError || "No customers found."}</p>
          <button type="button" className="btn btn-primary" onClick={refreshData}>
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      {/* Top Shop Masthead */}
      <header className="topbar">
        <div className="brand-block">
          <div className="khata-spine" aria-hidden="true">
            খ
          </div>
          <div>
            <h1 className="brand-title">
              Parar Khata{" "}
              <span style={{ fontWeight: 500, color: "var(--ink-secondary)", fontSize: 16 }}>
                · {data.shop.name}
              </span>
            </h1>
            <div className="brand-sub">
              {data.shop.address} · Shop Space: <span className="mono">{data.shop.geniffySpace}</span>
            </div>
          </div>
        </div>

        <div className="topbar-metrics">
          <div className="metric-chip">
            <span className="metric-label">Total Baki Due</span>
            <span className="metric-value due mono">₹{totalShopBaki.toLocaleString("en-IN")}</span>
          </div>
          <div className="metric-chip">
            <span className="metric-label">Deliveries Pending</span>
            <span className="metric-value mono">{pendingDeliveriesCount}</span>
          </div>
          <div className="metric-chip">
            <span className="metric-label">Pending WhatsApp</span>
            <span className="metric-value mono">{totalPendingMessages}</span>
          </div>
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setActiveTab("daily")}
          >
            <Truck size={14} /> Daily Run Sheet ({pendingDeliveriesCount})
          </button>
          <button
            type="button"
            className={`status-pill ${data.geniffy.connected ? "live" : "mirror"}`}
            onClick={() => setShowGeniffyModal(true)}
            title="Inspect or configure Geniffy memory connection"
          >
            <span className="dot" />
            {data.geniffy.connected ? "Geniffy Cloud Live" : "Geniffy Mirror Mode"}
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowAddCustomer(true)}>
            <UserPlus size={14} /> New Account
          </button>
        </div>
      </header>

      {/* Main 3-Column Shopkeeper Desk */}
      <main className="desk-grid">
        {/* Left Rail: Customer Directory */}
        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Khata Directory</h2>
            <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>{filteredCustomers.length} shown</span>
          </div>

          <div className="search-wrap">
            <input
              className="input-box"
              placeholder="Search name, para, phone..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <div className="filter-row">
              <button
                type="button"
                className={`filter-pill ${filterMode === "all" ? "active" : ""}`}
                onClick={() => setFilterMode("all")}
              >
                All
              </button>
              <button
                type="button"
                className={`filter-pill ${filterMode === "baki" ? "active" : ""}`}
                onClick={() => setFilterMode("baki")}
              >
                Baki Due
              </button>
              <button
                type="button"
                className={`filter-pill ${filterMode === "pending" ? "active" : ""}`}
                onClick={() => setFilterMode("pending")}
              >
                Pending ({totalPendingMessages})
              </button>
            </div>
          </div>

          <div className="customer-list">
            {filteredCustomers.length === 0 ? (
              <div style={{ padding: 18, textAlign: "center", color: "var(--ink-muted)", fontSize: 13 }}>
                No matching khata accounts.
              </div>
            ) : (
              filteredCustomers.map((cust) => {
                const pendingCount = data.messages.filter(
                  (m) => m.customerId === cust.id && m.status === "new"
                ).length;
                const active = cust.id === selectedCustomer.id && activeTab !== "daily";
                return (
                  <button
                    key={cust.id}
                    type="button"
                    className={`customer-row ${active ? "active" : ""}`}
                    onClick={() => {
                      setSelectedCustomerId(cust.id);
                      if (activeTab === "daily") setActiveTab("order");
                    }}
                  >
                    <div>
                      <div className="cust-name">
                        {cust.name}
                        {pendingCount > 0 && <span className="unread-badge">{pendingCount} new</span>}
                      </div>
                      <div className="cust-para">{cust.para}</div>
                    </div>
                    <div className="cust-balance">
                      <div className={`bal-amt mono ${cust.currentBalance > 0 ? "due" : "clear"}`}>
                        ₹{cust.currentBalance.toLocaleString("en-IN")}
                      </div>
                      <div className="bal-label">{cust.currentBalance > 0 ? "Baki" : "Clear"}</div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Center Workspace */}
        <section className="panel">
          <div className="customer-hero">
            <div>
              <h2 className="hero-name">{selectedCustomer.name}</h2>
              <div className="hero-meta">
                <span>{selectedCustomer.para}</span>
                <span>·</span>
                <span className="mono">{selectedCustomer.phone}</span>
                <span className="space-tag">label: {selectedCustomer.customerLabel}</span>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <button type="button" className="btn btn-jama btn-sm" onClick={() => setShowRecordJama(true)}>
                <IndianRupee size={13} /> Record Jama
              </button>
              <div className={`balance-card ${selectedCustomer.currentBalance === 0 ? "clear" : ""}`}>
                <div className="balance-card-label">
                  {selectedCustomer.currentBalance > 0 ? "Pending Baki" : "Account Clear"}
                </div>
                <div className="balance-card-num mono">
                  ₹{selectedCustomer.currentBalance.toLocaleString("en-IN")}
                </div>
              </div>
            </div>
          </div>

          <div className="tabs-bar">
            <button
              type="button"
              className={`tab-btn ${activeTab === "order" ? "active" : ""}`}
              onClick={() => setActiveTab("order")}
            >
              <MessageSquare size={14} /> Order &amp; Recall
              {customerPendingMessages.length > 0 && (
                <span className="tab-count">{customerPendingMessages.length}</span>
              )}
            </button>
            <button
              type="button"
              className={`tab-btn ${activeTab === "ledger" ? "active" : ""}`}
              onClick={() => setActiveTab("ledger")}
            >
              <BookOpen size={14} /> Khata Ledger
              <span className="tab-count">{customerLedger.length}</span>
            </button>
            <button
              type="button"
              className={`tab-btn ${activeTab === "memory" ? "active" : ""}`}
              onClick={() => setActiveTab("memory")}
            >
              <Plus size={14} /> Customer Memory
              <span className="tab-count">{customerMemories.length}</span>
            </button>
            <button
              type="button"
              className={`tab-btn ${activeTab === "daily" ? "active" : ""}`}
              onClick={() => setActiveTab("daily")}
            >
              <Truck size={14} /> Daily Deliveries &amp; Collections
              <span className="tab-count">{pendingDeliveriesCount}</span>
            </button>
          </div>

          {activeTab === "order" && (
            <OrderWorkspace
              key={selectedCustomer.id}
              customer={selectedCustomer}
              catalog={data.catalog}
              pendingMessages={customerPendingMessages}
              onIngestAndParse={async (rawText) => {
                const ingested = await api.ingestWhatsAppMessage({
                  customerId: selectedCustomer.id,
                  rawText,
                  channel: "whatsapp",
                });
                const { draft } = await api.parseWhatsAppDraft({
                  customerId: selectedCustomer.id,
                  rawText,
                });
                await refreshData();
                showToast(`Saved message to ${data.shop.geniffySpace} (${selectedCustomer.customerLabel}).`);
                return { messageId: ingested.message.id, draft };
              }}
              onParseExistingMessage={async (msg: InboxMessage) => {
                const { draft } = await api.parseWhatsAppDraft({
                  customerId: selectedCustomer.id,
                  rawText: msg.rawText,
                });
                showToast(`Recalled ${selectedCustomer.name}'s briefing() & pending ₹${selectedCustomer.currentBalance} due.`);
                return draft;
              }}
              onConfirmOrder={async (payload: {
                items: OrderLineItem[];
                paymentMode: PaymentMode;
                paidNow?: number;
                sourceMessageId?: string;
                rawText?: string;
                promiseNote?: string | null;
                preferenceNotes?: string[];
              }) => {
                await api.confirmOrder({
                  customerId: selectedCustomer.id,
                  ...payload,
                });
                await refreshData();
                showToast(`Order & delivery queued in Khata + Geniffy.`);
              }}
              onRecordPayment={async (payload) => {
                await api.recordPayment({
                  customerId: selectedCustomer.id,
                  ...payload,
                });
                await refreshData();
                showToast(`Recorded ₹${payload.amount} Jama & called Geniffy correct().`);
              }}
              onStepCompleted={(step) => {
                persistDemoSteps((prev) => ({
                  ...prev,
                  save: step === "save" ? true : prev.save,
                  retrieve: step === "retrieve" ? true : prev.retrieve,
                  continueOrder: step === "continue" ? true : prev.continueOrder,
                }));
              }}
            />
          )}

          {activeTab === "ledger" && (
            <KhataLedgerTab
              customer={selectedCustomer}
              entries={customerLedger}
              onOpenJama={() => setShowRecordJama(true)}
            />
          )}

          {activeTab === "memory" && (
            <CustomerMemoryTab
              customer={selectedCustomer}
              memories={customerMemories}
              onAddMemory={async (kind, text) => {
                await api.addCustomerMemory({
                  customerId: selectedCustomer.id,
                  kind,
                  text,
                });
                persistDemoSteps((prev) => ({ ...prev, save: true }));
                await refreshData();
                showToast("Saved dated shopkeeper rule to Geniffy.");
              }}
              onCorrectMemory={async (factId, newText) => {
                await api.correctCustomerMemory({
                  customerId: selectedCustomer.id,
                  factId,
                  newText,
                });
                await refreshData();
                showToast("Updated memory rule via Geniffy correct().");
              }}
              onForgetMemory={async () => {
                const res = await api.forgetCustomerMemory(selectedCustomer.id);
                await refreshData();
                showToast(
                  `Erased ${selectedCustomer.name}'s Geniffy space (${res.removedLocal} notes cleared).`
                );
              }}
            />
          )}

          {activeTab === "daily" && (
            <DailyRunSheet
              deliveries={data.deliveries}
              customers={data.customers}
              memories={data.memories}
              onUpdateDelivery={async (deliveryId: string, status: DeliveryTask["status"]) => {
                await api.updateDeliveryStatus(deliveryId, status);
                await refreshData();
                showToast(`Delivery marked as ${status}.`);
              }}
              onSelectCustomerForJama={(custId: string) => {
                setSelectedCustomerId(custId);
                setShowRecordJama(true);
              }}
            />
          )}
        </section>

        {/* Right Rail */}
        <RightRail
          selectedCustomer={selectedCustomer}
          demoSteps={demoSteps}
          onAskKhata={async (question, scope) => {
            const res = await api.askKhataMemory({
              question,
              scope,
              customerId: selectedCustomer.id,
            });
            if (res.answer) {
              persistDemoSteps((prev) => ({ ...prev, retrieve: true }));
            }
            return res;
          }}
          onReloadShift={() => {
            persistDemoSteps((prev) => ({ ...prev, save: true, returned: true }));
            window.location.reload();
          }}
        />
      </main>

      {/* Modals */}
      {showAddCustomer && (
        <AddCustomerModal
          onClose={() => setShowAddCustomer(false)}
          onCreate={async (input) => {
            const res = await api.createCustomer(input);
            await refreshData();
            setSelectedCustomerId(res.customer.id);
            showToast(`Opened Khata for ${res.customer.name}.`);
          }}
        />
      )}

      {showRecordJama && (
        <RecordJamaModal
          customer={selectedCustomer}
          onClose={() => setShowRecordJama(false)}
          onSave={async (input) => {
            await api.recordPayment({
              customerId: selectedCustomer.id,
              ...input,
            });
            await refreshData();
            showToast(`Recorded ₹${input.amount} Jama & updated Geniffy via correct().`);
          }}
        />
      )}

      {showGeniffyModal && (
        <GeniffyConfigModal
          status={data.geniffy}
          unsyncedCount={unsyncedCount}
          onClose={() => setShowGeniffyModal(false)}
          onConfigure={async (apiKey, region) => {
            const res = await api.configureGeniffy({ apiKey, region });
            await refreshData();
            showToast(res.status.message);
          }}
          onSyncAll={async () => {
            const res = await api.syncGeniffyMemories();
            await refreshData();
            showToast(`Synced ${res.synced} notes to Geniffy Cloud (${res.failed} failed).`);
          }}
          onResetDemo={async () => {
            await api.resetDemoData();
            try {
              localStorage.removeItem(DEMO_STEPS_KEY);
            } catch {
              // ignore
            }
            setDemoSteps({ save: false, returned: false, retrieve: false, continueOrder: false });
            await refreshData();
            showToast("Demo Khata reset to fresh Kolkata shop seed.");
          }}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

export default App;
