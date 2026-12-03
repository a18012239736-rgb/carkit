"""Tests for fuzzy search and quick-locate in ConfigEditor and ValuationEditor."""
from pathlib import Path
import subprocess

from test_frontend_comparison_state import run_node


ROOT = Path(__file__).resolve().parents[1]


def test_config_editor_fuzzy_search_locate_and_validation_reveal():
    run_node(r"""
let definition;
context.Vue = {
  ref: value => ({value}),
  computed: get => ({get value() { return get(); }}),
  watch() {},
  createApp: options => { definition = options; return {mount() {}, unmount() {}}; },
};
vm.runInContext(fs.readFileSync('ui/config-editor.js', 'utf8'), context);

const {fuzzyMatch, SEARCH_ALIASES} = context.window.ConfigEditor;
assert.strictEqual(fuzzyMatch('360', ['驾驶辅助影像', '#7', '7', SEARCH_ALIASES[7]], '●'), true);
assert.strictEqual(fuzzyMatch('noa', ['辅助驾驶', '#9', '9', SEARCH_ALIASES[9]], '基础L2'), true);
assert.strictEqual(fuzzyMatch('智驾', ['辅助驾驶', '#9', '9', SEARCH_ALIASES[9]], '基础L2'), true);
assert.strictEqual(fuzzyMatch('电尾', ['电动后备箱', '#13', '13', SEARCH_ALIASES[13]], '●'), true);
assert.strictEqual(fuzzyMatch('电吸门', ['电动吸合门', '#11', '11', SEARCH_ALIASES[11]], '✕'), true);
assert.strictEqual(fuzzyMatch('主动格栅', ['主动闭合式进气格栅', '#15', '15', SEARCH_ALIASES[15]], '✕'), true);
assert.strictEqual(fuzzyMatch('座椅 加热', ['座椅加热', '座椅配置', '#36', '36', SEARCH_ALIASES[36]], '●'), true);
assert.strictEqual(fuzzyMatch('空调', ['热泵空调', '空调/冰箱', '#40', '40', SEARCH_ALIASES[40]], '✕'), true);

// Cross-field tokens never bridge into a fake subsequence match.
assert.strictEqual(fuzzyMatch('电调', ['无线充电', '车身调节'], ''), false);
// Numeric token without # does not match unrelated #no tags by substring.
assert.strictEqual(fuzzyMatch('1', ['电动吸合门', '#11', '11', SEARCH_ALIASES[11]], '✕'), false);
assert.strictEqual(fuzzyMatch('#13', ['电动后备箱', '#13', '13', SEARCH_ALIASES[13]], '13.5'), true);
assert.strictEqual(fuzzyMatch('#13', ['纯电续航', '#1', '1', SEARCH_ALIASES[1]], '130km'), false);

const trs = [{style: {display: 'none'}}, {style: {display: ''}}];
let scrolledTo = null, reported = 0, focused = 0;
const invalidInput = {
  dataset: {},
  checkValidity: () => false,
  reportValidity: () => { reported++; return false; },
  scrollIntoView: () => { scrolledTo = 'invalid'; },
  focus: () => { focused++; },
};
const searchInput = {
  dataset: {editorSearch: '1'},
  checkValidity: () => true,
  reportValidity: () => true,
};
const root = {
  classList: {add() {}, remove() {}},
  contains: () => false,
  scrollTo: opts => { scrolledTo = opts; },
  querySelectorAll: sel => {
    if (sel === 'input') return [searchInput, invalidInput];
    if (sel === 'tbody tr') return trs;
    if (sel === 'tbody tr[data-row-key]') return [{dataset: {rowKey: '13'}, offsetTop: 320}];
    return [];
  },
};
const model = {
  trims: [{name: '基础版', price_guide: 10.98}, {name: '高配版', price_guide: 12.98}],
  cells: [
    {no: 7, values: {基础版: '360影像', 高配版: '540影像'}},
    {no: 13, values: {基础版: '✕', 高配版: '感应电动后备箱'}},
    {no: 15, values: {基础版: '✕', 高配版: '●'}},
    {no: 36, values: {基础版: {'主驾加热': '●'}, 高配版: {'主驾加热': '●'}}},
    {no: 40, values: {基础版: '✕', 高配版: '●'}},
  ],
  options: {基础版: ['全景天幕选装包'], 高配版: []},
};
context.window.ConfigEditor.mount(root, {
  model, kind: 'snapshot', review: true, choices: () => [],
  parseSeatAdjust: async () => ({ok: false}),
  updateSnapshot() {}, cascade: (_, e) => e, onChange() {},
});
const editor = definition.setup();
const allGroups = editor.groups.value;
const groupByNo = no => allGroups.find(g => g.rows.some(r => r.cell.no === no));

editor.search.value = '电尾';
assert.strictEqual(editor.matchedRows.value.length, 1);
assert.strictEqual(editor.matchedRows.value[0].cell.no, 13);
assert.strictEqual(editor.groupVisible(groupByNo(13)), true);
assert.strictEqual(editor.groupVisible(groupByNo(7)), false);
assert.strictEqual(editor.metaVisible('options'), false);

editor.search.value = '天幕';
assert.strictEqual(editor.metaVisible('options'), true);
assert.strictEqual(editor.totalMatched.value, 1);

editor.search.value = '电尾';
editor.locateFirst();
assert.strictEqual(editor.locatedKey.value, '13');
assert.strictEqual(editor.search.value, '');
await Promise.resolve();
assert.deepStrictEqual(JSON.parse(JSON.stringify(scrolledTo)), {top: 224, behavior: 'smooth'});

editor.search.value = '空调';
assert.strictEqual(context.window.ConfigEditor.validate(root), false);
assert.strictEqual(editor.search.value, '');
assert.strictEqual(trs[0].style.display, '');
assert.strictEqual(scrolledTo, 'invalid');
assert.strictEqual(reported, 1);

context.window.ConfigEditor.unmount(root);
assert.strictEqual(context.window.ConfigEditor.isMounted(root), false);
""")


