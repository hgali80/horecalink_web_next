const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const plain = value => JSON.parse(JSON.stringify(value));

// Load the actual catalog graph without a Next server or live Firebase access.
function loader(mocks = {}, globals = {}) {
  const cache = new Map();
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const loadedModule = { exports: {} };
    cache.set(file, loadedModule);
    if (file.endsWith('.json')) loadedModule.exports = JSON.parse(fs.readFileSync(file, 'utf8'));
    else {
      const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
        fileName: file,
      }).outputText;
      const localRequire = key => {
        if (Object.hasOwn(mocks, key)) return mocks[key];
        if (!key.startsWith('.') && !key.startsWith('@/')) throw new Error(`Unexpected external dependency: ${key}`);
        let target = key.startsWith('@/') ? path.join(root, key.slice(2)) : path.resolve(path.dirname(file), key);
        if (!path.extname(target)) target += '.js';
        return load(target);
      };
      vm.runInNewContext(source, { exports: loadedModule.exports, module: loadedModule, require: localRequire, URLSearchParams, ...globals,
        console: { error() {} } }, { filename: file });
    }
    return loadedModule.exports;
  }
  return relative => load(path.join(root, relative));
}

const load = loader();
const order = load('app/lib/catalog/productSort.js');
const { CATALOG_GROUP_ORDER } = load('app/lib/catalog/groupOrder.js');
const { categoryMap } = load('app/data/categoryMap.js');
const row = (id, groupKey, sortOrder, extra = {}) => ({ id, groupKey, sortOrder, ...extra });
const ids = products => Array.from(products, product => product.id);

test('all products use equipment, stainless, institutional, then unknown; numeric order inside each', () => {
  const products = [row('i', 'institutional', 1), row('s', 'paslanmaz', 1), row('e10', 'equipment', '10'),
    row('u', 'unknown', 0), row('e2', 'ekipman', '2')];
  assert.deepEqual(ids(products.sort(order.compareProductsByGroupOrder)), ['e2', 'e10', 's', 'i', 'u']);
});

test('every mapped main/subcategory sorts strictly by sortOrder regardless of names', () => {
  for (const [subcategoryKey, category] of Object.entries(categoryMap)) {
    const products = [30, 2, 10].map((sortOrder, index) => ({ id: String(sortOrder), sortOrder,
      subcategoryKey, categoryKey: category.categoryKey, groupKey: category.groupKey, name: String(3 - index) }));
    assert.deepEqual(ids(products.sort(order.compareProductsByCategoryOrder)), ['2', '10', '30'], subcategoryKey);
    assert.equal(order.getProductGroupKey(products[0]), category.groupKey);
  }
});

test('zero is valid; empty/invalid sortOrder does not become zero or use legacy order', () => {
  assert.equal(order.getProductOrderValue({ sortOrder: 0 }), 0);
  for (const sortOrder of [undefined, null, '', ' ', 'bad']) {
    assert.equal(order.getProductOrderValue({ sortOrder, order: 1 }), 999999);
  }
  const products = [row('z', 'equipment', 2, { name: 'Same' }), row('a', 'equipment', 2, { name: 'Same' })];
  assert.deepEqual(ids(products.sort(order.compareProductsByCategoryOrder)), ['a', 'z']);
});

test('moves renumber one complete group, preserving other groups and unrelated fields', () => {
  const products = [row('a', 'equipment', 10, { order: 700, price: 9 }), row('b', 'equipment', 20),
    row('c', 'equipment', 30, { active: false }), row('s', 'stainless-steel', 50)];
  const before = plain(products);
  const moved = order.moveProductToPosition(products, 'c', 1);
  assert.deepEqual(ids(moved), ['c', 'a', 'b', 's']);
  assert.deepEqual(Array.from(moved, p => p.sortOrder), [1, 2, 3, 50]);
  assert.equal(moved.find(p => p.id === 'a').order, 700);
  assert.equal(moved.find(p => p.id === 'a').price, 9);
  assert.equal(moved.find(p => p.id === 'c').active, false);
  assert.equal(moved.find(p => p.id === 's'), products[3]);
  assert.deepEqual(plain(products), before);
  assert.deepEqual(ids(order.moveProductToPosition(moved, 'c', 3)), ['a', 'b', 'c', 's']);
  assert.equal(order.moveProductToPosition(products, 'missing', 1), products);
  assert.equal(order.moveProductToPosition(products, 'a', 1), products);
  assert.equal(order.moveProductToPosition(products, 'a', 1.5), products);
});

