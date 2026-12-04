import assert from "node:assert/strict";
import { buildFinancialAggregates, REPORTING_ALLOWED_COLLECTIONS } from "../app/lib/server/erpReportingCore.mjs";

const rows = buildFinancialAggregates({
  sales: [
    { documentDate: "2026-11-28", status: "confirmed", totalAmount: 1000, realizedCostTotal: 650, customerName: "SENTETIK GIZLI AD" },
    { documentDate: "2026-11-28", status: "confirmed", totalAmount: 300 },
    { documentDate: "2026-11-28", status: "cancelled", totalAmount: 900, realizedCostTotal: 100 },
  ],
  purchases: [{ documentDate: "2026-11-28", status: "confirmed", totalAmount: 400, supplierName: "SENTETIK TEDARIKCI" }],
  cashMovements: [
    { movementDate: "2026-11-28", direction: "in", amount: 500, status: "posted", iban: "SENSITIVE" },
    { movementDate: "2026-11-28", direction: "out", amount: 200, status: "posted" },
    { movementDate: "2026-11-28", direction: "in", amount: 50, status: "cancelled" },
  ],
  expenses: [{ expenseDate: "2026-11-28", amount: 80, category: "office" }],
});
assert.equal(rows.length, 1);
assert.equal(rows[0].sales, 1300);
assert.equal(rows[0].purchases, 400);
assert.equal(rows[0].collections, 500);
assert.equal(rows[0].payments, 200);
assert.equal(rows[0].netCashFlow, 300);
assert.equal(rows[0].verifiedGrossProfit, 350);
assert.equal(rows[0].grossProfitDocuments, 1);
assert.equal(rows[0].grossProfitCoverage, 50);
assert.equal(rows[0].expenses, 80);
assert.equal(JSON.stringify(rows).includes("SENTETIK"), false);
assert.equal(JSON.stringify(rows).includes("SENSITIVE"), false);
assert.throws(() => buildFinancialAggregates({ products: [{}] }), /Collection is not allowed/);
assert.ok(!REPORTING_ALLOWED_COLLECTIONS.some((name) => /stock|settings|caris$|bank|commerce|seo/i.test(name)));
console.log("Sentetik ERP raporlama çekirdeği doğrulandı.");
