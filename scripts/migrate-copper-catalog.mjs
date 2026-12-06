import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import {
  COPPER_CATEGORY, COPPER_SERVING, COPPER_TEA_BOILERS, COPPER_TEA_SKUS,
  LEGACY_COPPER_SERVING, TEA_CATEGORY,
} from "../app/data/copperCatalog.js";

const servingSkus = [
  "101810", "101971", "101972", "101973", "101974", "101975", "101976", "101977",
  "101978", "101979", "101980", "101981", "101982", "101983", "101984", "101985",
  "101986", "101987", "101988", "101989", "102307", "102308", "102309", "102310",
];
const skus = [...servingSkus, ...COPPER_TEA_SKUS];

const [projectId, mode, ...extra] = process.argv.slice(2);
if (!projectId || !["--dry-run", "--apply"].includes(mode) || extra.length) {
  throw new Error("Usage: node --env-file=.env.local scripts/migrate-copper-catalog.mjs <project-id> --dry-run|--apply");
}
const emulator = process.env.FIRESTORE_EMULATOR_HOST;
if (emulator && (!/^127\.0\.0\.1:\d+$/.test(emulator) || !projectId.startsWith("demo-"))) {
  throw new Error("Use a loopback emulator and a demo project ID.");
}
if (!emulator && projectId !== process.env.FIREBASE_ADMIN_PROJECT_ID) {
  throw new Error("Pass the exact FIREBASE_ADMIN_PROJECT_ID for the intended database.");
}

const app = initializeApp(emulator ? { projectId } : {
  projectId,
  credential: cert({
    projectId,
    clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n"),
  }),
});
const db = getFirestore(app);
const products = db.collection("products");

const report = await db.runTransaction(async (transaction) => {
  const snapshots = await Promise.all([
    transaction.get(products.where("sku", "in", skus)),
    transaction.get(products.where("sku", "in", skus.map(Number))),
  ]);
  const docsBySku = new Map(skus.map((sku) => [sku, []]));
  for (const snapshot of snapshots) {
    for (const doc of snapshot.docs) docsBySku.get(String(doc.get("sku"))).push(doc);
  }
  const rows = skus.map((sku) => {
    const tea = COPPER_TEA_SKUS.includes(sku);
    const category = "bakir-urunler";
    const subcategory = tea ? "bakir-cay-kazanlari" : "bakir-sunum-urunleri";
    const fields = {
      category, subcategory,
      main_category: category, sub_category: subcategory,
      categoryKey: COPPER_CATEGORY,
      subcategoryKey: tea ? COPPER_TEA_BOILERS : COPPER_SERVING,
    };
    const matches = docsBySku.get(sku);
    const doc = matches.length === 1 ? matches[0] : null;
    const current = doc?.data();
    const from = current && `${current.categoryKey}/${current.subcategoryKey}`;
    const to = `${fields.categoryKey}/${fields.subcategoryKey}`;
    const recognized = current?.groupKey === "equipment" && (from === to || (tea
      ? current.categoryKey === TEA_CATEGORY && current.subcategoryKey === "tea-machines"
      : current.categoryKey === COPPER_CATEGORY && LEGACY_COPPER_SERVING.includes(current.subcategoryKey)));
    let status = matches.length === 0 ? "missing" : "duplicate";
    if (doc) {
      status = "unexpected-category";
      if (recognized) {
        const changed = Object.entries(fields).some(([field, value]) => current[field] !== value);
        status = changed ? "update" : "unchanged";
      }
    }
    return { sku, doc, from, to, status, fields };
  });

  const blocked = rows.some(({ status }) => status !== "update" && status !== "unchanged");
  if (!blocked && mode === "--apply") {
    for (const { doc, status, fields } of rows) {
      if (status === "update") transaction.update(doc.ref, fields);
    }
  }
  return { blocked, rows: rows.map(({ sku, doc, from, to, status }) => ({
    sku, documentId: doc?.id, from, to, status,
  })) };
}, mode === "--dry-run" ? { readOnly: true } : undefined);

console.table(report.rows);
const updates = report.rows.filter(({ status }) => status === "update").length;
console.log({ projectId, mode, emulator: Boolean(emulator), matched: report.rows.filter((row) => row.documentId).length, updates, blocked: report.blocked });
if (report.blocked) process.exitCode = 1;