test('moves include products beyond the first page and clamp positions within the group', () => {
  const products = Array.from({ length: 240 }, (_, i) => row(String(i), 'equipment', i * 10));
  const moved = order.moveProductToPosition(products, '239', 1);
  assert.equal(moved[0].id, '239');
  assert.equal(moved[239].sortOrder, 240);
  assert.equal(order.moveProductToPosition(moved, '239', 999)[239].id, '239');
});

test('category tree and category image sections keep the same group order in every language', () => {
  const { buildCatalogTree } = load('app/lib/catalog/categoryTree.js');
  const { CATEGORY_GROUPS } = load('app/lib/categoryImages.js');
  assert.deepEqual(plain(CATEGORY_GROUPS), plain(CATALOG_GROUP_ORDER));
  for (const lang of ['tr', 'ru', 'kz', 'en']) {
    assert.deepEqual(Array.from(buildCatalogTree({ lang, t: key => key }), group => group.key), plain(CATALOG_GROUP_ORDER));
  }
});

function apiHarness(initial, { authorized = true, cacheOk = true, failedCommit = false } = {}) {
  const records = new Map(initial.map(product => [product.id, { ...product }]));
  const writes = [];
  let revalidations = 0;
  const collection = { select() { return this; }, doc: id => ({ id }) };
  const adminDb = {
    collection: () => collection,
    async runTransaction(action) {
      const staged = [];
      const result = await action({
        get: async () => ({ docs: [...records].map(([id, data]) => ({ id, data: () => data })) }),
        update: (ref, patch) => staged.push({ id: ref.id, patch }),
      });
      if (failedCommit) throw new Error('Commit failed');
      staged.forEach(({ id, patch }) => Object.assign(records.get(id), patch));
      writes.push(...staged);
      return result;
    },
  };
  const api = loader({
    'next/server': { NextResponse: { json: (body, options = {}) => ({ body, status: options.status || 200 }) } },
    '@/app/lib/server/firebaseAdmin': { authorizeAdminRequest: async (_request, roles) => {
      assert.deepEqual([...roles], ['admin', 'super_admin']);
      return authorized ? { ok: true, adminDb } : { ok: false, response: { status: 403 } };
    } },
    '@/app/lib/server/productPageCache': { revalidatePublicProductPages: () => { revalidations++; return cacheOk; } },
  })('app/api/admin/products/reorder/route.js');
  return { records, writes, get revalidations() { return revalidations; },
    post: body => api.POST({ json: async () => body }) };
}
const initial = [row('a', 'equipment', 10, { order: 77, name: 'Keep' }), row('b', 'equipment', 20, { active: false }),
  row('s', 'stainless-steel', 5)];
const payload = { groups: [{ key: 'equipment', products: [{ id: 'b', expectedSortOrder: 20 }, { id: 'a', expectedSortOrder: 10 }] }] };

test('save changes only sortOrder, includes passive products, and invalidates public caches', async () => {
  const h = apiHarness(initial);
  const response = await h.post(payload);
  assert.equal(response.status, 200);
  assert.equal(h.records.get('b').sortOrder, 1);
  assert.equal(h.records.get('a').sortOrder, 2);
  assert.equal(h.records.get('a').order, 77);
  assert.equal(h.records.get('a').name, 'Keep');
  assert.equal(h.records.get('s').sortOrder, 5);
  assert.ok(h.writes.every(write => Object.keys(write.patch).join() === 'sortOrder'));
  assert.equal(h.revalidations, 1);
});

