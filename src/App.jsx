import { useState, useEffect } from "react";
import { createClient } from "@supabase/supabase-js";

// ──────────────────────────────────────────────
// Supabase クライアント
// ──────────────────────────────────────────────
const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_KEY
);

// ──────────────────────────────────────────────
// 定数・初期データ
// ──────────────────────────────────────────────
const YEARS = ["2026", "2027", "2028", "2029", "2030"];
const CURRENT_YEAR = "2026";

function makeInitialPaid(year) {
  return {
    mandatory: { total: 10, records: [] },
    carry: {
      totalDays: 18,
      timeUnitHours: 40,
      expiry: `${Number(year) + 2}年度`,
      records: [],
    },
  };
}

const INITIAL_NURSING = {
  totalMinutes: 80 * 60, // 4800分
  records: [],
};

// ──────────────────────────────────────────────
// ユーティリティ
// ──────────────────────────────────────────────
function pad(n) {
  return String(n).padStart(2, "0");
}
function minsToHM(mins) {
  if (mins < 0) return "-" + minsToHM(-mins);
  return `${Math.floor(mins / 60)}時間${pad(mins % 60)}分`;
}
function hoursToHM(h) {
  const m = Math.round(h * 60);
  return minsToHM(m);
}
// 8時間ごとに1日カウントした端数分（時間単位有給）
function timeUnitSummary(records) {
  const timeRecs = records.filter((r) => r.type === "時間");
  const totalHours = timeRecs.reduce((s, r) => s + r.hours, 0);
  const fullDays = Math.floor(totalHours / 8);
  const rem = totalHours % 8;
  return { totalHours, fullDays, rem };
}

// ──────────────────────────────────────────────
// 色・スタイル定数
// ──────────────────────────────────────────────
const C = {
  bg: "#f4f6fa",
  surface: "#ffffff",
  border: "#e0e4ee",
  accent1: "#2563eb", // 有給：青
  accent2: "#d97706", // 子の看護：オレンジ
  mand: "#059669",   // 必須：グリーン
  text: "#1e2535",
  sub: "#6b7280",
  danger: "#dc2626",
};

const tag = (bg, text) => ({
  background: bg + "22",
  color: bg,
  border: `1px solid ${bg}44`,
  borderRadius: 4,
  padding: "2px 8px",
  fontSize: 11,
  fontWeight: 600,
  letterSpacing: "0.04em",
  display: "inline-block",
});

