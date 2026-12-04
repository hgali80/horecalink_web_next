const ALLOWED = new Set([
  "erp_sales",
  "erp_purchases",
  "erp_cari_movements",
  "erp_cash_movements",
  "erp_expenses",
  "erp_document_settlements",
]);

const round2 = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;
const amount = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);
const day = (value) => {
  if (!value) return "";
  if (typeof value === "string") return value.slice(0, 10);
  if (typeof value.toDate === "function") return value.toDate().toISOString().slice(0, 10);
  if (Number.isFinite(value.seconds)) return new Date(value.seconds * 1000).toISOString().slice(0, 10);
  return "";
};

// Only aggregated values leave the process. Never add document, party, bank, or line-item fields here.
export function buildFinancialAggregates(input = {}) {
  const allowedKeys = new Set(["sales", "purchases", "cariMovements", "cashMovements", "expenses", "settlements"]);
  for (const key of Object.keys(input)) {
    if (!allowedKeys.has(key)) throw new Error(`Collection is not allowed: ${key}`);
  }
  const { sales = [], purchases = [], cariMovements = [], cashMovements = [], expenses = [], settlements = [] } = input;
  const buckets = new Map();
  const add = (collection, rows) => {
    if (!ALLOWED.has(collection)) throw new Error(`Collection is not allowed: ${collection}`);
    for (const row of rows) {
      const status = String(row.status || "").toLowerCase();
      if (["cancelled", "canceled", "void", "inactive"].includes(status)) continue;
      const date = day(row.documentDate || row.movementDate || row.expenseDate || row.createdAt);
      if (!date) continue;
      const bucket = buckets.get(date) || {
        date, currency: String(row.currency || "KZT"), sales: 0, purchases: 0,
        collections: 0, payments: 0, receivables: 0, payables: 0,
        expenses: 0, verifiedGrossProfit: 0, grossProfitDocuments: 0,
      };
      const value = amount(row.amount ?? row.totalAmount ?? row.grossTotal ?? row.totals?.gross ?? row.totals?.total);
      if (collection === "erp_sales" && ["confirmed", "completed"].includes(String(row.status).toLowerCase())) {
        bucket.sales += value;
        const cost = Number(row.realizedCostTotal);
        if (Number.isFinite(cost) && row.grossProfitVerifiable !== false) {
          bucket.verifiedGrossProfit += value - cost;
          bucket.grossProfitDocuments += 1;
        }
        const outstanding = row.settlementSummary?.outstandingAmount;
        if (Number.isFinite(Number(outstanding))) bucket.receivables += Number(outstanding);
      } else if (collection === "erp_purchases" && ["confirmed", "completed"].includes(String(row.status).toLowerCase())) {
        bucket.purchases += value;
        const outstanding = row.settlementSummary?.outstandingAmount;
        if (Number.isFinite(Number(outstanding))) bucket.payables += Number(outstanding);
      } else if (collection === "erp_cari_movements") {
        // Party movements can mirror invoice settlements; consume no balance totals to avoid double counting.
      } else if (collection === "erp_cash_movements") {
        if (String(row.direction).toLowerCase() === "in") bucket.collections += value;
        if (String(row.direction).toLowerCase() === "out") bucket.payments += value;
      } else if (collection === "erp_expenses") {
        bucket.expenses += value;
      } else if (collection === "erp_document_settlements") {
        if (String(row.direction).toLowerCase() === "in") bucket.collections += value;
        if (String(row.direction).toLowerCase() === "out") bucket.payments += value;
      }
      buckets.set(date, bucket);
    }
  };
  add("erp_sales", sales);
  add("erp_purchases", purchases);
  add("erp_cari_movements", cariMovements);
  add("erp_cash_movements", cashMovements);
  add("erp_expenses", expenses);
  add("erp_document_settlements", settlements);
  return [...buckets.values()].sort((a, b) => a.date.localeCompare(b.date)).map((row) => ({
    ...Object.fromEntries(Object.entries(row).map(([key, value]) => [key, typeof value === "number" ? round2(value) : value])),
    netCashFlow: round2(row.collections - row.payments),
    grossProfitCoverage: row.sales ? round2((row.grossProfitDocuments / Math.max(1, sales.filter((s) => day(s.documentDate || s.createdAt) === row.date && ["confirmed", "completed"].includes(String(s.status).toLowerCase())).length)) * 100) : 0,
  }));
}

export const REPORTING_ALLOWED_COLLECTIONS = Object.freeze([...ALLOWED]);