test('unauthorized and malformed requests cannot write', async () => {
  assert.equal((await apiHarness(initial, { authorized: false }).post(payload)).status, 403);
  for (const body of [null, {}, { groups: [] }, { groups: [{ key: 'unknown', products: [] }] },
    { groups: [payload.groups[0], payload.groups[0]] },
    { groups: [{ key: 'equipment', products: [{ id: 'a', expectedSortOrder: '10' }] }] },
    { groups: [{ key: 'equipment', products: [{ id: 'a', expectedSortOrder: 10 }, { id: 'a', expectedSortOrder: 10 }] }] }]) {
    const h = apiHarness(initial);
    assert.equal((await h.post(body)).status, 400);
    assert.equal(h.writes.length, 0);
  }
});

test('concurrent edits, additions, deletions, incomplete groups and cross-group moves reject atomically', async () => {
  for (const records of [
    initial.map(p => p.id === 'a' ? { ...p, sortOrder: 99 } : p),
    [...initial, row('new', 'equipment', 30)],
    initial.filter(p => p.id !== 'a'),
    initial.map(p => p.id === 'a' ? { ...p, groupKey: 'institutional' } : p),
  ]) {
    const h = apiHarness(records);
    assert.equal((await h.post(payload)).status, 409);
    assert.equal(h.writes.length, 0);
    assert.equal(h.revalidations, 0);
  }
  for (const products of [[{ id: 'a', expectedSortOrder: 10 }],
    [{ id: 'a', expectedSortOrder: 10 }, { id: 's', expectedSortOrder: 5 }]]) {
    const h = apiHarness(initial);
    assert.equal((await h.post({ groups: [{ key: 'equipment', products }] })).status, 409);
    assert.equal(h.writes.length, 0);
  }
});

test('failed commits preserve stored values; cache failure reports a successful save separately', async () => {
  const failed = apiHarness(initial, { failedCommit: true });
  assert.equal((await failed.post(payload)).status, 500);
  assert.equal(failed.records.get('a').sortOrder, 10);
  assert.equal(failed.writes.length, 0);
  const cached = apiHarness(initial, { cacheOk: false });
  const result = await cached.post(payload);
  assert.equal(result.status, 200);
  assert.equal(result.body.cacheRevalidated, false);
  assert.equal(cached.records.get('a').sortOrder, 2);
});