// ──────────────────────────────────────────────
// メインコンポーネント
// ──────────────────────────────────────────────
export default function LeaveManager() {
  const [year, setYear] = useState(CURRENT_YEAR);
  const [tab, setTab] = useState("paid"); // "paid" | "nursing"
  const [paid, setPaid] = useState(() => makeInitialPaid(CURRENT_YEAR));
  const [nursing, setNursing] = useState(INITIAL_NURSING);
  const [loading, setLoading] = useState(true);

  // 有給入力フォーム
  const [paidForm, setPaidForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    category: "carry", // "mandatory" | "carry"
    type: "全休", // "時間" | "半休" | "全休"
    hours: 1,
    note: "",
  });
  // 子の看護入力フォーム
  const [nursingForm, setNursingForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    hours: 0,
    minutes: 30,
    note: "",
  });

  const [showPaidForm, setShowPaidForm] = useState(false);
  const [showNursingForm, setShowNursingForm] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(null); // {area, id}

  // ── 年度変更時：state リセット → Supabase からデータ取得 ──
  useEffect(() => {
    async function fetchRecords() {
      setLoading(true);
      setPaid(makeInitialPaid(year));
      setNursing(INITIAL_NURSING);
      setShowPaidForm(false);
      setShowNursingForm(false);

      const { data: rows, error } = await supabase
        .from("records")
        .select("*")
        .eq("year", year)
        .order("created_at", { ascending: true });

      if (error) {
        console.error("Supabase fetch error:", error);
        setLoading(false);
        return;
      }

      const mandatoryRecords = rows
        .filter((r) => r.area === "mandatory")
        .map((r) => ({ ...JSON.parse(r.data), id: r.id }));

      const carryRecords = rows
        .filter((r) => r.area === "carry")
        .map((r) => ({ ...JSON.parse(r.data), id: r.id }));

      const nursingRecords = rows
        .filter((r) => r.area === "nursing")
        .map((r) => ({ ...JSON.parse(r.data), id: r.id }));

      setPaid((p) => ({
        ...p,
        mandatory: { ...p.mandatory, records: mandatoryRecords },
        carry: { ...p.carry, records: carryRecords },
      }));
      setNursing((n) => ({ ...n, records: nursingRecords }));
      setLoading(false);
    }

    fetchRecords();
  }, [year]);

  // ── 有給計算 ──
  const mandUsed = paid.mandatory.records.reduce((s, r) => s + r.hours, 0);
  const mandRemDays = paid.mandatory.total - mandUsed / 8;
  // 繰越有給：時間/半日/全日 別集計
  const { totalHours: carryTimeHours, fullDays: carryTimeDays, rem: carryTimeRem } =
    timeUnitSummary(paid.carry.records);
  const carryHalfUsed = paid.carry.records.filter((r) => r.type === "半休").length;
  const carryFullUsed = paid.carry.records.filter((r) => r.type === "全休").length;
  // 繰越有給残日数（時間は8h=1日換算）
  const carryUsedDaysEquiv = carryTimeDays + carryHalfUsed * 0.5 + carryFullUsed;
  const carryRemDays = paid.carry.totalDays - carryUsedDaysEquiv;
  const carryTimeRemHours = paid.carry.timeUnitHours - carryTimeHours;

  // 子の看護計算
  const nursingUsedMins = nursing.records.reduce((s, r) => s + r.minutes, 0);
  const nursingRemMins = nursing.totalMinutes - nursingUsedMins;

  // ── 有給追加 ──
  async function addPaidRecord() {
    const hours =
      paidForm.type === "時間"
        ? Number(paidForm.hours)
        : paidForm.type === "半休"
        ? 4
        : 8;
    const recData = {
      date: paidForm.date,
      type: paidForm.type,
      hours,
      note: paidForm.note,
    };

    const { data: inserted, error } = await supabase
      .from("records")
      .insert({
        year,
        area: paidForm.category,
        date: paidForm.date,
        data: JSON.stringify(recData),
      })
      .select()
      .single();

    if (error) {
      console.error("Supabase insert error:", error);
      return;
    }

    const rec = { ...recData, id: inserted.id };
    if (paidForm.category === "mandatory") {
      setPaid((p) => ({
        ...p,
        mandatory: { ...p.mandatory, records: [...p.mandatory.records, rec] },
      }));
    } else {
      setPaid((p) => ({
        ...p,
        carry: { ...p.carry, records: [...p.carry.records, rec] },
      }));
    }
    setShowPaidForm(false);
    setPaidForm((f) => ({ ...f, hours: 1, note: "" }));
  }

  // ── 有給削除 ──
  async function deletePaidRecord(category, id) {
    const { error } = await supabase.from("records").delete().eq("id", id);
    if (error) {
      console.error("Supabase delete error:", error);
      return;
    }

    if (category === "mandatory") {
      setPaid((p) => ({
        ...p,
        mandatory: {
          ...p.mandatory,
          records: p.mandatory.records.filter((r) => r.id !== id),
        },
      }));
    } else {
      setPaid((p) => ({
        ...p,
        carry: {
          ...p.carry,
          records: p.carry.records.filter((r) => r.id !== id),
        },
      }));
    }
    setDeleteConfirm(null);
  }

  // ── 子の看護追加 ──
  async function addNursingRecord() {
    const minutes = Number(nursingForm.hours) * 60 + Number(nursingForm.minutes);
    if (minutes <= 0) return;
    const recData = {
      date: nursingForm.date,
      minutes,
      note: nursingForm.note,
    };

    const { data: inserted, error } = await supabase
      .from("records")
      .insert({
        year,
        area: "nursing",
        date: nursingForm.date,
        data: JSON.stringify(recData),
      })
      .select()
      .single();

    if (error) {
      console.error("Supabase insert error:", error);
      return;
    }

    const rec = { ...recData, id: inserted.id };
    setNursing((n) => ({ ...n, records: [...n.records, rec] }));
    setShowNursingForm(false);
    setNursingForm((f) => ({ ...f, hours: 0, minutes: 30, note: "" }));
  }

  // ── 子の看護削除 ──
  async function deleteNursingRecord(id) {
    const { error } = await supabase.from("records").delete().eq("id", id);
    if (error) {
      console.error("Supabase delete error:", error);
      return;
    }
    setNursing((n) => ({ ...n, records: n.records.filter((r) => r.id !== id) }));
    setDeleteConfirm(null);
  }

  // ────────────────────────────────
  // render
  // ────────────────────────────────
  return (
    <div
      style={{
        minHeight: "100vh",
        background: C.bg,
        color: C.text,
        fontFamily: "'Noto Sans JP', 'Hiragino Sans', sans-serif",
        fontSize: 14,
        paddingBottom: 60,
      }}
    >
      {/* ヘッダー */}
      <div
        style={{
          borderBottom: `1px solid ${C.border}`,
          padding: "20px 24px 0",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
          <div style={{ fontSize: 11, color: C.sub, letterSpacing: "0.12em" }}>
            TOKYO TEISHIN HOSPITAL
          </div>
          <select
            value={year}
            onChange={(e) => setYear(e.target.value)}
            style={{
              background: C.surface,
              border: `1px solid ${C.border}`,
              color: C.text,
              borderRadius: 6,
              padding: "4px 10px",
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {YEARS.map((y) => (
              <option key={y} value={y}>{y}年度</option>
            ))}
          </select>
        </div>
        <div style={{ fontSize: 20, fontWeight: 700, letterSpacing: "-0.01em", marginBottom: 16 }}>
          休暇管理
        </div>
        {/* タブ */}
        <div style={{ display: "flex", gap: 0 }}>
          {[
            { key: "paid", label: "有給休暇", color: C.accent1 },
            { key: "nursing", label: "子の看護休暇", color: C.accent2 },
          ].map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              style={{
                background: "none",
                border: "none",
                borderBottom: tab === t.key ? `2px solid ${t.color}` : "2px solid transparent",
                color: tab === t.key ? t.color : C.sub,
                padding: "8px 20px",
                cursor: "pointer",
                fontSize: 13,
                fontWeight: tab === t.key ? 700 : 400,
                transition: "all 0.15s",
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div style={{ padding: 40, textAlign: "center", color: C.sub, fontSize: 13 }}>
          読み込み中...
        </div>
      ) : (
        <div style={{ padding: "20px 16px", maxWidth: 680, margin: "0 auto" }}>
          {/* ==============================
              有給タブ
          ============================== */}
          {tab === "paid" && (
            <>
              {/* サマリーカード群 */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 20 }}>
                {/* 必須取得 */}
                <SummaryCard
                  color={C.mand}
                  label="今年必須取得"
                  sub="10日（法定5日義務）"
                  main={`残 ${mandRemDays % 1 === 0 ? mandRemDays : mandRemDays.toFixed(1)} 日`}
                  detail={`取得済 ${(mandUsed / 8).toFixed(1)} 日 / 10日`}
                  bar={{ used: mandUsed / 8, total: 10 }}
                />
                {/* 繰越有給残日数 */}
                <SummaryCard
                  color={C.accent1}
                  label="繰越有給（残日数）"
                  sub={`有効期限 ${paid.carry.expiry}`}
                  main={`残 ${carryRemDays % 1 === 0 ? carryRemDays : carryRemDays.toFixed(1)} 日`}
                  detail={`消化 ${carryUsedDaysEquiv.toFixed(1)} 日 / 18日`}
                  bar={{ used: carryUsedDaysEquiv, total: 18 }}
                />
              </div>

              {/* 時間単位有給カード（端数表示） */}
              <div
                style={{
                  background: C.surface,
                  border: `1px solid ${C.border}`,
                  borderLeft: `3px solid ${C.accent1}`,
                  borderRadius: 8,
                  padding: "14px 16px",
                  marginBottom: 20,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div>
                    <div style={{ fontSize: 11, color: C.sub, marginBottom: 4 }}>
                      時間単位有給（繰越分より・上限40時間）
                    </div>
                    <div style={{ fontSize: 22, fontWeight: 700, color: C.accent1 }}>
                      残 {carryTimeRemHours}h
                    </div>
                    <div style={{ fontSize: 12, color: C.sub, marginTop: 2 }}>
                      消化 {carryTimeHours}h / 40h
                    </div>
                  </div>
                  <div
                    style={{
                      background: C.border,
                      borderRadius: 8,
                      padding: "10px 14px",
                      fontSize: 12,
                      lineHeight: 1.8,
                      minWidth: 160,
                    }}
                  >
                    <div style={{ color: C.sub, fontSize: 11, marginBottom: 4 }}>端数（きりの悪い時間）</div>
                    {carryTimeRem > 0 ? (
                      <>
                        <div>
                          <span style={{ color: C.accent1, fontWeight: 700 }}>{carryTimeRem}h</span>
                          <span style={{ color: C.sub }}> 使用中</span>
                        </div>
                        <div style={{ color: C.sub }}>
                          次の1日まで あと{" "}
                          <span style={{ color: C.text }}>{8 - carryTimeRem}h</span>
                        </div>
                        <div style={{ color: C.sub }}>
                          （{carryTimeDays}日 + {carryTimeRem}h 消化）
                        </div>
                      </>
                    ) : (
                      <div style={{ color: C.sub }}>端数なし（{carryTimeDays}日ちょうど）</div>
                    )}
                  </div>
                </div>
                {/* バー */}
                <div
                  style={{
                    marginTop: 12,
                    height: 4,
                    background: C.border,
                    borderRadius: 2,
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      height: "100%",
                      width: `${(carryTimeHours / 40) * 100}%`,
                      background: C.accent1,
                      borderRadius: 2,
                      transition: "width 0.4s",
                    }}
                  />
                </div>
              </div>

              {/* 追加ボタン */}
              <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}>
                <AddButton
                  color={C.accent1}
                  label="有給を記録"
                  onClick={() => setShowPaidForm((v) => !v)}
                />
              </div>

              {/* 入力フォーム */}
              {showPaidForm && (
                <PaidForm
                  form={paidForm}
                  setForm={setPaidForm}
                  onAdd={addPaidRecord}
                  onCancel={() => setShowPaidForm(false)}
                  color={C.accent1}
                  mandColor={C.mand}
                />
              )}

              {/* 履歴 */}
              <Section label="必須取得 履歴" color={C.mand}>
                {paid.mandatory.records.length === 0 ? (
                  <Empty />
                ) : (
                  [...paid.mandatory.records]
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .map((r) => (
                      <RecordRow
                        key={r.id}
                        date={r.date}
                        badge={r.type}
                        badgeColor={C.mand}
                        detail={`${r.hours}h${r.note ? "　" + r.note : ""}`}
                        onDelete={() => setDeleteConfirm({ area: "mandatory", id: r.id })}
                      />
                    ))
                )}
              </Section>

              <Section label="繰越有給 履歴" color={C.accent1} style={{ marginTop: 16 }}>
                {paid.carry.records.length === 0 ? (
                  <Empty />
                ) : (
                  [...paid.carry.records]
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .map((r) => (
                      <RecordRow
                        key={r.id}
                        date={r.date}
                        badge={r.type}
                        badgeColor={
                          r.type === "時間" ? C.accent1 : r.type === "半休" ? "#a78bfa" : C.sub
                        }
                        detail={`${r.hours}h${r.note ? "　" + r.note : ""}`}
                        onDelete={() => setDeleteConfirm({ area: "carry", id: r.id })}
                      />
                    ))
                )}
              </Section>
            </>
          )}

          {/* ==============================
              子の看護タブ
          ============================== */}
          {tab === "nursing" && (
            <>
              {/* サマリー */}
              <div
                style={{
                  background: C.surface,
                  border: `1px solid ${C.border}`,
                  borderLeft: `3px solid ${C.accent2}`,
                  borderRadius: 8,
                  padding: "16px 18px",
                  marginBottom: 20,
                }}
              >
                <div style={{ fontSize: 11, color: C.sub, marginBottom: 6 }}>
                  子の看護休暇 · {year}年度 · 80時間（10日）
                </div>
                <div style={{ display: "flex", alignItems: "flex-end", gap: 24 }}>
                  <div>
                    <div style={{ fontSize: 11, color: C.sub }}>残り</div>
                    <div style={{ fontSize: 28, fontWeight: 700, color: C.accent2, lineHeight: 1.1 }}>
                      {minsToHM(nursingRemMins)}
                    </div>
                  </div>
                  <div style={{ fontSize: 13, color: C.sub }}>
                    <div>合計使用: {minsToHM(nursingUsedMins)}</div>
                    <div>上限: 80時間00分</div>
                  </div>
                </div>
                <div
                  style={{
                    marginTop: 12,
                    height: 6,
                    background: C.border,
                    borderRadius: 3,
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      height: "100%",
                      width: `${Math.min((nursingUsedMins / nursing.totalMinutes) * 100, 100)}%`,
                      background: C.accent2,
                      borderRadius: 3,
                      transition: "width 0.4s",
                    }}
                  />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}>
                <AddButton
                  color={C.accent2}
                  label="子の看護を記録"
                  onClick={() => setShowNursingForm((v) => !v)}
                />
              </div>

              {showNursingForm && (
                <NursingForm
                  form={nursingForm}
                  setForm={setNursingForm}
                  onAdd={addNursingRecord}
                  onCancel={() => setShowNursingForm(false)}
                  color={C.accent2}
                />
              )}

              <Section label="取得履歴" color={C.accent2}>
                {nursing.records.length === 0 ? (
                  <Empty />
                ) : (
                  [...nursing.records]
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .map((r) => (
                      <RecordRow
                        key={r.id}
                        date={r.date}
                        badge={minsToHM(r.minutes)}
                        badgeColor={C.accent2}
                        detail={r.note || ""}
                        onDelete={() => setDeleteConfirm({ area: "nursing", id: r.id })}
                      />
                    ))
                )}
              </Section>
            </>
          )}
        </div>
      )}

      {/* 削除確認モーダル */}
      {deleteConfirm && (
        <Modal onClose={() => setDeleteConfirm(null)}>
          <div style={{ fontSize: 15, marginBottom: 20 }}>この記録を削除しますか？</div>
          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
            <button
              onClick={() => setDeleteConfirm(null)}
              style={btnStyle(C.border, C.text)}
            >
              キャンセル
            </button>
            <button
              onClick={() => {
                if (deleteConfirm.area === "nursing") {
                  deleteNursingRecord(deleteConfirm.id);
                } else {
                  deletePaidRecord(deleteConfirm.area, deleteConfirm.id);
                }
              }}
              style={btnStyle(C.danger, "#fff")}
            >
              削除
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ──────────────────────────────────────────────
// サブコンポーネント
// ──────────────────────────────────────────────

function SummaryCard({ color, label, sub, main, detail, bar }) {
  const pct = bar ? Math.min((bar.used / bar.total) * 100, 100) : 0;
  return (
    <div
      style={{
        background: C.surface,
        border: `1px solid ${C.border}`,
        borderTop: `2px solid ${color}`,
        borderRadius: 8,
        padding: "14px 14px 12px",
      }}
    >
      <div style={{ fontSize: 11, color: C.sub, marginBottom: 2 }}>{label}</div>
      <div style={{ fontSize: 10, color: color + "bb", marginBottom: 8 }}>{sub}</div>
      <div style={{ fontSize: 22, fontWeight: 700, color, lineHeight: 1 }}>{main}</div>
      <div style={{ fontSize: 11, color: C.sub, marginTop: 4 }}>{detail}</div>
      <div
        style={{
          marginTop: 10,
          height: 3,
          background: C.border,
          borderRadius: 2,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${pct}%`,
            background: color,
            borderRadius: 2,
            transition: "width 0.4s",
          }}
        />
      </div>
    </div>
  );
}

function Section({ label, color, children }) {
  return (
    <div style={{ marginTop: 8 }}>
      <div
        style={{
          fontSize: 11,
          fontWeight: 700,
          color: color,
          letterSpacing: "0.08em",
          marginBottom: 8,
          paddingBottom: 6,
          borderBottom: `1px solid ${C.border}`,
        }}
      >
        {label}
      </div>
      {children}
    </div>
  );
}

function RecordRow({ date, badge, badgeColor, detail, onDelete }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        padding: "9px 10px",
        borderBottom: `1px solid ${C.border}22`,
        gap: 10,
      }}
    >
      <div style={{ fontSize: 12, color: C.sub, minWidth: 78 }}>{date}</div>
      <span style={tag(badgeColor)}>{badge}</span>
      <div style={{ fontSize: 12, color: C.sub, flex: 1 }}>{detail}</div>
      <button
        onClick={onDelete}
        style={{
          background: "none",
          border: "none",
          color: C.sub,
          cursor: "pointer",
          fontSize: 16,
          lineHeight: 1,
          padding: "2px 6px",
          borderRadius: 4,
          transition: "color 0.1s",
        }}
        onMouseOver={(e) => (e.target.style.color = C.danger)}
        onMouseOut={(e) => (e.target.style.color = C.sub)}
      >
        ×
      </button>
    </div>
  );
}

function Empty() {
  return (
    <div style={{ color: C.sub, fontSize: 12, padding: "12px 4px" }}>記録なし</div>
  );
}

function AddButton({ color, label, onClick }) {
  return (
    <button
      onClick={onClick}
      style={{
        background: color + "18",
        border: `1px solid ${color}55`,
        color: color,
        borderRadius: 6,
        padding: "8px 16px",
        fontSize: 13,
        fontWeight: 600,
        cursor: "pointer",
        transition: "background 0.15s",
      }}
      onMouseOver={(e) => (e.currentTarget.style.background = color + "30")}
      onMouseOut={(e) => (e.currentTarget.style.background = color + "18")}
    >
      ＋ {label}
    </button>
  );
}

function PaidForm({ form, setForm, onAdd, onCancel, color, mandColor }) {
  const hours =
    form.type === "時間" ? Number(form.hours) : form.type === "半休" ? 4 : 8;
  return (
    <div
      style={{
        background: C.surface,
        border: `1px solid ${C.border}`,
        borderRadius: 8,
        padding: 16,
        marginBottom: 16,
      }}
    >
      <div style={{ fontSize: 12, color: C.sub, marginBottom: 12, fontWeight: 600 }}>
        有給を記録
      </div>

      {/* 区分 */}
      <FormRow label="区分">
        <SegBtn
          options={[
            { value: "mandatory", label: "今年必須（10日）", color: mandColor },
            { value: "carry", label: "繰越有給（18日）", color },
          ]}
          value={form.category}
          onChange={(v) => setForm((f) => ({ ...f, category: v }))}
        />
      </FormRow>

      {/* 種別 */}
      <FormRow label="種別">
        {form.category === "carry" ? (
          <SegBtn
            options={[
              { value: "時間", label: "時間単位", color },
              { value: "半休", label: "半日（4h）", color: "#a78bfa" },
              { value: "全休", label: "全日（8h）", color: C.sub },
            ]}
            value={form.type}
            onChange={(v) => setForm((f) => ({ ...f, type: v }))}
          />
        ) : (
          <SegBtn
            options={[
              { value: "半休", label: "半日（4h）", color: mandColor },
              { value: "全休", label: "全日（8h）", color: mandColor },
            ]}
            value={form.type === "時間" ? "全休" : form.type}
            onChange={(v) => setForm((f) => ({ ...f, type: v }))}
          />
        )}
      </FormRow>

      {/* 時間入力（時間単位のみ） */}
      {form.type === "時間" && form.category === "carry" && (
        <FormRow label="時間数">
          <input
            type="number"
            min={1}
            max={8}
            value={form.hours}
            onChange={(e) => setForm((f) => ({ ...f, hours: e.target.value }))}
            style={inputStyle}
          />
          <span style={{ color: C.sub, marginLeft: 8 }}>時間（1〜8h）</span>
        </FormRow>
      )}

      {/* 日付 */}
      <FormRow label="日付">
        <input
          type="date"
          value={form.date}
          onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
          style={inputStyle}
        />
      </FormRow>

      {/* メモ */}
      <FormRow label="メモ">
        <input
          type="text"
          value={form.note}
          placeholder="任意"
          onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
          style={{ ...inputStyle, width: 200 }}
        />
      </FormRow>

      <div style={{ marginTop: 4, fontSize: 11, color: C.sub }}>
        → {hours}h 消化
      </div>

      <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
        <button onClick={onCancel} style={btnStyle(C.border, C.sub)}>
          キャンセル
        </button>
        <button onClick={onAdd} style={btnStyle(color, "#fff")}>
          記録する
        </button>
      </div>
    </div>
  );
}

function NursingForm({ form, setForm, onAdd, onCancel, color }) {
  return (
    <div
      style={{
        background: C.surface,
        border: `1px solid ${C.border}`,
        borderRadius: 8,
        padding: 16,
        marginBottom: 16,
      }}
    >
      <div style={{ fontSize: 12, color: C.sub, marginBottom: 12, fontWeight: 600 }}>
        子の看護を記録
      </div>

      <FormRow label="日付">
        <input
          type="date"
          value={form.date}
          onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
          style={inputStyle}
        />
      </FormRow>

      <FormRow label="時間">
        <input
          type="number"
          min={0}
          max={9}
          value={form.hours}
          onChange={(e) => setForm((f) => ({ ...f, hours: e.target.value }))}
          style={{ ...inputStyle, width: 56 }}
        />
        <span style={{ color: C.sub, margin: "0 8px" }}>時間</span>
        <input
          type="number"
          min={0}
          max={59}
          step={5}
          value={form.minutes}
          onChange={(e) => setForm((f) => ({ ...f, minutes: e.target.value }))}
          style={{ ...inputStyle, width: 56 }}
        />
        <span style={{ color: C.sub, marginLeft: 8 }}>分</span>
      </FormRow>

      <FormRow label="メモ">
        <input
          type="text"
          value={form.note}
          placeholder="任意"
          onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
          style={{ ...inputStyle, width: 200 }}
        />
      </FormRow>

      <div style={{ marginTop: 4, fontSize: 11, color }}>
        → {Number(form.hours) * 60 + Number(form.minutes)} 分を記録
      </div>

      <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
        <button onClick={onCancel} style={btnStyle(C.border, C.sub)}>
          キャンセル
        </button>
        <button onClick={onAdd} style={btnStyle(color, "#fff")}>
          記録する
        </button>
      </div>
    </div>
  );
}

function FormRow({ label, children }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        marginBottom: 10,
      }}
    >
      <div style={{ fontSize: 11, color: C.sub, width: 52, flexShrink: 0 }}>
        {label}
      </div>
      <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
        {children}
      </div>
    </div>
  );
}

function SegBtn({ options, value, onChange }) {
  return (
    <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          style={{
            background: value === o.value ? o.color + "30" : "transparent",
            border: `1px solid ${value === o.value ? o.color : C.border}`,
            color: value === o.value ? o.color : C.sub,
            borderRadius: 4,
            padding: "4px 10px",
            fontSize: 12,
            cursor: "pointer",
            transition: "all 0.1s",
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Modal({ children, onClose }) {
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "#00000088",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 100,
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: C.surface,
          border: `1px solid ${C.border}`,
          borderRadius: 10,
          padding: 24,
          minWidth: 260,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

const inputStyle = {
  background: "#f4f6fa",
  border: `1px solid ${C.border}`,
  color: C.text,
  borderRadius: 4,
  padding: "5px 10px",
  fontSize: 13,
  width: 130,
};

function btnStyle(bg, color) {
  return {
    background: bg,
    border: "none",
    color,
    borderRadius: 6,
    padding: "8px 16px",
    fontSize: 13,
    cursor: "pointer",
    fontWeight: 600,
  };
}