def test_valuation_editor_search_locate_and_standalone_fallback():
    script = r"""
const assert = require('assert'), fs = require('fs'), vm = require('vm');
let component;
const context = {
  window: {},
  Vue: {
    ref: value => ({value}),
    computed: fn => ({get value() { return fn(); }}),
    watch() {},
    createApp: def => { component = def; return {mount() {}, unmount() {}}; },
  },
};
vm.createContext(context);
// Load valuation-editor.js ALONE (without ConfigEditor), stubbing groupRows only for setup.
vm.runInContext(fs.readFileSync('ui/valuation-editor.js', 'utf8'), context);
context.window.ConfigEditor = {
  groupRows(rows, getNo) {
    return [
      {name: '基本参数', rows: rows.filter(r => getNo(r) === 1)},
      {name: '外观/防盗', rows: rows.filter(r => [13, 15].includes(getNo(r)))},
      {name: '空调/冰箱', rows: rows.filter(r => getNo(r) === 40)},
    ].filter(g => g.rows.length);
  },
};
const trs = [{style: {display: 'none'}}];
let focused = 0, scrolled = null;
const badNum = {
  value: '',
  checkValidity: () => false,
  scrollIntoView: () => { scrolled = 'badNum'; },
  focus: () => { focused++; },
  reportValidity() {},
};
const root = {
  classList: {add() {}, remove() {}},
  scrollTo: opts => { scrolled = opts; },
  querySelectorAll: sel => {
    if (sel === 'input[type=number]') return [badNum];
    if (sel === 'tbody tr') return trs;
    if (sel === 'tbody tr[data-item-no]') return [{dataset: {itemNo: '13'}, offsetTop: 260}];
    return [];
  },
};
const model = {
  items: [
    {no: 1, rule: 'dynamic', val: null, params: {threshold_km: 50, per_km: 60}},
    {no: 13, rule: 'flat', val: 800, params: {}},
    {no: 15, rule: 'excluded', val: null, params: {}},
    {no: 40, rule: 'flat', val: 1200, params: {}},
  ],
};
const names = {1: '纯电续航', 13: '电动后备箱', 15: '主动闭合式进气格栅', 40: '热泵空调'};
const schema = {1: [{key: 'threshold_km', label: '续航差计价阈值', unit: 'km'}]};

context.window.ValuationEditor.mount(root, model, schema, names);
const editor = component.setup();

editor.search.value = '动态分档';
assert.deepStrictEqual(editor.matchedItems.value.map(i => i.no), [1]);
editor.search.value = '续航差计价阈值';
assert.deepStrictEqual(editor.matchedItems.value.map(i => i.no), [1]);
editor.search.value = '不参与';
assert.deepStrictEqual(editor.matchedItems.value.map(i => i.no), [15]);
editor.search.value = '电尾';
assert.deepStrictEqual(editor.matchedItems.value.map(i => i.no), [13]);
assert.strictEqual(editor.groupVisible(editor.groups.value[0]), false);
assert.strictEqual(editor.groupVisible(editor.groups.value[1]), true);

(async () => {
  editor.locateItem(13);
  assert.strictEqual(editor.locatedNo.value, 13);
  assert.strictEqual(editor.search.value, '');
  await Promise.resolve();
  assert.deepStrictEqual(JSON.parse(JSON.stringify(scrolled)), {top: 164, behavior: 'smooth'});
  editor.search.value = '热泵';
  assert.strictEqual(context.window.ValuationEditor.validate(root), false);
  assert.strictEqual(editor.search.value, '');
  assert.strictEqual(trs[0].style.display, '');
  assert.strictEqual(focused, 1);
  context.window.ValuationEditor.unmount();
})().catch(error => { console.error(error); process.exitCode = 1; });
"""
    result = subprocess.run(['node', '-e', script], cwd=ROOT, text=True, capture_output=True)
    assert result.returncode == 0, result.stderr