function adminHarness(products) {
  const states = [];
  const dependencies = [];
  let stateIndex = 0;
  let effectIndex = 0;
  let effects = [];
  let tree;
  const saves = [];
  const jsx = (type, props) => ({ type, props });
  const mocks = {
    'react/jsx-runtime': { jsx, jsxs: jsx },
    react: {
      useRef(initial) { return thisRef(initial); },
      useState(initial) {
        const slot = stateIndex++;
        if (!(slot in states)) states[slot] = initial;
        return [states[slot], value => { states[slot] = typeof value === 'function' ? value(states[slot]) : value; }];
      },
      useMemo: callback => callback(),
      useEffect(callback, next) {
        const slot = effectIndex++;
        if (!dependencies[slot] || next.some((value, i) => value !== dependencies[slot][i])) {
          dependencies[slot] = next;
          effects.push(callback);
        }
      },
    },
    'next/image': { default: 'image' }, 'next/link': { default: 'link' },
    'next/navigation': { useRouter: () => ({ back() {} }) },
    'lucide-react': {},
    '@/app/satissitok/services/productService': {
      listProductsAdmin: async () => products.map(product => ({ ...product })),
      getProductsAdminStats: async () => ({ total: products.length }),
      saveProductGroupOrder: async groups => { saves.push(plain(groups)); return { cacheRevalidated: true }; },
    },
  };
  function thisRef(initial) { const slot = stateIndex++; return states[slot] ||= { current: initial }; }
  const listeners = new Map();
  const classes = { add() {}, remove() {} };
  const surface = { innerHeight: 800, scrollBy({ top }) { scrolls.push(top); },
    addEventListener(type, handler) { listeners.set(type, handler); },
    removeEventListener(type) { listeners.delete(type); } };
  const scrolls = [];
  let hit, frame;
  const doc = { elementFromPoint: () => ({ closest: () => hit }), body: { appendChild() {} },
    createElement: () => ({ style: {}, remove() {} }) };
  const Component = loader(mocks, { window: surface, document: doc,
    requestAnimationFrame(fn) { frame = fn; return 1; }, cancelAnimationFrame() { frame = null; } })('app/satissitok/admin/products/page.jsx').default;
  function render() {
    stateIndex = effectIndex = 0;
    tree = Component();
    return tree;
  }
  function nodes(node) {
    if (!node || typeof node !== 'object') return [];
    if (Array.isArray(node)) return node.flatMap(item => nodes(item));
    return [node, ...nodes(node.props?.children)];
  }
  function text(node) {
    if (node == null || typeof node === 'boolean') return '';
    if (typeof node !== 'object') return String(node);
    if (Array.isArray(node)) return node.map(text).join('');
    return text(node.props?.children);
  }
  const find = predicate => {
    const node = nodes(tree).find(predicate);
    assert.ok(node, 'Requested UI control exists');
    return node;
  };
  return {
    render, saves, debug: () => text(tree),
    async ready() { render(); effects.forEach(effect => effect()); effects = []; await new Promise(setImmediate); render(); },
    button: label => find(node => node.type === 'button' && text(node) === label),
    control: label => find(node => node.props?.['aria-label'] === label),
    drag(from, to) {
      const node = find(item => item.props?.['data-product-row'] === from);
      const target = find(item => item.props?.['data-product-row'] === to);
      const row = { ...surface, classList: classes, setPointerCapture() {}, hasPointerCapture: () => false };
      hit = { dataset: { productRow: to, group: target.props['data-group'] }, classList: classes };
      const e = { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 30, clientY: 450,
        currentTarget: row, target: { closest: () => null }, preventDefault() {} };
      node.props.onPointerDown(e);
      listeners.get('pointermove')({ ...e, clientY: 790 });
      frame();
      listeners.get('wheel')({ deltaY: -90, deltaMode: 0, preventDefault() {} });
      listeners.get('pointerup')(e);
      assert.ok(scrolls.some(top => top > 0));
      assert.ok(scrolls.includes(-90));
      assert.equal(listeners.size, 0);
    },
    search: () => find(node => node.type === 'input' && node.props?.placeholder?.startsWith('Ara:')),
    productLinks: () => nodes(tree).filter(node => node.type === 'link' && /\/products\/[^/]+$/.test(node.props?.href || '')
      && !node.props.href.endsWith('/new')).map(node => text(node)),
  };
}

test('admin filters combine group, status and search across all loaded products', async () => {
  const h = adminHarness([
    row('i', 'institutional', 1, { stock_code: 'i', name: 'Institutional', active: true }),
    row('s', 'stainless-steel', 1, { stock_code: 's', name: 'Stainless', active: true }),
    row('a', 'equipment', 10, { stock_code: 'a', name: 'Equipment active', active: true }),
    row('b', 'equipment', 20, { stock_code: 'b', name: 'Equipment passive', active: false }),
  ]);
  await h.ready();
  assert.deepEqual(h.productLinks(), ['Equipment active', 'Equipment passive', 'Stainless', 'Institutional'], h.debug());
  h.button('Ekipman (2)').props.onClick(); h.render();
  h.button('Aktif').props.onClick(); h.render();
  assert.deepEqual(h.productLinks(), ['Equipment active']);
  h.search().props.onChange({ target: { value: 'active' } }); h.render();
  assert.equal(h.control('a grup içi konumu').props.disabled, false);
  h.control('a grup içi konumu').props.onBlur({ target: { value: '2' } }); h.render();
  await h.button('Sıralamayı kaydet').props.onClick(); h.render();
  assert.deepEqual(h.saves[0], [{ key: 'equipment', products: [
    { id: 'b', expectedSortOrder: 20 }, { id: 'a', expectedSortOrder: 10 },
  ] }]);
  h.search().props.onChange({ target: { value: '' } }); h.render();
  h.button('Tum urunler').props.onClick(); h.render();
  assert.deepEqual(h.productLinks(), ['Equipment passive', 'Equipment active']);
  h.control('Ürün grubu');
  h.button('Tümü (4)').props.onClick(); h.render();
  h.button('Paslanmaz (1)').props.onClick(); h.render();
  assert.deepEqual(h.productLinks(), ['Stainless']);
  h.search().props.onChange({ target: { value: 'absent' } }); h.render();
  assert.deepEqual(h.productLinks(), []);
});

test('admin moves and cancels without saving; save uses original sortOrder expectations and new order', async () => {
  const h = adminHarness([
    row('a', 'equipment', 10, { stock_code: 'a', name: 'First' }),
    row('b', 'equipment', 20, { stock_code: 'b', name: 'Second' }),
  ]);
  await h.ready();
  h.control('b yukarı taşı').props.onClick(); h.render();
  assert.deepEqual(h.productLinks(), ['Second', 'First']);
  assert.equal(h.button('Tümü (2)').props.disabled, true);
  assert.equal(h.saves.length, 0);
  h.button('Vazgeç').props.onClick(); h.render();
  assert.deepEqual(h.productLinks(), ['First', 'Second']);
  h.control('b grup içi konumu').props.onBlur({ target: { value: '1' } }); h.render();
  await h.button('Sıralamayı kaydet').props.onClick(); h.render();
  assert.deepEqual(h.saves[0], [{ key: 'equipment', products: [
    { id: 'b', expectedSortOrder: 20 }, { id: 'a', expectedSortOrder: 10 },
  ] }]);
  assert.equal(h.button('Sıralamayı kaydet').props.disabled, true);
  assert.equal(h.button('Tümü (2)').props.disabled, false);
});

test('admin pagination updates visible selections and cross-group drops do nothing', async () => {
  const products = Array.from({ length: 105 }, (_, index) => row(String(index), 'equipment', index + 1,
    { stock_code: String(index), name: `Product ${index}` }));
  products.push(row('s', 'stainless-steel', 1, { stock_code: 's', name: 'Stainless' }));
  const h = adminHarness(products);
  await h.ready();
  assert.equal(h.productLinks().length, 100);
  h.button('100 ürün daha göster').props.onClick(); h.render();
  assert.equal(h.productLinks().length, 106);
  h.button('Görünür listedekileri seç').props.onClick(); h.render();
  assert.equal(h.control('Gorunur listedeki urunleri sec').props.checked, true);
  h.drag('0', 's'); h.render();
  assert.equal(h.button('Sıralamayı kaydet').props.disabled, true);
  h.drag('0', '2'); h.render();
  assert.deepEqual(h.productLinks().slice(0, 3), ['Product 1', 'Product 2', 'Product 0']);
});

test('category and subcategory selections narrow the list and reset when their parent changes', async () => {
  const h = adminHarness([
    row('f', 'equipment', 2, { name: 'Fryer', categoryKey: 'cooking-equipment', itemTypeKey: 'fryers' }),
    row('g', 'equipment', 1, { name: 'Range', categoryKey: 'cooking-equipment', itemTypeKey: 'gas-ranges' }),
    row('s', 'stainless-steel', 1, { name: 'Table', categoryKey: 'worktables' }),
  ]);
  await h.ready();
  const choose = (label, value) => { h.control(label).props.onChange({ target: { value } }); h.render(); };
  choose('Kategori', 'cooking-equipment');
  assert.deepEqual(h.productLinks(), ['Range', 'Fryer']);
  choose('Alt kategori', 'fryers');
  assert.deepEqual(h.productLinks(), ['Fryer']);
  choose('Kategori', 'worktables');
  assert.deepEqual(h.productLinks(), ['Table']);
  assert.throws(() => h.control('Alt kategori'));
  h.button('Ekipman (2)').props.onClick(); h.render();
  assert.equal(h.control('Kategori').props.value, '');
  assert.deepEqual(h.productLinks(), ['Range', 'Fryer']);
});
