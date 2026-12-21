/* carkit 前端逻辑：pywebview js_api 调用 + 表格渲染 */
"use strict";

const ST = {
  checklist: null,
  ladder: null, ladderPath: "",
  snapshot: null, snapshotPath: "",
  valuation: null, valuationPath: "",
  diff: null, diffRevision: 0, pairsRevision: 0, competitorRevision: 0, selfEditorRevision: 0,
  competitorFile: "",
  plan: null,
  leftLadder: null, leftLadderPath: "",
  stage: {trims: [], seriesId: "", model: ""},
};

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));

function setActionBusy(button, busy) {
  if (busy) button.dataset.busy = '1';
  else delete button.dataset.busy;
  syncActionButtons();
}

function syncActionButtons() {
  const ready = (id, enabled, reason) => {
    const button = $(id);
    if (!button) return;
    button.disabled = !!button.dataset.busy || !enabled;
    button.title = button.dataset.busy ? '正在处理，请稍候' : enabled ? '' : reason;
  };
  const stageReady = !!ST.stage?.trims.length && stagePlan().length > 0;
  const stageTools = $('#stage-result-tools');
  if(stageTools) stageTools.hidden = !ST.stage?.trims.length;
  for (const id of ['#btn-stage-preview', '#btn-stage-image', '#btn-stage-export', '#btn-stage-excel'])
    ready(id, stageReady, '请先选择车型，并勾选至少一个输出版型');
  const competitor = $('#diff-mode').value === 'competitor';
  const left = !!$(competitor ? '#diff-left-vehicle' : '#diff-snapshot').value;
  const right = !!ST.ladder && !!$('#diff-ladder').value;
  const box = $('#pairs-editor');
  const pairs = $$('#pairs-editor .pair-row');
  const paired = pairs.length > 0 && pairs.every(row => row.querySelector('.pair-self').value && row.querySelector('.pair-comp').value);
  const loaded = JSON.parse(box.dataset.selfTrims || '[]').length > 0 && JSON.parse(box.dataset.compTrims || '[]').length > 0;
  ready('#diff-edit-self', left, '请先选择左侧车型');
  ready('#delete-self-file', left && !competitor, '请先选择本品配置');
  ready('#review-competitor', right, '请先选择右侧车型');
  ready('#btn-add-pair', left && right && loaded, '请选择两侧车型，等待版型载入');
  ready('#btn-run-diff', left && right && paired, '请选择两侧车型，并添加有效版型配对');
  for (const id of ['#btn-export-result', '#btn-result-excel'])
    ready(id, !!ST.diff?.ok, '请先完成对比；配置或配对变更后需重新对比');
  $('#comparison-action-hint').textContent = !left || !right ? '请选择左右两侧车型，再指定版型配对。' : !paired ? '请添加至少一组有效版型配对。' : ST.diff?.ok ? '结果已生成，可导出 Markdown 或 Excel。' : '版型配对已就绪，点击“开始对比”生成结果。';
  ready('#ppt-save', !$('#ppt-review').hidden && ST.snapshot?.status === '待确认' && $('#ppt-confirm').checked, '请展开完整配置，核对后勾选确认');
  if (window.ComparisonTools) window.ComparisonTools.sync();
  if (window.syncWorkspace) window.syncWorkspace();
}

function invalidateDiff() {
  ST.diff = null;
  $('#diff-result').hidden = true;
  const kpi = $('#diff-kpi-strip');
  if (kpi) { kpi.hidden = true; kpi.innerHTML = ''; }
  $('#diff-status').textContent = '';
  $('#diff-status').className = 'status';
  syncActionButtons();
  return ++ST.diffRevision;
}

function configurationChoices(no, kind='ladder') {
  const base=kind==='snapshot' && no===35 ? ['[待定]'] : ['✕','[待定]'];
  const choices={
    3:['400V','800V'],
    4:Array.from({length:8},(_,i)=>i+16).flatMap(n=>[`R${n}钢轮毂`,`R${n}铝轮毂`]),
    7:['360影像','540影像'],9:['定速巡航','基础L2','高速NOA','城市NOA'],
    11:['●'],12:['手动前备箱','电动前备箱'],13:['●','感应电动后备箱'],14:['●'],15:['●'],16:['●'],
    17:['卤素大灯','LED大灯'],18:['电动天窗','不可开启全景天窗','可开启全景天窗'],19:['●'],
    20:['电调','折叠','加热','电调+折叠','电调+加热','折叠+加热','电调+折叠+加热'],
    24:['●'],25:['塑料','仿皮','真皮','翻毛皮','NAPPA'],26:['手调','电调'],27:['●'],28:['●'],
    30:['HUD','AR-HUD','P-HUD'],31:['流媒体'],32:Array.from({length:10},(_,i)=>`USB/Type-C ${i+1}个`),
    33:['前排50W手机无线充电','前排双50W手机无线充电','前排慢充手机无线充电','前排50W手机无线充电+后排50W手机无线充电','前排50W手机无线充电+后排慢充手机无线充电'],39:['单色','多色'],40:['●'],41:['●'],
    5:Array.from({length:16},(_,i)=>`${i+1}气囊`),
    8:[1,2,3,4,5].map(n=>`${n}颗激光雷达`),
    35:['主驾6向手调+副驾4向手调','主驾6向电调+副驾4向手调','主驾6向电调+副驾4向电调','主驾8向电调+副驾4向电调','主驾10向电调+副驾6向电调'],
    38:[1,2,3,4].map(n=>`${n}车外扬声器`),
    6:['悬架软硬调节','悬架高低调节','悬架软硬+高低调节','空气悬架','魔毯悬架'],
    23:['4G','5G'],34:['织物','仿皮','真皮','翻毛皮','NAPPA真皮'],
    43:['●'],44:['●'],45:['主驾座椅记忆','副驾座椅记忆','前排座椅记忆'],
    46:['主驾腿托','副驾腿托','前排腿托'],47:['主驾腰托','副驾腰托','前排腰托'],
  };
  return choices[no]?base.concat(choices[no]):null;
}

function addConfigurationChoices(root, snapshotCells=null) {
  const seatCells=snapshotCells?root.querySelectorAll('input[data-cell][data-sub]'):root.matches('td[data-no="36"][data-sub]')?[root]:root.querySelectorAll('td[data-no="36"][data-sub]');
  seatCells.forEach(field=>{
    const no=snapshotCells?snapshotCells[+field.dataset.cell].no:+field.dataset.no;
    if(no!==36)return;
    const current=snapshotCells?field.value:field.textContent.trim();
    const container=snapshotCells?field.parentElement:field;
    if(!snapshotCells){field.contentEditable='false';field.textContent='';}
    const stored=snapshotCells?field:document.createElement('input');
    stored.hidden=true;stored.value=current;
    if(!snapshotCells){stored.dataset.configValue='true';container.append(stored);}
    const select=document.createElement('select');
    select.style.cssText='width:100%;min-width:105px';
    [...new Set([current,'✕','●','[待定]'])].forEach(value=>select.add(new Option(value==='✕'?'无配置':value==='●'?'有':value,value)));
    select.value=current;select.onchange=()=>{stored.value=select.value;container.classList.toggle('pending',select.value.includes('[待定]'));};
    container.prepend(select);
  });
  const fields=snapshotCells ? root.querySelectorAll('input[data-cell]') : root.matches('td[data-no]:not([data-sub])') ? [root] : root.querySelectorAll('td[data-no]:not([data-sub])');
  fields.forEach(field=>{
    const no=snapshotCells?snapshotCells[+field.dataset.cell].no:+field.dataset.no;
    if(!snapshotCells && field.querySelector('input[data-step]')) return;
    if(no===1 || no===37){
      const current=snapshotCells?field.value:field.textContent.trim();
      const container=snapshotCells?field.parentElement:field;
      const number=document.createElement('input'); number.type='number'; number.step='1'; number.min='0'; number.style.width='90%';
      const m=String(current).match(/\d+(?:\.\d+)?/); number.value=m?m[0]:'';
      const stored=snapshotCells?field:document.createElement('input'); stored.hidden=true; stored.value=current;
      if(!snapshotCells){field.contentEditable='false';field.textContent='';stored.dataset.configValue='true';container.append(stored);}
      number.oninput=()=>{stored.value=number.value+(no===1?'km':'扬声器');};
      container.prepend(number);
      return;
    }
    if([21,22,29].includes(no)){
      addScreenEditor(field,no,!!snapshotCells);
      return;
    }
    const options=configurationChoices(no,snapshotCells?'snapshot':'ladder');
    if(!options)return;
    const current=snapshotCells?field.value:field.textContent.trim();
    const container=snapshotCells?field.parentElement:field;
    if(!snapshotCells){field.contentEditable='false';field.textContent='';}
    const select=document.createElement('select');
    select.style.cssText='width:100%;min-width:190px';
    const values=[...new Set([current,...options])];
    values.forEach(value=>select.add(new Option(value==='✕'?(no===32?'未注明（按基础接口数）':'无配置'):value==='●'?(no===13?'普通电动后备箱':'有'):value,value)));
    select.add(new Option('自定义填写…','__custom__'));
    const input=snapshotCells?field:document.createElement('input');
    input.value=current;input.hidden=true;
    if(!snapshotCells){input.dataset.configValue='true';container.append(input);}
    container.prepend(select);
    if(no===35){
      const editor=document.createElement('div');
      editor.innerHTML=['主驾','副驾'].map(seat=>`<label>${seat}<select data-seat-mode><option>手调</option><option>电调</option></select><input data-seat-count type="number" min="2" max="30" step="1" placeholder="总方向数" style="width:75px">向</label>`).join('');
      container.append(editor);
      ['主驾','副驾'].forEach((seat,i)=>{
        const match=current.match(new RegExp(seat+'(\\d+)向(手调|电调)'));
        if(match){editor.querySelectorAll('[data-seat-count]')[i].value=match[1];editor.querySelectorAll('[data-seat-mode]')[i].value=match[2];}
      });
      editor.onchange=()=>{
        const counts=[...editor.querySelectorAll('[data-seat-count]')];
        if(counts.some(x=>!x.value||!x.checkValidity()))return;
        input.value=['主驾','副驾'].map((s,i)=>s+counts[i].value+'向'+editor.querySelectorAll('[data-seat-mode]')[i].value).join('+');
        if(![...select.options].some(o=>o.value===input.value))select.add(new Option(input.value,input.value),0);
        select.value=input.value;input.hidden=true;
      };
    }
    select.onchange=()=>{
      input.hidden=select.value==='__custom__'?false:true;
      if(input.hidden)input.value=select.value;
      else input.focus();
      container.classList.remove('pending');
      if(input.value.includes('[待定]'))container.classList.add('pending');
    };
  });
}
function seatSubLabel(sub){
  const m=String(sub).match(/^(主驾|副驾|二排)(通风|加热|按摩|头枕音响)$/);
  return m?`座椅${m[2]} · ${m[1]}`:sub;
}
function configurationOrderKey(no){
  return ({45:36.5,46:35.1,47:35.2,48:22.5})[no] ?? Number(no);
}
function configurationDisplayOrder(items){
  return [...items].sort((a,b)=>configurationOrderKey(a.no)-configurationOrderKey(b.no));
}
function cascadeLadderValues(original,edited){
  const explicit=edited.map((value,i)=>value!==original[i]), result=[...original];
  explicit.forEach((changed,i)=>{
    if(!changed)return;
    result[i]=edited[i];
    for(let j=i+1;j<original.length&&original[j]===original[i];j++)if(!explicit[j])result[j]=edited[i];
  });
  return result;
}
function mirrorParts(value){
  const s=String(value||'');
  return ['电调','折叠','加热'].map(x=>s.includes(x));
}
function mirrorEditorCell(value, attrs){
  const parts=mirrorParts(value);
  return ['电调','折叠','加热'].map((name,i)=>`<label class="compact-choice">${name}<select data-mirror="${attrs}" data-mirror-part="${i}"><option value="✕" ${!parts[i]?'selected':''}>无</option><option value="●" ${parts[i]?'selected':''}>有</option></select></label>`).join('');
}
function addScreenEditor(field,no,isInput){
  const current=isInput?field.value:field.textContent.trim();
  const container=isInput?field.parentElement:field;
  if(!isInput){field.contentEditable='false';field.textContent='';}
  const stored=isInput?field:document.createElement('input');
  stored.hidden=true;stored.value=current;
  if(!isInput){stored.dataset.configValue='true';container.append(stored);}
  const editor=document.createElement('div');
  editor.className='screen-editor';
  editor.style.cssText='display:flex;align-items:center;gap:6px;flex-wrap:wrap';
  editor.innerHTML='<select aria-label="屏幕状态"><option value="present">有</option><option value="absent">无配置</option><option value="pending">待定</option><option value="optional">选装</option></select><input aria-label="屏幕尺寸（英寸）" type="number" min="0.1" max="100" step="0.01" placeholder="尺寸" style="width:85px"><span>英寸</span>'+(no===29?'<label><input type="checkbox">全液晶</label>':'');
  const state=editor.querySelector('select'), size=editor.querySelector('input[type=number]'), lcd=editor.querySelector('input[type=checkbox]');
  const match=current.match(/(\d+(?:\.\d+)?)\s*(?:英寸|吋|寸)/)||current.match(/^[●○]?\s*(\d+(?:\.\d+)?)(?![\d.]|\s*[kK])/);
  state.value=current.includes('[待定]')?'pending':/^(✕|×|无|无配置|-|不适用)$/.test(current)?'absent':match?(current.startsWith('○')?'optional':'present'):'pending';
  if(match)size.value=Number(match[1]);
  if(lcd)lcd.checked=current.includes('全液晶');
  const sync=()=>{
    size.disabled=['absent','pending'].includes(state.value);
    if(lcd)lcd.disabled=size.disabled;
    stored.value=state.value==='absent'?'✕':state.value==='pending'?'[待定]':!size.value||!size.checkValidity()?'[待定]屏幕尺寸未填写':(state.value==='optional'?'○':'')+Number(size.value)+'寸'+(no===29?(lcd.checked?'全液晶仪表':'仪表'):no===21?'中控屏':'副驾娱乐屏');
    container.classList.toggle('pending',stored.value.includes('[待定]'));
  };
  editor.oninput=sync;editor.onchange=sync;
  container.append(editor);
  // Preserve existing values (including optional alternatives) until actually edited.
  size.disabled=['absent','pending'].includes(state.value);
  if(lcd)lcd.disabled=size.disabled;
  if(state.value==='pending'&&!current.includes('[待定]'))stored.value='[待定]'+current;
}
function configurationCellValue(td){
  return td.querySelector('input[data-config-value]')?.value.trim() ?? td.textContent.trim();
}

function updateSnapshotValue(snap,no,name,value,sub=''){
  const cell=snap.cells.find(c=>c.no===no);
  if(!cell)return [];
  const get=n=>sub?(cell.values[n]||{})[sub]:cell.values[n];
  if(get(name)===value)return [];
  const links=cell.links||(cell.links={});
  if(sub&&links[name]&&typeof links[name]==='object')delete links[name][sub];
  else delete links[name];
  const changed=[],queue=[name],seen=new Set();
  while(queue.length){
    const current=queue.shift();
    if(seen.has(current))continue;
    seen.add(current);
    if(sub){
      if(!cell.values[current]||typeof cell.values[current]!=='object')cell.values[current]={};
      cell.values[current][sub]=value;
    }else cell.values[current]=value;
    changed.push(current);
    for(const [child,link] of Object.entries(links)){
      const parent=sub&&link&&typeof link==='object'?link[sub]:link;
      if(parent===current)queue.push(child);
    }
  }
  return changed;
}

// Compatibility boundary for older integrations that extract the linkage helper.
function bindSnapshotEditor() {}

function toast(msg, cls = "") {
  const el = document.createElement("div");
  el.className = "toast-item " + cls;
  el.textContent = msg;
  $("#toast").appendChild(el);
  setTimeout(() => el.remove(), cls === "err" ? 9000 : 4500);
}

async function api(method, ...args) {
  if (!window.pywebview || !window.pywebview.api) {
    toast("pywebview API 未就绪（浏览器直开无后端）", "err");
    throw new Error("api not ready");
  }
  try {
    const res = await window.pywebview.api[method](...args);
    if (res && typeof res === "object" && res.error && res.ok === undefined) {
      throw new Error(res.error);
    }
    if (res && res.ok === false) {
      throw new Error(res.error || "操作失败");
    }
    return res;
  } catch (e) {
    if (e.message !== "api not ready") toast(String(e.message || e || "操作失败"), "err");
    throw e;
  }
}

/* ---------- 导航 ---------- */
const layout = $('#layout');
// 部分 WebView 限制本地存储时，导航仍使用默认布局。
function dockPreference(key, value) {
  try {
    if (value === undefined) return localStorage.getItem(key);
    localStorage.setItem(key, value);
  } catch {
    // 当前窗口仍可切换停靠位置。
  }
}
layout.classList.toggle('dock-left', dockPreference('carkit.dockPosition') !== 'bottom');
const dockPositionToggle = $('#dock-position-toggle');
let dockPositionChanged = false;
const syncDockPositionLabel = () => {
  const label = layout.classList.contains('dock-left') ? '切换为底部居中停靠' : '切换为左侧停靠';
  dockPositionToggle.setAttribute('aria-label', label);
  dockPositionToggle.title = label;
  dockPositionToggle.querySelector('.dock-label').textContent = label;
};
syncDockPositionLabel();
const sidebarCollapsed = dockPreference('carkit.sidebarHidden') === '1';
if (sidebarCollapsed) layout.classList.add('sidebar-collapsed');
function setSidebarHidden(hidden) {
  layout.classList.toggle('sidebar-collapsed', hidden);
  dockPreference('carkit.sidebarHidden', hidden ? '1' : '0');
  $(hidden ? '#sidebar-show' : '#sidebar-hide').focus({preventScroll:true});
}
$('#sidebar-hide').addEventListener('click', () => setSidebarHidden(true));
$('#sidebar-show').addEventListener('click', () => setSidebarHidden(false));
dockPositionToggle.addEventListener('click', async () => {
  const left = !layout.classList.contains('dock-left');
  dockPositionChanged = true;
  layout.classList.toggle('dock-left', left);
  const position = left ? 'left' : 'bottom';
  dockPreference('carkit.dockPosition', position);
  syncDockPositionLabel();
  if (!window.pywebview?.api?.save_dock_position) return;
  dockPositionToggle.disabled = true;
  try {
    await api('save_dock_position', position);
  } catch {
    // api() 已提示写入失败，当前窗口仍沿用所选位置。
  } finally {
    dockPositionToggle.disabled = false;
  }
});
$$(".nav-item").forEach((btn) =>
  btn.addEventListener("click", async () => {
    if (btn.dataset.page === 'valuation' && ST.plan)
      return toast('当前使用方案保存的规则；请先退出方案再修改全局规则。', 'err');
    showPage(btn.dataset.page);
    if (btn.dataset.page === "diff") await refreshDiffSelects();
    if (btn.dataset.page === "scrape") await refreshRawList();
    if (btn.dataset.page === "valuation") await loadCurrentValuation();
  })
);

/* ---------- ① 抓取 ---------- */
async function refreshRawList() {
  ST.historyRevision = (ST.historyRevision || 0) + 1;
  const revision = ST.historyRevision;
  const records = await api('vehicle_history');
  if (revision !== ST.historyRevision) return;
  ST.history = records.sort((a, b) => (b.scraped_at || '').localeCompare(a.scraped_at || ''));
  $('#ladder-raw-select').innerHTML = records.map(r =>
    `<option value="${esc(r.file)}">${esc(r.label)}</option>`).join('');
  const recent = records.filter(r => r.count > 0).slice(0, 4);
  $('#stage-empty').hidden = !!recent.length;
  if (!recent.length) {
    $('#stage-empty h2').textContent = records.length ? '当前记录均无法读取' : '还没有读取记录';
    $('#stage-empty p').textContent = records.length
      ? '可在历史车型中检查文件名，或重新搜索并读取车型。'
      : '搜索车型后，原始配置会自动保存在本机，下次可以直接打开。';
  }
  $('#recent-history').hidden = !recent.length;
  $('#history-all').hidden = recent.length === records.length;
  renderHistoryRows($('#recent-list'), recent, false);
  if ($('#raw-history').open) filterHistory();
}

function filterHistory() {
  const records = ST.history || [];
  const query = $('#history-filter').value.trim().toLowerCase();
  const words = query.split(/\s+/);
  const matches = query ? records.filter(record => {
    const text = (record.label + ' ' + record.file).toLowerCase().replace(/\s/g, '');
    return words.every(word => text.includes(word));
  }) : records;
  $('#history-count').textContent = query ? `匹配 ${matches.length} / ${records.length} 条` : `共 ${records.length} 条`;
  const list = $('#raw-list');
  list.scrollTop = 0;
  renderHistoryRows(list, matches, true);
  if (!matches.length) list.innerHTML = records.length
    ? '<li class="empty">没有匹配的记录，试试其他车型名称或年款。</li>'
    : '<li class="empty">读取车型后，原始配置会自动保存在这里。</li>';
}

function renderHistoryRows(list, records, canDelete) {
  list.innerHTML = records.map((record, index) => {
    const date = record.scraped_at?.slice(0, 16).replace('T', ' ') || '日期未记录';
    const year = record.years?.length ? record.years.join(' / ') + ' 款' : '年款未记录';
    const detail = record.model ? `${year} · ${record.count} 个版型` : '';
    return `<li class="history-row">
      <div><strong>${esc(record.model || record.label)}</strong><div class="dim">${esc(detail)}</div></div>
      <span class="history-date">${esc(date)}</span>
      <button data-history="${index}" aria-label="打开 ${esc(record.label)}" ${record.count ? '' : 'disabled'}>打开阶梯</button>
      ${canDelete ? `<button data-delete-history="${index}" aria-label="删除 ${esc(record.label)}">删除</button>` : ''}
    </li>`;
  }).join('');
  list.querySelectorAll('[data-history]').forEach(button => {
    button.onclick = () => readStage('open_history', records[+button.dataset.history].file);
  });
  list.querySelectorAll('[data-delete-history]').forEach(button => {
    button.onclick = () => removeHistory(records[+button.dataset.deleteHistory]);
  });
}

// 所有读取入口共享一个后端当前车型，避免交叠请求把版型和原始表分属两辆车。
function setStageReading(active) {
  ST.reading = active;
  $('#btn-scrape-open').disabled = active;
  $('#btn-scrape-capture').disabled = active;
  for (const root of $$('#recent-list, #raw-list, #stage-candidates, #capture-filters, #stage-trims, #stage-result-tools, #stage-display-settings, #ladder-visual')) {
    root.inert = active;
  }
}

async function readStage(method, ...args) {
  if (ST.reading) return;
  setStageReading(true);
  const status = $('#scrape-status');
  status.className = 'status';
  status.textContent = method === 'stage_search' ? '正在搜索车型…' : '正在读取配置…';
  status.title = '';
  try {
    const result = await api(method, ...args);
    handleStageResult(result);
    return result;
  } catch (error) {
    status.className = 'status err';
    status.textContent = error.message || '读取失败，请重试';
  } finally {
    setStageReading(false);
  }
}

async function removeHistory(record) {
  if (ST.reading || !window.confirm(`删除历史记录「${record.label}」？\n原始数据移入回收站，已导出的文档保留。`)) return;
  setStageReading(true);
  try {
    const result = await api('remove_vehicle_history', record.file);
    if (result.cleared_stage !== false) {
      ST.stage = {trims: [], seriesId: '', model: ''};
      stageDisplayRevision++;
      document.querySelector('#ladder-visual')?.remove();
      StageDisplaySettings.refresh();
      $('#stage-trims').hidden = true;
      $('#stage-display-settings').hidden = true;
      $('#md-preview').hidden = true;
      $('#md-preview-text').textContent = '';
      $('#raw-inspector').replaceChildren();
      $('#raw-filter').oninput = null;
      $('#scrape-status').textContent = '';
      $('#scrape-status').title = '';
      $('#stage-export-status').textContent = '';
      syncActionButtons();
    }
    if (!ST.plan && $('#diff-vehicle').value === record.file) {
      $('#diff-vehicle').value = '';
      await selectCompetitor();
      $('#diff-status').textContent = '竞品历史已删除，请重新选择';
    }
    await Promise.all([refreshRawList(), refreshDiffSelects()]);
    toast('历史记录已移入回收站', 'ok');
  } catch {
    // api() 已显示错误，保留列表供重试。
  } finally {
    setStageReading(false);
  }
}

$('#history-filter').addEventListener('input', filterHistory);
$('#history-filter').addEventListener('keydown', event => {
  if (event.isComposing) return;
  if (event.key === 'Enter') $('#raw-list [data-history]:enabled')?.click();
  if (event.key === 'Escape' && !event.target.value) {
    $('#raw-history').open = false;
    $('#btn-open-history').focus();
  }
});
$('#btn-open-history').onclick = () => {
  const history = $('#raw-history');
  history.open = !history.open;
};
$('#history-all').onclick = () => { $('#raw-history').open = true; };
$('#raw-history').addEventListener('toggle', () => {
  const open = $('#raw-history').open;
  $('#btn-open-history').setAttribute('aria-expanded', String(open));
  $('#history-toggle-label').textContent = open ? '收起历史' : '历史车型';
  if (open) {
    $('#history-filter').value = '';
    filterHistory();
    $('#history-filter').focus();
    $('#history-filter').select();
  }
});
$('#scrape-series').addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.isComposing) $('#btn-scrape-open').click();
});

$("#btn-scrape-open").addEventListener("click", async () => {
  const button = $('#btn-scrape-open');
  if (button.disabled) return;
  const sid = $("#scrape-series").value.trim();
  if (!sid) return toast("请输入车型名称或汽车之家配置页网址", "err");
  button.textContent = '正在读取…';
  $('#btn-scrape-capture').hidden = true;
  $('#stage-candidates').hidden = true;
  const filters = $('#capture-filters');
  if (filters) { filters.hidden = true; filters.open = false; }
  try {
    await readStage('stage_search', sid, '');
  } finally {
    button.textContent = '搜索车型';
  }
});

$("#btn-scrape-capture").addEventListener("click", async () => {
  const button = $('#btn-scrape-capture');
  if (button.disabled) return;
  button.textContent = '正在读取…';
  try {
    await readStage('stage_continue');
  } finally {
    button.textContent = '验证后继续读取';
  }
});

function handleStageResult(res) {
  $("#btn-scrape-capture").hidden = !res.needs_browser;
  if (res.filters) {
    $('#scrape-status').textContent = '请确认抓取条件。';
    renderCaptureFilters(res.filters);
    return;
  }
  if (res.candidates) {
    const cf = $('#capture-filters'); if (cf) { cf.hidden = true; cf.open = false; }
    $("#stage-candidates").hidden = false;
    $("#stage-candidate-list").innerHTML = res.candidates.map(c => `<button class="candidate" data-sid="${esc(c.id)}">${esc(c.name)}（车系 ${esc(c.id)}）</button>`).join(" ");
    $$(".candidate").forEach(b => b.addEventListener("click", () => readStage('stage_choose_series', b.dataset.sid)));
    $("#scrape-status").textContent = "请选择要抓取的车系";
    return;
  }
  if (res.needs_browser) { $("#scrape-status").textContent = "⚠ " + res.message; $("#scrape-status").className = "status warn"; return; }
  if (!res.ok) { $("#scrape-status").textContent = "✕ " + res.error; $("#scrape-status").className = "status err"; return; }
  $("#stage-candidates").hidden = true;
  $('#raw-history').open=false;
  const filters=$('#capture-filters'); if(filters){filters.open=false;filters.hidden=true;}
  $('#raw-inspector').hidden = true;
  $('#raw-inspector').replaceChildren();
  $('#raw-filter').oninput = null;
  $('#inspect-raw').ariaExpanded = 'false';
  $('#inspect-raw').textContent = '查看完整配置';
  $('#md-preview').hidden = true;
  $('#md-preview-text').textContent = '';
  $('#stage-export-status').textContent = '';
  ST.stage = {trims: res.trims, seriesId: res.series_id, model: res.model};
  StageDisplaySettings.refresh();
  $("#scrape-status").textContent = `已读取 ${res.model} · ${res.trims.length} 个版型 · ${res.rows} 行完整配置`;
  $("#scrape-status").title = res.raw_path || '';
  $("#scrape-status").className = "status ok";
  renderStageTrimEditor();
  if (res.raw_path) refreshRawList();
}

function renderCaptureFilters(filters) {
  $('#stage-candidates').hidden = true;
  let panel = $('#capture-filters');
  if (!panel) { panel=document.createElement('details'); panel.id='capture-filters'; panel.className='card workspace-details'; $('#stage-trims').before(panel); }
  panel.hidden=false; panel.open=true;
  const hint=filters.some(f=>f.values.some(v=>v.exclusive))?'在售年款可多选，停售年款每次选择一个。未勾选的条件不作限制。':'按需选择，可多选。未勾选的条件不作限制。';
  panel.innerHTML='<summary>选择抓取条件</summary><p class="dim">'+hint+'</p>'+filters.map((f,i)=>`<fieldset class="capture-filter"><legend>${esc(f.label)}</legend><div class="capture-options">${f.values.map(v=>`<label class="capture-option"><input type="checkbox" data-filter="${i}" data-value="${esc(v.value)}"><span>${esc(v.label)}</span></label>`).join('')}</div></fieldset>`).join('')+'<div class="capture-actions"><button id="btn-confirm-capture" class="primary">开始抓取</button><span id="capture-filter-status" class="status" role="status" aria-live="polite"></span></div>';
  panel.querySelectorAll('[data-filter]').forEach(input=>input.onchange=()=>{
    if(!input.checked)return;
    const filter=filters[+input.dataset.filter];
    const exclusive=filter.values.find(v=>String(v.value)===input.dataset.value)?.exclusive;
    panel.querySelectorAll(`[data-filter="${input.dataset.filter}"]`).forEach(other=>{
      const otherExclusive=filter.values.find(v=>String(v.value)===other.dataset.value)?.exclusive;
      if(other!==input && (exclusive || otherExclusive))other.checked=false;
    });
  });
  $('#btn-confirm-capture').onclick=async()=>{
    const selected={}; $$('#capture-filters [data-filter]:checked').forEach(x=>(selected[filters[+x.dataset.filter].label] ||= []).push(x.dataset.value));
    const button=$('#btn-confirm-capture'), status=$('#capture-filter-status');
    button.disabled=true; button.textContent='正在抓取…';
    status.className='status'; status.textContent='正在读取配置，请稍候';
    try {
      const result = await readStage('stage_apply_filters', selected);
      if (!result) {
        status.className = 'status err';
        status.textContent = $('#scrape-status').textContent;
        return;
      }
      status.className=result.ok?'status':'status err';
      status.textContent=result.needs_browser ? '请完成浏览器验证后继续' : result.ok?'配置读取完成':result.error || '抓取失败，请重试';
    } catch (error) {
      status.className='status err'; status.textContent=error.message || '抓取失败，请重试';
    } finally { button.disabled=false; button.textContent='开始抓取'; }
  };
}

function renderStageTrimEditor() {
  stageDisplayRevision++;
  ST.stage.exported = false;
  document.querySelector('#ladder-visual')?.remove();
  $("#stage-trims").hidden = false;
  $('#stage-display-settings').hidden = false;
  const trims = ST.stage.trims;
  if(window.StageEditor) { StageEditor.mount($('#stage-trim-editor'), trims); syncActionButtons(); return; }
  const price = t => {
    const m=String(t.price_guide ?? '').replace(/,/g,'').match(/\d+(?:\.\d+)?/);
    return m ? Number(m[0]) : Infinity;
  };
  const order = trims.map((_,i)=>i).sort((a,b)=>price(trims[a])-price(trims[b]) || a-b);
  const root = $('#stage-trim-editor');
  root.dataset.priceOrder = JSON.stringify(order);
  root.innerHTML = `<label class="row">基本版型<select id="stage-primary-base"${order.length ? '' : ' disabled'}>${order.map(i=>`<option value="${i}">${esc(trims[i].name)}（${trims[i].price_guide ?? '待核'}万）</option>`).join('')}</select></label>` + order.map(i => `<div class="stage-trim-row"><label><input type="checkbox" class="stage-use" data-i="${i}" checked> ${esc(trims[i].name)}（${trims[i].price_guide ?? '待核'}万）</label><select class="stage-base" data-i="${i}"><option value="">基本配置</option></select></div>`).join("");
  $('#stage-primary-base').onchange = () => {
    const selected = document.querySelector(`.stage-use[data-i="${$('#stage-primary-base').value}"]`);
    if(selected) selected.checked = true;
    updateStageBases();
  };
  $$(".stage-use").forEach(cb => cb.addEventListener('change', updateStageBases));
  updateStageBases(true);
  syncActionButtons();
}

function updateStageBases(reset=false) {
  const root = $('#stage-trim-editor'), primary = $('#stage-primary-base');
  const priceOrder = JSON.parse(root.dataset.priceOrder || '[]');
  const selected = $$('.stage-use').filter(cb=>cb.checked).map(cb=>+cb.dataset.i);
  if(primary.value === '' || !selected.includes(Number(primary.value)))
    primary.value = String(priceOrder.find(i=>selected.includes(i)) ?? '');
  const order = primary.value === '' ? priceOrder : [Number(primary.value),...priceOrder.filter(i=>i!==Number(primary.value))];
  $$('#stage-trim-editor .stage-trim-row').sort((a,b)=>order.indexOf(+a.querySelector('.stage-use').dataset.i)-order.indexOf(+b.querySelector('.stage-use').dataset.i)).forEach(row=>root.append(row));
  const earlier=[];
  $$('.stage-use').forEach(cb => {
    const i=+cb.dataset.i, sel=document.querySelector(`.stage-base[data-i="${i}"]`), old=sel.value;
    sel.innerHTML='<option value="">基本配置</option>'+earlier.map(j=>`<option value="${j}">${esc(ST.stage.trims[j].name)}</option>`).join('');
    if (reset !== true && old !== '' && [...sel.options].some(o=>o.value===old)) sel.value=old;
    else sel.value=earlier.length ? String(earlier[earlier.length-1]) : '';
    sel.disabled=!cb.checked || !earlier.length;
    if(cb.checked) earlier.push(i);
  });
}

function stagePlan() {
  if(window.StageEditor && $('#stage-trim-editor').__stagePlan) return StageEditor.plan($('#stage-trim-editor'));
  const plan=[]; const selected=new Set($$(".stage-use:checked").map(x=>+x.dataset.i));
  $$(".stage-use").forEach(cb=>{const i=+cb.dataset.i;if(selected.has(i)){const sel=document.querySelector(`.stage-base[data-i="${i}"]`);plan.push({target:i,base:sel&&sel.value!==''?+sel.value:null});}});
  return plan;
}

let stageDisplayRevision = 0;
StageDisplaySettings.mount($('#stage-display-settings'), {api, model: () => ST.stage.model, onSaved() {
  stageDisplayRevision++;
  document.querySelector('#ladder-visual')?.remove();
  $('#md-preview').hidden = true;
  $('#md-preview-text').textContent = '';
  $('#stage-export-status').textContent = '不展示清单已更新，请重新查看或导出配置阶梯。';
  $('#stage-export-status').className = 'status';
  ST.stage.exported = false;
  window.syncWorkspace?.();
}});

const previewButton = document.createElement('button');
previewButton.textContent = '查看配置阶梯图';
previewButton.id = 'btn-stage-preview';
previewButton.className = 'primary';
$('#btn-stage-export').before(previewButton);
previewButton.onclick = async () => {
  const revision = stageDisplayRevision;
  const plan = stagePlan();
  if (previewButton.disabled || previewButton.dataset.busy) return;
  setActionBusy(previewButton, true);
  previewButton.textContent = '正在生成…';
  let res;
  try {
    res = await api('stage_preview', plan);
  } catch {
    return;
  } finally {
    setActionBusy(previewButton, false);
    previewButton.textContent = '查看配置阶梯图';
  }
  if (revision !== stageDisplayRevision) return;
  if (!res.ok) return toast(res.error, 'err');
  document.querySelector('#ladder-visual')?.remove();
  const panel = buildLadderPanel(res);
  enableLadderCardMoves(panel, enableLadderCardDetails(panel, plan));
  $('#stage-result-tools').after(panel);
  panel.querySelector('.close-ladder').onclick = () => { panel.remove(); window.syncWorkspace?.(); };
  window.syncWorkspace?.();
  panel.scrollIntoView({behavior:'smooth', block:'start', inline:'start'});
  panel.querySelector('.ladder-scroll').scrollLeft = 0;
};

function buildLadderPanel(res) {
  const panel = document.createElement('section');
  panel.id = 'ladder-visual';
  panel.className = 'card';
  const list = (items, mode = '') => `<ul>${items.map(x => {
    const text = String(x);
    if (mode === 'removed') {
      return `<li class="ladder-item-removed">${esc(text)}</li>`;
    }
    if (mode === 'added') {
      if (text === '配置相同，仅价格/续航差异。') return `<li class="ladder-item-empty">${esc(text)}</li>`;
      const upgraded = text.match(/^(.+?)([（(]原[\s\S]+[)）])$/);
      if (upgraded) {
        return `<li class="ladder-item-upgraded">${esc(upgraded[1])}<span class="ladder-item-old">${esc(upgraded[2])}</span></li>`;
      }
      return `<li class="ladder-item-added">${esc(text)}</li>`;
    }
    if (mode === 'option') return `<li class="ladder-item-option">${esc(text)}</li>`;
    return `<li class="ladder-item-base">${esc(text)}</li>`;
  }).join('')}</ul>`;
  panel.innerHTML = `<div class="ladder-heading"><h2>配置阶梯</h2><button class="close-ladder">收起</button></div><p class="dim">按所选基准显示配置差异，选装单列。点击卡片上的「完整配置」查看原文；左右移动卡片只调整展示顺序。</p><div class="ladder-scroll"><div class="ladder-sheet"><h3 class="ladder-model">${esc(res.model)}</h3><div class="ladder-columns">${res.columns.map((c, i) => {
    const items = c.display_items ?? c.items, removed = c.removed_items ?? [];
    const mode = c.base == null ? 'base' : 'added';
    return `<article class="ladder-column"><div class="ladder-card-title"><h4>${esc(c.name)}</h4>
      <button type="button" class="ladder-detail-toggle" aria-controls="ladder-trim-detail-${i}" aria-expanded="false">完整配置</button></div>
      <div class="ladder-price">${c.price == null ? '待核' : Number(c.price).toFixed(2)}</div><div class="ladder-card-summary">
      ${items.length || !removed.length ? `<strong>${c.base == null ? '基本配置：' : esc(c.base)+'+：'}</strong>${list(items.length ? items : ['配置相同，仅价格/续航差异。'], mode)}` : ''}
      ${removed.length ? `<strong class="ladder-section-removed">${esc(c.base)}-：</strong>${list(removed, 'removed')}` : ''}
      ${c.options.length ? `<details class="ladder-options"><summary><span>选装配置</span><span class="ladder-option-count">${c.options.length} 项</span></summary>${list(c.options, 'option')}</details>` : ''}</div>
      <div id="ladder-trim-detail-${i}" class="ladder-card-detail table-wrap" role="region" aria-label="${esc(c.name)}完整配置" tabindex="0" hidden></div></article>`;
  }).join('')}</div></div></div>`;
  panel.querySelector('.ladder-heading h2').textContent = res.model + ' · 配置阶梯';
  panel.querySelector('.ladder-model').textContent = `${res.columns.length} 个版型 · 指导价与配置一览`;
  const priceByName = new Map(res.columns.map(col => [col.name, col.price]));
  panel.querySelectorAll('.ladder-column').forEach((card, i) => {
    const c = res.columns[i];
    card.classList.toggle('is-base', c.base == null);
    const badge = document.createElement('span');
    badge.className = 'ladder-badge';
    badge.textContent = c.base == null ? '基础版型' : '差异配置';
    card.prepend(badge);
    const price = card.querySelector('.ladder-price');
    const unit = document.createElement('small');
    unit.textContent = c.price == null ? '指导价待核' : '万元';
    price.append(unit);
    if (c.base != null && c.price != null && Number.isFinite(Number(c.price))) {
      const basePrice = priceByName.get(c.base);
      if (basePrice != null && Number.isFinite(Number(basePrice))) {
        const delta = Number(c.price) - Number(basePrice);
        const pill = document.createElement('span');
        pill.className = 'ladder-price-delta ' + (Math.abs(delta) < 1e-6 ? 'is-even' : delta > 0 ? 'is-up' : 'is-down');
        pill.textContent = Math.abs(delta) < 1e-6 ? '同价' : `${delta > 0 ? '+' : ''}${delta.toFixed(2)} 万`;
        pill.title = `较「${c.base}」指导价差`;
        price.append(pill);
      }
    }
  });
  return panel;
}

function enableLadderCardDetails(panel, plan) {
  const scroll = panel.querySelector('.ladder-scroll');
  let expanded, returnPosition, rawRequest;
  function close(restore = true) {
    if (!expanded) return;
    const {card, button, summary, detail} = expanded;
    expanded = null;
    card.classList.remove('is-expanded');
    summary.hidden = false;
    detail.hidden = true;
    button.textContent = '完整配置';
    button.setAttribute('aria-expanded', 'false');
    if (restore) {
      button.focus({preventScroll:true});
      scroll.scrollLeft = returnPosition.left;
      window.scrollTo(0, returnPosition.top);
      window.syncWorkspace?.();
    }
  }
  panel.querySelectorAll('.ladder-column').forEach((card, i) => {
    const button = card.querySelector('.ladder-detail-toggle');
    const summary = card.querySelector('.ladder-card-summary');
    const detail = card.querySelector('.ladder-card-detail');
    const entry = {card, button, summary, detail};
    button.onclick = async () => {
      if (expanded === entry) return close();
      if (expanded) close(false);
      else returnPosition = {left:scroll.scrollLeft, top:window.scrollY};
      expanded = entry;
      card.classList.add('is-expanded');
      summary.hidden = true;
      detail.hidden = false;
      button.textContent = '收起详情';
      button.setAttribute('aria-expanded', 'true');
      scroll.scrollLeft += card.getBoundingClientRect().left - scroll.getBoundingClientRect().left - 1;
      window.syncWorkspace?.();
      if (detail.querySelector('table')) return;
      detail.innerHTML = '<p class="dim" role="status">正在读取完整配置…</p>';
      rawRequest ||= api('stage_get_raw').catch(error => { rawRequest = null; throw error; });
      try {
        const {raw} = await rawRequest;
        if (panel.isConnected) detail.innerHTML = rawConfigurationTable(raw, [plan[i].target]);
      } catch {
        detail.innerHTML = '<p class="status err" role="status">完整配置读取失败，请收起后重试。</p>';
      }
    };
  });
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape' && expanded) {
      event.preventDefault();
      close();
    }
  });
  return () => close(false);
}

function enableLadderCardMoves(panel, beforeMove) {
  const cards = [...panel.querySelectorAll('.ladder-column')];
  if (cards.length < 2) return;
  const buttons = new Map();
  function refresh() {
    const ordered = [...panel.querySelectorAll('.ladder-column')];
    ordered.forEach((card, i) => {
      const [left, right] = buttons.get(card);
      left.disabled = i === 0;
      right.disabled = i === ordered.length - 1;
    });
  }
  cards.forEach(card => {
    const toolbar = document.createElement('div');
    toolbar.className = 'ladder-card-tools';
    toolbar.append(card.querySelector('.ladder-badge'));
    const controls = document.createElement('div');
    controls.className = 'ladder-card-actions';
    const moves = [-1, 1].map(direction => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = direction < 0 ? '←' : '→';
      button.title = button.ariaLabel = `${card.querySelector('h4').textContent}${direction < 0 ? '左移' : '右移'}一个位置`;
      button.onclick = () => {
        const neighbor = direction < 0 ? card.previousElementSibling : card.nextElementSibling;
        if (!neighbor) return;
        beforeMove?.();
        if (direction < 0) card.parentElement.insertBefore(card, neighbor);
        else card.parentElement.insertBefore(neighbor, card);
        refresh();
        const focus = button.disabled ? moves[direction < 0 ? 1 : 0] : button;
        focus.focus({preventScroll:true});
        focus.scrollIntoView({behavior:'smooth', block:'nearest', inline:'nearest'});
      };
      controls.append(button);
      return button;
    });
    buttons.set(card, moves);
    toolbar.append(controls);
    card.prepend(toolbar);
  });
  refresh();
}
$('#stage-trim-editor').addEventListener('change', () => {
  stageDisplayRevision++;
  ST.stage.exported=false;
  document.querySelector('#ladder-visual')?.remove();
  $('#md-preview').hidden=true;
  $('#stage-export-status').textContent='版型或比较基准已更新，请重新预览或导出。';
  $('#stage-export-status').className='status';
  syncActionButtons();
});

$('#btn-stage-image').onclick = async () => {
  const button = $('#btn-stage-image');
  if (button.disabled || button.dataset.busy) return;
  const revision = stageDisplayRevision;
  const status = $('#stage-export-status');
  setActionBusy(button, true);
  button.textContent = '正在导出…';
  try {
    // 预览中的卡片可能已左右换位。没有预览时，在页面外复用同一套卡片内容。
    let panel = $('#ladder-visual');
    if (!panel) {
      const res = await api('stage_preview', stagePlan());
      if (revision !== stageDisplayRevision) return;
      panel = buildLadderPanel(res);
    }
    const png = StageImage.render(panel);
    const result = await api('stage_export_image', ST.stage.model, png);
    if (result.cancelled) return;
    if (revision !== stageDisplayRevision) {
      return toast('图片已导出至 ' + result.path + '，当前设置已变化，请重新导出。');
    }
    status.textContent = '图片已导出：' + result.path;
    status.className = 'status ok';
    ST.stage.exported = true;
  } catch (error) {
    if (revision !== stageDisplayRevision) return;
    status.textContent = error.message || '图片导出失败，请重试。';
    status.className = 'status err';
  } finally {
    button.textContent = '导出图片';
    setActionBusy(button, false);
  }
};

$("#btn-stage-export").addEventListener("click", async () => {
  const revision = stageDisplayRevision;
  const plan = stagePlan();
  const button = $('#btn-stage-export');
  if (button.disabled || button.dataset.busy) return;
  setActionBusy(button, true);
  try {
    const res = await api('stage_export', plan, ST.stage.model + '-配置阶梯', true);
    if (res.cancelled) return;
    if (revision !== stageDisplayRevision) {
      return toast('已导出：' + res.path + '。车型或展示设置已更新，请重新导出。');
    }
    $('#md-preview').hidden = false;
    $('#md-preview-text').textContent = res.md;
    $('#stage-export-status').textContent = '已导出：' + res.path;
    $('#stage-export-status').className = 'status ok';
    ST.stage.exported = true;
  } catch (error) {
    if (revision !== stageDisplayRevision) return;
    $('#stage-export-status').textContent = error.message || '导出失败，请重试。';
    $('#stage-export-status').className = 'status err';
  } finally {
    setActionBusy(button, false);
  }
});

/* ---------- ② 竞品阶梯 ---------- */
async function loadChecklist() {
  if (!ST.checklist) ST.checklist = await api("checklist");
  return ST.checklist;
}

$("#btn-build-ladder").addEventListener("click", async () => {
  const f = $("#ladder-raw-select").value;
  if (!f) return toast("请先选择已抓取的车型配置", "err");
  const path = await api("workdir_path", "raw", f);
  const m = f.match(/-(\d+)-/);
  const res = await api("build_ladder", path, $("#ladder-model").value, m ? m[1] : "");
  if (res.ok) {
    ST.ladder = res.ladder; ST.ladderPath = res.path; ST.competitorFile = '';
    $("#ladder-info").textContent = `${res.ladder.model} · ${res.ladder.trims.length} 版型 · ${res.path}`;
    renderLadderTable();
    toast("阶梯已生成", "ok");
  }
});

$("#btn-load-ladder").addEventListener("click", async () => {
  const path = await api("open_file_dialog", ["阶梯 (*.json)"]);
  if (!path || path.error) return;
  const res = await api("load_ladder", path);
  if (res.ok) {
    ST.ladder = res.ladder; ST.ladderPath = path; ST.competitorFile = '';
    $("#ladder-info").textContent = path;
    renderLadderTable();
  }
});

$("#btn-save-ladder").addEventListener("click", async () => {
  if (!ST.ladder || !ST.ladderPath) return toast("无阶梯数据", "err");
  collectLadderEdits();
  await api("save_ladder_edit", ST.ladderPath, ST.ladder);
  toast("已保存", "ok");
});

$("#btn-export-ladder-md").addEventListener("click", async () => {
  if (!ST.ladderPath) return toast("先生成/载入阶梯", "err");
  collectLadderEdits();
  await api("save_ladder_edit", ST.ladderPath, ST.ladder);
  const res = await api("build_ladder_md_only", ST.ladderPath).catch(() => null);
  toast(res && res.ok ? "md 已导出: " + res.path : "已保存 JSON（md 随生成时输出于同目录）");
});

function renderLadderTable(target="#ladder-table-wrap", lad=ST.ladder) {
  if (!lad) return;
  const wrap = $(target);
  if(window.ConfigEditor) {
    mountConfigurationEditor(wrap,lad,'ladder');
    return;
  }
  let html = '<table class="grid"><thead><tr><th>#</th><th>配置项</th>';
  html += lad.trims.map((t) => `<th>${esc(t.name)}<br><span class="dim">${esc(t.price_guide ?? "")}万</span></th>`).join("");
  html += "</tr></thead><tbody>";
  for (const [rowIndex,it] of configurationDisplayOrder(lad.items).filter(it=>Number(it.no)!==2).entries()) {
    const serial=rowIndex+1;
    if(it.no===36){
      const bySub=Object.fromEntries((it.subs||[]).map(sr=>[sr.sub,sr.values]));
      ['通风','加热','按摩','头枕音响'].forEach(feature=>{
        html+=`</tr><tr><td class="no">${serial}</td><td>座椅${feature}</td>`;
        html+=it.values.map((_,i)=>{
          const main=(bySub['主驾'+feature]||[])[i]||'✕',副=(bySub['副驾'+feature]||[])[i]||'✕';
          return `<td data-no="36" data-i="${i}" data-seat-cell><label>主驾<select data-seat="主驾${feature}"><option value="✕" ${main==='✕'?'selected':''}>无</option><option value="●" ${main==='●'?'selected':''}>有</option></select></label><label>副驾<select data-seat="副驾${feature}"><option value="✕" ${副==='✕'?'selected':''}>无</option><option value="●" ${副==='●'?'selected':''}>有</option></select></label></td>`;
        }).join('');
      });
      html+=`</tr>`;
      continue;
    }
    if(it.no===20){
      html += `<tr><td class="no">${serial}</td><td>${esc(it.name)}</td>`;
      html += it.values.map((v,i)=>`<td data-no="20" data-i="${i}" data-mirror-cell>${mirrorEditorCell(v,`${i}`)}</td>`).join('');
      html += '</tr>'; continue;
    }
    html += `<tr><td class="no">${serial}</td><td>${esc(it.name)}${it.unmapped ? ' <span class="tag warn">待映射</span>' : ""}</td>`;
    html += it.values.map((v, i) =>
      it.no===1 || it.no===37
        ? `<td data-no="${it.no}" data-i="${i}" class="${cellCls(v)}"><input data-step type="number" min="0" step="1" value="${(String(v).match(/\d+(?:\.\d+)?/)||[''])[0]}"></td>`
        : `<td contenteditable data-no="${it.no}" data-i="${i}" class="${cellCls(v)}">${esc(v)}</td>`).join("");
    html += "</tr>";
    for (const sr of it.subs || []) {
      html += `<tr><td class="no">—</td><td class="dim">${esc(seatSubLabel(sr.sub))}</td>`;
      html += sr.values.map((v, i) =>
        `<td contenteditable data-no="${it.no}" data-sub="${esc(sr.sub)}" data-i="${i}" class="${cellCls(v)}">${esc(v)}</td>`).join("");
      html += "</tr>";
    }
  }
  html += "</tbody></table>";
  wrap.innerHTML = html;
  addConfigurationChoices(wrap);
  wrap.onchange=event=>{
    if(event.target.value==='__custom__')return;
    collectLadderEdits(target,lad); renderLadderTable(target,lad);
  };
  wrap.onfocusout=event=>{
    const cell=event.target.closest('td[data-no]');
    if(cell&&(cell.contentEditable==='true'||event.target.dataset.configValue)){
      collectLadderEdits(target,lad); renderLadderTable(target,lad);
    }
  };
}

function collectLadderEdits(target="#ladder-table-wrap", ladder=ST.ladder) {
  if (!ladder) return;
  if(ConfigEditor.isMounted($(target))) return;
  const originals=new Map(ladder.items.map(it=>[it.no,{values:[...it.values],subs:Object.fromEntries((it.subs||[]).map(sr=>[sr.sub,[...sr.values]]))}]));
  $$(target+" td[data-no]").forEach((td) => {
    const no = +td.dataset.no, i = +td.dataset.i;
    const it = ladder.items.find((x) => x.no === no);
    if (!it) return;
    if (td.dataset.seatCell) {
      td.querySelectorAll('select[data-seat]').forEach(select=>{
        const sr=(it.subs||[]).find(s=>s.sub===select.dataset.seat); if(sr)sr.values[i]=select.value||'✕';
      });
    } else if (td.querySelector('input[data-step]')) {
      const raw=td.querySelector('input[data-step]').value;
      it.values[i]=raw+(no===1?'km':'扬声器');
    } else if (td.dataset.mirrorCell) {
      it.values[i] = ['电调','折叠','加热'].filter((_,p)=>td.querySelector(`select[data-mirror-part="${p}"]`)?.value==='●').join('+') || '✕';
    } else if (td.dataset.sub) {
      const sr = (it.subs || []).find((s) => s.sub === td.dataset.sub);
      if (sr) sr.values[i] = configurationCellValue(td);
    } else {
      it.values[i] = configurationCellValue(td);
    }
  });
  ladder.items.forEach(it=>{
    const old=originals.get(it.no); if(!old)return;
    it.values=cascadeLadderValues(old.values,it.values);
    (it.subs||[]).forEach(sr=>{if(old.subs[sr.sub])sr.values=cascadeLadderValues(old.subs[sr.sub],sr.values);});
  });
}

function cellCls(v) {
  const s = String(v);
  if (s.includes("✕")) return "absent";
  if (s.includes("[待定]") || s.includes("待映射") || s.includes("待赋值")) return "pending";
  return "";
}
const esc = (s) => String(s ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");

/* ---------- ③ 快照 ---------- */
$("#btn-new-snapshot").addEventListener("click", async () => {
  const model = prompt("自产品车型代号（如 T19NG）：");
  if (!model) return;
  const trims = [];
  while (true) {
    const name = prompt(`版型 ${trims.length + 1} 名称（留空结束）：`);
    if (!name) break;
    const price = parseFloat(prompt(`${name} 指导价（万元）：`) || "NaN");
    trims.push({ name, price_guide: isNaN(price) ? null : price });
  }
  if (!trims.length) return toast("至少一个版型", "err");
  const res = await api("new_snapshot", model, trims);
  if (res.ok) {
    ST.snapshot = res.snapshot; ST.snapshotPath = res.path;
    $("#snapshot-info").textContent = res.path;
    renderSnapshot();
    toast("快照已创建，请逐项填写", "ok");
  }
});

$("#btn-load-snapshot").addEventListener("click", async () => {
  const path = await api("open_file_dialog", ["快照 (*.json)"]);
  if (!path || path.error) return;
  const res = await api("load_snapshot", path);
  if (res.ok) {
    ST.snapshot = res.snapshot; ST.snapshotPath = path;
    $("#snapshot-info").textContent = `${res.snapshot.model} ${res.snapshot.version} · ${path}`;
    renderSnapshot();
  }
});

$("#btn-save-snapshot").addEventListener("click", async () => {
  if (ST.snapshot && ST.snapshot.status === "待确认") return toast("请在PPT导入区核对并确认保存", "err");
  if (!ST.snapshot || !ST.snapshotPath) return toast("无快照数据", "err");
  if(!collectSnapshotEdits())return;
  await api("save_snapshot", ST.snapshotPath, ST.snapshot);
  if (ST.snapshotPath.split(/[\\/]/).pop() === $('#diff-snapshot').value) await rebuildPairs();
  toast("快照已保存", "ok");
});

async function renderSnapshot() {
  const snap = ST.snapshot;
  if (!snap) return;
  const cl = await loadChecklist();
  const items = cl.items.filter((it) => !it.merged_into);
  // Fill missing checklist entries so imported drafts remain fully reviewable.
  for(const item of items) if(!snap.cells.some(c=>c.no===item.no)) {
    snap.cells.push({no:item.no,values:Object.fromEntries(snap.trims.map(t=>[t.name,'[待定]'])),basis:''});
  }
  $('#snapshot-trims').replaceChildren();
  mountConfigurationEditor($('#snapshot-table-wrap'),snap,'snapshot',Object.fromEntries(items.map(it=>[it.no,it.name])),true);
}

function collectSnapshotEdits() {
  return ConfigEditor.validate($('#snapshot-table-wrap'));
}

/* ---------- ④ 赋值表 ---------- */
let valuationEditorSchema = {};

$("#diff-toggle-valuation").addEventListener("click", () => {
  showPage('valuation');
});
$("#diff-close-valuation").addEventListener("click", async () => {
  showPage('diff');
  await refreshDiffSelects();
});

async function loadCurrentValuation(force=false) {
  if (ST.valuation && !force) return;
  return runValuationAction(async () => {
    const res = await api("current_valuation");
    if (!res.ok || ST.plan) return;
    ST.valuation = res.valuation;
    ST.valuationPath = res.path;
    valuationEditorSchema = res.editor_schema || {};
    $("#valuation-info").textContent = res.customized ? "当前使用：已保存的自定义规则" : "当前使用：内置默认规则";
    await renderValuation();
  });
}

let valuationEditRevision = 0;

function valuationEdited() {
  valuationEditRevision++;
  $('#valuation-info').textContent = '有未保存的修改，保存后用于对比。';
}

async function runValuationAction(action, {allowEdits = false} = {}) {
  if (ST.plan) return toast('请先退出方案再修改全局规则。', 'err');
  if (ST.valuationBusy) return;
  ST.valuationBusy = true;
  $('#valuation-table-wrap').inert = !allowEdits;
  syncActionButtons();
  try {
    await action();
  } finally {
    ST.valuationBusy = false;
    $('#valuation-table-wrap').inert = false;
    syncActionButtons();
  }
}

async function saveCurrentValuation(exportExcel) {
  const model = ST.valuation;
  if (!model) return toast("赋值规则尚未载入", "err");
  if (!collectValuationEdits()) return;
  const revision = valuationEditRevision;
  const saved = await api("save_current_valuation", model);
  if (!saved.ok) return;
  if (!ST.plan) invalidateDiff();
  // A save response describes the submitted values, not edits typed while it was pending.
  if (model === ST.valuation && revision === valuationEditRevision) {
    ST.valuation = saved.valuation;
    ST.valuationPath = saved.path;
    ValuationEditor.replaceModel(saved.valuation);
    $('#valuation-info').textContent = '已保存，后续对比默认使用此规则。';
  }
  let message = '赋值规则已保存并立即生效';
  if (exportExcel) {
    const result = await api("make_valuation_template");
    if (!result.ok) return;
    message = '规则已保存并应用，Excel 已导出：\n' + result.path;
  }
  if (revision !== valuationEditRevision) message += '\n保存期间的修改尚未保存。';
  toast(message, 'ok');
}

$("#btn-make-template").addEventListener("click", () =>
  runValuationAction(() => saveCurrentValuation(true), {allowEdits: true}));

$("#btn-load-valuation").addEventListener("click", () => runValuationAction(async () => {
  const path = await api("open_file_dialog", ["赋值表 (*.xlsx;*.json)"]);
  if (!path || path.error || ST.plan) return;
  const res = await api("load_valuation", path);
  if (res.ok && !ST.plan) {
    ST.valuation = res.valuation;
    valuationEditorSchema = res.editor_schema || valuationEditorSchema;
    $("#valuation-info").textContent = "已导入，点击“保存并立即应用”后生效：" + path;
    await renderValuation();
  }
}));

$("#btn-save-valuation").addEventListener("click", () =>
  runValuationAction(() => saveCurrentValuation(false), {allowEdits: true}));

$("#btn-reset-valuation").addEventListener("click", () => runValuationAction(async () => {
  if (!window.confirm("恢复所有内置默认赋值？已保存的自定义规则将被移除。")) return;
  const res = await api("reset_current_valuation");
  if (!res.ok || ST.plan) return;
  ST.valuation = res.valuation;
  ST.valuationPath = res.path;
  valuationEditorSchema = res.editor_schema || {};
  invalidateDiff();
  $("#valuation-info").textContent = "已恢复内置默认规则";
  await renderValuation();
  toast("已恢复内置默认赋值", "ok");
}));

async function renderValuation() {
  const v = ST.valuation;
  if (!v) return;
  const cl = await loadChecklist();
  if (v !== ST.valuation) return;
  const nameByNo = {};
  for (const it of cl.items) nameByNo[it.no] = it.md_name || it.name;
  ValuationEditor.mount($("#valuation-table-wrap"), v, valuationEditorSchema, nameByNo, valuationEdited);
}

function collectValuationEdits() {
  if (!ST.valuation) return false;
  if(!ValuationEditor.validate($("#valuation-table-wrap"))) {
    toast('请填写大于等于0的有效数字', 'err');
    return false;
  }
  return true;
}

/* ---------- ⑤ 对比 ---------- */
async function refreshDiffSelects() {
  if (ST.plan) { syncActionButtons(); return; }
  ST.selectsRevision = (ST.selectsRevision || 0) + 1;
  const revision = ST.selectsRevision;
  const [snaps, vals, history] = await Promise.all([
    api("list_files", "快照"), api("list_files", "赋值"), api('vehicle_history'),
  ]);
  if (ST.plan || revision !== ST.selectsRevision) return;
  const previousSelf = $('#diff-snapshot').value;
  const previousLeft = $('#diff-left-vehicle').value;
  const previousValuation = $('#diff-valuation').value;
  const snapshots = snaps.filter(f => f.endsWith('.json'));
  fillSelect('#diff-snapshot', snapshots, snapshots.length ? '' : '请先导入或添加本品');
  fillSelect("#diff-valuation", vals.filter(f=>(f.endsWith('.json') || f.endsWith('.xlsx')) && f !== '当前赋值规则.json'), "当前已保存赋值规则（默认）");
  const sel = $('#diff-vehicle'); const previous = sel.value;
  sel.innerHTML = '<option value="">请选择已抓取的竞品</option>' +
    history.filter(r => r.count !== 0).map(r => `<option value="${esc(r.file)}">${esc(r.label)}</option>`).join('');
  if ([...sel.options].some(o=>o.value===previous)) sel.value=previous;
  const left=$('#diff-left-vehicle'), oldLeft=left.value;
  left.innerHTML=sel.innerHTML;
  if([...left.options].some(o=>o.value===oldLeft)) left.value=oldLeft;
  const selfChanged = $('#diff-mode').value === 'competitor' ? left.value !== previousLeft : $('#diff-snapshot').value !== previousSelf;
  if (selfChanged) {
    clearComparisonSelf();
    await rebuildPairs();
    if (ST.plan || revision !== ST.selectsRevision) return;
  }
  if ($('#diff-valuation').value !== previousValuation) invalidateDiff();
  if (sel.value !== ST.competitorFile || (sel.value && !ST.ladder)) await selectCompetitor();
  syncActionButtons();
}
function fillSelect(sel, files, placeholder) {
  const el = $(sel);
  const previous = el.value;
  el.innerHTML = (placeholder ? `<option value="">${placeholder}</option>` : "") +
    files.map((f) => `<option value="${esc(f)}">${esc(f)}</option>`).join("");
  if([...el.options].some(o=>o.value===previous)) el.value=previous;
}

$("#diff-snapshot").addEventListener("change", rebuildPairs);
$('#diff-left-vehicle').addEventListener('change', async()=>{ clearComparisonSelf(); await rebuildPairs(); });
$('#diff-mode').addEventListener('change', async()=>{
  const competitor=$('#diff-mode').value==='competitor';
  $('#diff-left-vehicle').hidden=!competitor; $('#diff-snapshot').hidden=competitor;
  $('#delete-self-file').hidden=competitor;
  $('#diff-edit-self').textContent=competitor?'修改左侧竞品配置':'修改当前本品配置';
  $('#diff-save-self').textContent=competitor?'保存左侧竞品修正':'保存本品修正';
  hideComparisonEditors(); invalidateDiff();
  await rebuildPairs();
});
$("#diff-ladder").addEventListener("change", rebuildPairs);
$('#diff-valuation').addEventListener('change',invalidateDiff);

async function rebuildPairs() {
  const revision = ++ST.pairsRevision;
  invalidateDiff();
  const box = $("#pairs-editor");
  box.querySelectorAll(".pair-row").forEach((r) => r.remove());
  box.dataset.selfTrims = '[]';
  box.dataset.compTrims = '[]';
  box.dataset.guidePrices = '{}';
  syncActionButtons();
  const competitor=$('#diff-mode').value==='competitor';
  const [sn, ld] = [competitor ? $('#diff-left-vehicle').value : $("#diff-snapshot").value, $("#diff-ladder").value];
  if (!sn || !ld) return;
  const plan = ST.plan;
  async function leftTrims() {
    if (competitor && !plan) return (await api('prepare_competitor', sn)).ladder.trims;
    const path = plan ? plan.paths.left : await api('workdir_path', '快照', sn);
    const loaded = await api(competitor ? 'load_ladder' : 'load_snapshot', path);
    return (competitor ? loaded.ladder : loaded.snapshot).trims;
  }
  async function rightTrims() {
    // 刚选中的竞品已经带回版型，避免再次传输完整原始配置。
    if (!plan && ST.ladder?.trims && ST.ladderPath?.split(/[\\/]/).pop() === ld) {
      return ST.ladder.trims;
    }
    const path = plan ? plan.paths.right : await api('workdir_path', '阶梯', ld);
    return (await api('load_ladder', path)).ladder.trims;
  }
  const [left, right] = await Promise.all([leftTrims(), rightTrims()]);
  if (revision !== ST.pairsRevision) return;
  const st = left.map(t => t.name);
  const ct = right.map(t => t.name);
  box.dataset.selfTrims = JSON.stringify(st);
  box.dataset.compTrims = JSON.stringify(ct);
  setPairGuidePrices('self', left);
  setPairGuidePrices('comp', right);
  addPairRow(st, ct);
}

function updatePairGuidePrices(row) {
  const prices=JSON.parse($('#pairs-editor').dataset.guidePrices || '{}');
  for(const side of ['self','comp']) {
    const guide=row.querySelector(`.pair-${side}-guide`);
    if(guide)guide.textContent=fmtP(prices[side]?.[row.querySelector(`.pair-${side}`).value]);
  }
}

function setPairGuidePrices(side, trims=[]) {
  const box=$('#pairs-editor'), prices=JSON.parse(box.dataset.guidePrices || '{}');
  prices[side]=Object.fromEntries(trims.map(trim=>[trim.name,trim.price_guide ?? null]));
  box.dataset.guidePrices=JSON.stringify(prices);
  box.querySelectorAll('.pair-row').forEach(updatePairGuidePrices);
}

$("#btn-add-pair").addEventListener("click", () => {
  invalidateDiff();
  const box = $("#pairs-editor");
  addPairRow(JSON.parse(box.dataset.selfTrims || "[]"), JSON.parse(box.dataset.compTrims || "[]"));
});

function addPairRow(st, ct) {
  const row = document.createElement("div");
  row.className = "pair-row";
  const [left, right] = $('#diff-mode').value === 'competitor' ? ['左侧', '右侧'] : ['本品', '竞品'];
  row.innerHTML = `
    <div class="pair-side"><label><span class="pair-trim-heading"><span>${left}版型</span><span class="pair-guide-price pair-self-guide" aria-live="polite"></span></span><select class="pair-self" aria-label="${left}配对版型">${st.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join("")}</select></label><label class="pair-floor"><span>${left}底价（元）</span><input class="pair-self-floor" type="number" min="0" step="any" inputmode="decimal" placeholder="可留空" aria-label="${left}底价（元）"></label></div>
    <span class="dim pair-vs">VS</span>
    <div class="pair-side"><label><span class="pair-trim-heading"><span>${right}版型</span><span class="pair-guide-price pair-comp-guide" aria-live="polite"></span></span><select class="pair-comp" aria-label="${right}配对版型">${ct.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join("")}</select></label><label class="pair-floor"><span>${right}底价（元）</span><input class="pair-comp-floor" type="number" min="0" step="any" inputmode="decimal" placeholder="可留空" aria-label="${right}底价（元）"></label></div>
    <button class="pair-del" aria-label="删除此配对组" title="删除此配对组">✕</button>`;
  row.querySelector(".pair-del").addEventListener("click", () => {row.remove();invalidateDiff();});
  row.addEventListener('input', event => {event.target.setCustomValidity('');invalidateDiff();});
  row.addEventListener('change', event => {
    const side = event.target === row.querySelector('.pair-self') ? 'self' : event.target === row.querySelector('.pair-comp') ? 'comp' : '';
    if (side) {const input=row.querySelector(`.pair-${side}-floor`);input.value='';input.setCustomValidity('');}
    updatePairGuidePrices(row);
    invalidateDiff();
  });
  $("#pairs-editor").appendChild(row);
  updatePairGuidePrices(row);
  syncActionButtons();
}

function collectComparisonPairs() {
  const labels = $('#diff-mode').value === 'competitor' ? ['左侧', '右侧'] : ['本品', '竞品'];
  const pairs = [];
  for (const [i, row] of $$('#pairs-editor .pair-row').entries()) {
    const pair = {self_trim:row.querySelector('.pair-self').value, comp_trim:row.querySelector('.pair-comp').value};
    for (const [j, side] of ['self', 'comp'].entries()) {
      const input=row.querySelector(`.pair-${side}-floor`), text=input.value.trim();
      const price=text==='' ? null : Number(text);
      if (input.validity.badInput || (price!==null && (!Number.isFinite(price) || price<=0))) {
        const message=`第${i+1}组${labels[j]}底价应为大于0的有效金额，单位元；也可留空。`;
        input.setCustomValidity(message);input.reportValidity();toast(message,'err');return null;
      }
      input.setCustomValidity('');pair[`${side}_floor_price`]=price;
    }
    pairs.push(pair);
  }
  return pairs;
}

$("#btn-run-diff").addEventListener("click", async () => {
  const button = $('#btn-run-diff');
  if (button.dataset.busy) return;
  const competitor=$('#diff-mode').value==='competitor';
  const sn = competitor ? $('#diff-left-vehicle').value : $("#diff-snapshot").value, ld = $("#diff-ladder").value;
  if (!sn || !ld) return toast("请选择左右两侧车型", "err");
  const pairs = collectComparisonPairs();
  if (!pairs) return;
  if (!pairs.length || pairs.some(p => !p.self_trim || !p.comp_trim)) return toast("请添加至少一组有效版型配对", "err");
  setActionBusy(button, true);
  button.textContent = '正在对比…';
  const revision = invalidateDiff();
  try {
    const sp = ST.plan ? ST.plan.paths.left : competitor ? (await api('prepare_competitor',sn)).path : await api("workdir_path", "快照", sn);
    const lp = ST.plan ? ST.plan.paths.right : await api("workdir_path", "阶梯", ld);
    const vv = $("#diff-valuation").value;
    const vp = ST.plan ? ST.plan.paths.valuation : vv ? await api("workdir_path", "赋值", vv) : "";
    if (revision !== ST.diffRevision) return;
    $("#diff-status").textContent = "计算中…";
    const res = await api("run_diff", sp, lp, pairs, vp, competitor, ST.plan?.session || '');
    if (revision !== ST.diffRevision) return;
    if (res.ok) {
      ST.diff = res;
      $("#diff-status").textContent = "✓ 结果已生成: " + res.md_path +
        (res.missing_valuation.length ? `\n待补充赋值规则：${res.missing_valuation.join("、")}` : "");
      $("#diff-status").className = "status ok";
      renderDiff(res);
    } else {
      $("#diff-status").textContent = "✕ " + res.error;
      $("#diff-status").className = "status err";
    }
  } catch (error) {
    if (revision === ST.diffRevision) {
      $('#diff-status').textContent = '对比未完成：' + error.message;
      $('#diff-status').className = 'status err';
    }
  } finally {
    button.textContent = '开始对比';
    setActionBusy(button, false);
  }
});

function renderDiff(res) {
  $("#diff-result").hidden = false;
  const groups = res.groups;
  const [left, right] = $('#diff-mode').value === 'competitor' ? ['左侧', '右侧'] : ['本品', '竞品'];
  const reason = (g, k) => g.valuation?.[k+'_reason'] || (k==='overall' ? (g.self_floor_price==null || g.comp_floor_price==null ? '请填写双方底价后计算综合竞争力' : '缺少赋值规则') : k==='flat_adv' && (g.self_price==null || g.comp_price==null) ? '左侧或右侧指导价未填写' : '缺少赋值规则');
  renderDiffKpiStrip(res);
  // P21 layout: each manually paired comparison is a column; metrics are rows.
  let h = '<table class="grid backup-table"><thead><tr><th class="backup-label"></th>';
  h += groups.map((g) =>
    `<th><div class="backup-th-pair"><div class="backup-th-side is-left"><strong>${esc(g.pair.self_trim)}</strong><small>${fmtP(g.self_price)}</small></div><span class="backup-th-vs">VS</span><div class="backup-th-side is-right"><strong>${esc(g.pair.comp_trim)}</strong><small>${fmtP(g.comp_price)}</small></div></div></th>`).join("") + "</tr></thead><tbody>";
  h += "<tr><th class=\"backup-label\">版型</th>" + groups.map((g) =>
    `<td>${esc(g.pair.self_trim)} vs ${esc(g.pair.comp_trim)}</td>`).join("") + "</tr>";
  h += `<tr><th class="backup-label">${esc(res.self_model || "本品")}多</th>` + groups.map((g) =>
    `<td class="v-more">${g.more.length ? g.more.map(esc).join("<br>") : "—"}</td>`).join("") + "</tr>";
  h += `<tr><th class="backup-label">${esc(res.self_model || "本品")}少</th>` + groups.map((g) =>
    `<td class="v-less">${g.less.length ? g.less.map(esc).join("<br>") : "—"}</td>`).join("") + "</tr>";
  const money = (k, label) =>
    `<tr><th class="backup-label">${label}</th>` + groups.map((g) => {
      const v = (g.valuation || {})[k];
      return `<td>${v == null ? `<span class="dim">${esc(reason(g,k))}</span>` : fmtMoney(v)}</td>`;
    }).join("") + "</tr>";
  h += money("config_adv", "配置优势（元）") + money("flat_adv", "拉平指导价优势（元）") + money("overall", "综合竞争力（元）");
  for (const [field, model] of [['self_options', res.self_model || '本品'], ['comp_options', res.comp_model || '竞品']]) {
    if (groups.some(g => g[field]?.length)) {
      h += `<tr><th class="backup-label">${esc(model)}选装<br><span class="dim">仅展示，不参与赋值</span></th>` + groups.map(g =>
        `<td>${g[field]?.length ? g[field].map(option => esc(option).replace(/\r\n?|\n/g, '<br>')).join('<br>') : '—'}</td>`).join('') + '</tr>';
    }
  }
  h += "</tbody></table>";
  $("#backup-table").innerHTML = '<p class="dim">金额正值表示左侧车型占优，负值表示左侧车型落后；指导价单位为万元。</p>' + h;
  $("#backup-table").innerHTML += groups.map(g=>{
    const v=g.valuation||{};
    const floors=`${left}底价：${g.self_floor_price==null?'未填写':fmtMoney(g.self_floor_price)+' 元'}；${right}底价：${g.comp_floor_price==null?'未填写':fmtMoney(g.comp_floor_price)+' 元'}（仅本次配对）`;
    const overall=v.overall==null ? esc(reason(g,'overall')) : `${fmtMoney(v.config_adv)}＋${fmtMoney(g.comp_floor_price)}－${fmtMoney(g.self_floor_price)}＝${fmtMoney(v.overall)} 元`;
    return `<details><summary>展开赋值计算明细：${esc(g.pair.self_trim)} vs ${esc(g.pair.comp_trim)}</summary><p>配置优势＝多配置合计 ${fmtMoney(v.total_more)} − 少配置合计 ${fmtMoney(v.total_less)} ＝ ${fmtMoney(v.config_adv)} 元</p><p>拉平指导价优势＝配置优势＋（右侧指导价−左侧指导价）×10000</p><p>${floors}</p><p>综合竞争力＝配置优势＋${right}底价－${left}底价；${overall}</p><table class="grid"><tr><th>配置差异</th><th>计价依据</th><th>金额（元）</th></tr>${(v.detail||[]).map(x=>`<tr><td>${esc(x.side)}：${esc(x.display||String(x.no))}</td><td>${esc(x.rule||'')}</td><td>${fmtMoney(x.amount)}</td></tr>`).join('')}</table></details>`;
  }).join('');
  decorateBackupMetrics($("#backup-table"), groups);
  // 判定明细
  const nos = [...new Set(res.cells.map((c) => c.no))].sort((a, b) => configurationOrderKey(a) - configurationOrderKey(b));
  const nameByNo = {};
  res.cells.forEach((c) => (nameByNo[c.no] = c.name));
  let d = '<table class="grid"><thead><tr><th>#</th><th>配置项</th>';
  d += groups.map((g) => `<th>${esc(g.pair.self_trim)} vs ${esc(g.pair.comp_trim)}</th>`).join("") + "</tr></thead><tbody>";
  for (const [rowIndex,no] of nos.entries()) {
    d += `<tr><td class="no">${rowIndex+1}</td><td>${esc(nameByNo[no])}</td>`;
    for (let pi = 0; pi < groups.length; pi++) {
      const c = res.cells.find((x) => x.no === no && x.pair === pi);
      if (!c) { d += "<td></td>"; continue; }
      const cls = { "多": "v-more", "少": "v-less", "同": "v-same", "豁免": "v-exempt", "不计": "v-na" }[c.verdict] || "";
      const evidence = (res.evidence || []).some(entry=>entry.no===no && entry.pair===pi);
      d += `<td class="${cls}">${esc(c.display)}${evidence?`<button class="evidence-link" data-evidence-no="${no}" data-evidence-pair="${pi}">查看依据</button>`:''}</td>`;
    }
    d += "</tr>";
  }
  d += "</tbody></table>";
  $("#detail-table").innerHTML = d;
  if (window.ComparisonTools) window.ComparisonTools.render(res);
  syncActionButtons();
}

const fmtP = p => p == null ? '指导价未填写' : `指导价 ${Number(p).toFixed(2)} 万元`;
const fmtMoney = value => value == null ? '待计算' : Number(value).toLocaleString('zh-CN', {useGrouping:false, maximumFractionDigits:2});

function decorateBackupMetrics(container, groups = []) {
  if (!container || typeof container.querySelectorAll !== 'function') return;
  const rows = container.querySelectorAll('table.backup-table tbody tr');
  if (rows.length < 6) return;
  rows[5].classList?.add('backup-overall-row');
  for (const [rowIdx, key] of [[3, 'config_adv'], [4, 'flat_adv'], [5, 'overall']]) {
    const cells = rows[rowIdx]?.querySelectorAll?.('td') || [];
    cells.forEach((td, colIdx) => {
      const value = groups[colIdx]?.valuation?.[key];
      if (value == null) td.classList.add('metric-pending');
      else if (Number(value) > 0) td.classList.add('metric-pos');
      else if (Number(value) < 0) td.classList.add('metric-neg');
      else td.classList.add('metric-zero');
    });
  }
}

function renderDiffKpiStrip(res) {
  const strip = $('#diff-kpi-strip');
  if (!strip) return;
  const groups = res?.groups || [];
  if (!groups.length) {
    strip.hidden = true;
    strip.innerHTML = '';
    return;
  }
  strip.hidden = false;
  strip.innerHTML = groups.map(g => {
    const v = g.valuation || {};
    const metric = v.overall != null
      ? {label: '综合竞争力', value: Number(v.overall)}
      : v.flat_adv != null
        ? {label: '拉平指导价优势', value: Number(v.flat_adv)}
        : v.config_adv != null
          ? {label: '配置优势', value: Number(v.config_adv)}
          : {label: '综合竞争力', value: null};
    const tone = metric.value == null ? 'is-pending' : metric.value > 0 ? 'is-pos' : metric.value < 0 ? 'is-neg' : 'is-zero';
    const badge = metric.value == null ? '待补数据' : metric.value > 0 ? '左侧占优' : metric.value < 0 ? '左侧落后' : '双方持平';
    const valueText = metric.value == null ? '待计算' : `${fmtMoney(metric.value)}<small>元</small>`;
    const moreCount = (g.more || []).length, lessCount = (g.less || []).length;
    return `<article class="diff-kpi-card ${tone}">
      <div class="diff-kpi-head"><span class="diff-kpi-pair">${esc(g.pair.self_trim)} vs ${esc(g.pair.comp_trim)}</span><span class="diff-kpi-badge">${badge}</span></div>
      <div class="diff-kpi-main"><span class="diff-kpi-label">${metric.label}</span><strong class="diff-kpi-value">${valueText}</strong></div>
      <div class="diff-kpi-meta"><span>配置差 ${fmtMoney(v.config_adv)}</span><span>拉平价 ${fmtMoney(v.flat_adv)}</span><span>多 ${moreCount} / 少 ${lessCount}</span></div>
    </article>`;
  }).join('');
}

$("#btn-export-result").addEventListener("click", async () => {
  const button = $('#btn-export-result');
  if (button.dataset.busy) return;
  if (!ST.diff) return toast("先运行对比", "err");
  setActionBusy(button, true);
  try {
    const result = ST.diff;
    const filename = `竞争力对比-${result.self_model||'本品'}vs${result.comp_model||'竞品'}`.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_')+'.md';
    const dest = await api("save_file_dialog", filename, ["Markdown (*.md)"]);
    if (!dest || dest.error) return;
    if (result !== ST.diff) return toast("配置或配对已变更，请重新对比后导出", "err");
    await api("write_text_file", dest, result.md);
    toast("已导出: " + dest, "ok");
  } catch (error) {
    // api() already reports the error; keep the current result available for retry.
  } finally { setActionBusy(button, false); }
});

/* ---------- ⑥ 设置 ---------- */
async function initSettings() {
  const p = await api("ping");
  if (p.dock_position && !dockPositionChanged) {
    layout.classList.toggle('dock-left', p.dock_position === 'left');
    syncDockPositionLabel();
  }
  $('#sidebar-version').textContent = p.version ? 'v' + p.version : '';
  $("#set-workdir").textContent = p.workdir;
  $("#set-rules").textContent = p.rules + "（engine/rules/，可热更新）";
}
$("#btn-check-browser").addEventListener("click", async () => {
  const r = await api("scrape_status");
  $("#set-browser").textContent = r.available
    ? `✓ 可用：${r.channel || r.browser || ""}`
    : `✕ ${r.error || "未检测到"}`;
});

/* ---------- init ---------- */
window.addEventListener("pywebviewready", async () => {
  await Promise.allSettled([initSettings(), loadChecklist(), refreshRawList()]);
});
// 浏览器直开（无 pywebview）时给提示
setTimeout(() => {
  if (!window.pywebview) $("#scrape-status").textContent = "（浏览器直开模式：无后端，仅供预览界面）";
}, 1500);


function showPage(name) {
  // 本品配置与赋值规则已整合为竞争力对比的子页签
  if ((name === 'snapshot' || name === 'valuation') && window.showDiffSub) {
    window.showDiffSub(name);
    return;
  }
  $$('.page').forEach(p=>p.classList.toggle('active',p.id==='page-'+name));
  const navName=name==='ladder'?'diff':name;
  $$('.nav-item').forEach(b=>{
    const active=b.dataset.page===navName;
    b.classList.toggle('active',active);
    if(active) b.setAttribute('aria-current','page');
    else b.removeAttribute('aria-current');
  });
  if (name === 'diff' && window.showDiffSub) window.showDiffSub('compare', true);
  const label=$('#current-page-label');
  if(label) label.textContent=$('#page-'+name+' h1')?.textContent || '';
  window.scrollTo({top:0,left:0,behavior:'auto'});
}
async function selectCompetitor() {
  const revision = ++ST.competitorRevision;
  ++ST.pairsRevision;
  invalidateDiff();
  ConfigEditor.unmount($('#diff-ladder-table-wrap'));
  $('#diff-competitor-editor').hidden=true;
  $('#diff-ladder-table-wrap').innerHTML='';
  ST.ladder=null;ST.ladderPath='';ST.competitorFile='';
  $('#diff-ladder').innerHTML='';
  $('#pairs-editor').querySelectorAll('.pair-row').forEach(r=>r.remove());
  $('#pairs-editor').dataset.selfTrims='[]';
  $('#pairs-editor').dataset.compTrims='[]';
  $('#pairs-editor').dataset.guidePrices='{}';
  syncActionButtons();
  const filename=$('#diff-vehicle').value;
  if(!filename) return;
  const result=await api('prepare_competitor',filename);
  if(revision!==ST.competitorRevision || $('#diff-vehicle').value!==filename) return;
  ST.ladder=result.ladder; ST.ladderPath=result.path;
  ST.competitorFile=filename;
  const file=result.path.split(/[\\/]/).pop();
  $('#diff-ladder').innerHTML=`<option value="${esc(file)}">${esc(result.ladder.model)}</option>`;
  await rebuildPairs();
}
$('#diff-vehicle').addEventListener('change',selectCompetitor);
// Keep both editors inside the comparison workflow.
$('#pairs-editor').before($('#diff-competitor-editor'));
$('#review-competitor').textContent='修改当前竞品配置';
$('#diff-competitor-editor h3').textContent='修改竞品配置';
let comparisonSelf=null, comparisonSelfPath='';
const seatAdjustDetails = new Map();
function parseSeatAdjust(value) {
  if(!seatAdjustDetails.has(value)) {
    seatAdjustDetails.set(value,api('seat_adjust_details',value).then(result=>{
      if(!result.ok) seatAdjustDetails.delete(value);
      return result;
    }).catch(error=>{seatAdjustDetails.delete(value);throw error;}));
  }
  return seatAdjustDetails.get(value);
}
function mountConfigurationEditor(root,model,kind,names={},review=false) {
  ConfigEditor.mount(root,{model,kind,names,review,choices:configurationChoices,
    parseSeatAdjust,
    updateSnapshot:updateSnapshotValue,cascade:cascadeLadderValues,
    onChange:invalidateDiff});
}
function clearComparisonSelf() {
  ++ST.selfEditorRevision;
  ConfigEditor.unmount($('#diff-self-table'));
  $('#diff-self-editor').hidden = true;
  $('#diff-self-table').innerHTML = '';
  delete $('#diff-self-editor').dataset.source;
  comparisonSelf=null;comparisonSelfPath='';
  ST.leftLadder=null;ST.leftLadderPath='';
}
function hideComparisonEditors() {
  clearComparisonSelf();
  ConfigEditor.unmount($('#diff-ladder-table-wrap'));
  $('#diff-competitor-editor').hidden = true;
  $('#diff-ladder-table-wrap').innerHTML = '';
}
function showComparisonEditor(side) {
  $('#diff-self-editor').hidden=side!=='self';
  $('#diff-competitor-editor').hidden=side!=='competitor';
  $(side==='self'?'#diff-self-editor':'#diff-competitor-editor').scrollIntoView?.({behavior:'smooth',block:'start'});
}
function returnToComparisonPairs() {
  ++ST.selfEditorRevision;
  $('#diff-self-editor').hidden=true;
  $('#diff-competitor-editor').hidden=true;
  $('#pairs-editor').scrollIntoView?.({behavior:'smooth',block:'start'});
}
$('#diff-back-self').onclick=returnToComparisonPairs;
$('#diff-back-competitor').onclick=returnToComparisonPairs;
$('#delete-self-file').onclick=async()=>{
  const file=$('#diff-snapshot').value;
  if(!file)return toast('请先选择要删除的本品文件','err');
  if(!window.confirm(`删除本品配置「${file}」？\n文件将移入工作目录的回收站，原始PPT不受影响。`))return;
  await api('remove_imported_snapshot',file);
  clearComparisonSelf();
  ST.snapshot=null;ST.snapshotPath='';invalidateDiff();
  ConfigEditor.unmount($('#snapshot-table-wrap'));
  $('#diff-self-editor').hidden=true;$('#diff-result').hidden=true;$('#ppt-review').hidden=true;$('#ppt-confirm').checked=false;$('#btn-save-snapshot').hidden=true;
  $('#snapshot-table-wrap').innerHTML='';$('#snapshot-trims').innerHTML='';$('#snapshot-info').textContent='';
  $('#diff-status').textContent='已移入回收站';
  await refreshDiffSelects();await rebuildPairs();
  toast('已删除；可在工作目录的回收站找回','ok');
};
$('#diff-snapshot').addEventListener('change',clearComparisonSelf);
$('#diff-edit-self').onclick=async()=>{
  const competitor=$('#diff-mode').value==='competitor';
  const file=$(competitor?'#diff-left-vehicle':'#diff-snapshot').value;
  if(!file)return toast(competitor?'请先选择左侧竞品':'请先选择本品配置','err');
  const source=JSON.stringify([file,competitor,ST.plan?.session || '']);
  if($('#diff-self-editor').dataset.source===source){showComparisonEditor('self');return;}
  clearComparisonSelf();
  $('#diff-competitor-editor').hidden=true;
  const revision=ST.selfEditorRevision;
  const isCurrent=()=>revision===ST.selfEditorRevision && competitor===($('#diff-mode').value==='competitor') && $(competitor?'#diff-left-vehicle':'#diff-snapshot').value===file;
  if(competitor){
    const r=await api(ST.plan?'load_ladder':'prepare_competitor',ST.plan?ST.plan.paths.left:file);
    if(!isCurrent())return;
    ST.leftLadder=r.ladder; ST.leftLadderPath=ST.plan?ST.plan.paths.left:r.path;
    $('#diff-self-editor h3').textContent='修改左侧竞品配置';
    $('#diff-self-editor p').textContent='修正会用于该历史车型的后续对比，不修改原始抓取数据。';
    renderLadderTable('#diff-self-table',ST.leftLadder);
    $('#diff-self-editor').dataset.source=source;
    showComparisonEditor('self');
    return;
  }
  const path=ST.plan?ST.plan.paths.left:await api('workdir_path','快照',file);
  if(!isCurrent())return;
  const r=await api('load_snapshot',path);
  if(!isCurrent())return;
  const checklist=await loadChecklist();
  if(!isCurrent())return;
  comparisonSelfPath=path;
  comparisonSelf=r.snapshot;
  $('#diff-self-editor h3').textContent='修改本品配置';
  $('#diff-self-editor p').textContent='修改会同步到继承该项的版型，保存后重新对比。';
  mountConfigurationEditor($('#diff-self-table'),comparisonSelf,'snapshot',Object.fromEntries(checklist.items.map(x=>[x.no,x.name])));
  $('#diff-self-editor').dataset.source=source;
  showComparisonEditor('self');
};
$('#diff-save-self').onclick=async()=>{
  if(!ConfigEditor.validate($('#diff-self-table'))) return;
  const revision=ST.selfEditorRevision;
  if($('#diff-mode').value==='competitor'){
    if(!ST.leftLadder||!ST.leftLadderPath)return toast('请先选择左侧竞品','err');
    collectLadderEdits('#diff-self-table',ST.leftLadder);
    const r=await api('save_ladder_edit',ST.leftLadderPath,ST.leftLadder);
    if(r&&r.ok){
      invalidateDiff();
      if(ST.ladderPath && ST.ladderPath===ST.leftLadderPath){
        ST.ladder=JSON.parse(JSON.stringify(ST.leftLadder));
        ConfigEditor.unmount($('#diff-ladder-table-wrap'));
        $('#diff-ladder-table-wrap').innerHTML='';
        setPairGuidePrices('comp',ST.ladder.trims);
      }
      if(revision===ST.selfEditorRevision)setPairGuidePrices('self',ST.leftLadder.trims);
      toast('左侧竞品修正已保存，请运行对比','ok');
      if(revision===ST.selfEditorRevision && !$('#diff-self-editor').hidden)returnToComparisonPairs();
    }
    return;
  }
  if(!comparisonSelf)return;
  const r=await api('save_snapshot',comparisonSelfPath,comparisonSelf);
  if(r?.ok===false)return;
  if(revision===ST.selfEditorRevision)setPairGuidePrices('self',comparisonSelf.trims);
  invalidateDiff();
  toast('本品修正已保存，请运行对比','ok');
  if(revision===ST.selfEditorRevision && !$('#diff-self-editor').hidden)returnToComparisonPairs();
};
$('#review-competitor').onclick=()=>{
  if(!ST.ladder || !$('#diff-ladder').value) return toast('请先选择竞品');
  ++ST.selfEditorRevision;
  if(!$('#diff-competitor-editor').hidden){returnToComparisonPairs();return;}
  if(!ConfigEditor.isMounted($('#diff-ladder-table-wrap')) && !$('#diff-ladder-table-wrap').innerHTML)
    renderLadderTable('#diff-ladder-table-wrap');
  showComparisonEditor('competitor');
};
$('#diff-save-competitor').onclick=async()=>{
  if(!ConfigEditor.validate($('#diff-ladder-table-wrap'))) return;
  if(!ST.ladderPath) return;
  const ladder=ST.ladder;
  collectLadderEdits('#diff-ladder-table-wrap');
  const r=await api('save_ladder_edit',ST.ladderPath,ST.ladder);
  if(r && r.ok){
    if(ladder===ST.ladder)setPairGuidePrices('comp',ladder.trims);
    if(ST.leftLadderPath && ST.leftLadderPath===ST.ladderPath){
      ST.leftLadder=JSON.parse(JSON.stringify(ladder));
      delete $('#diff-self-editor').dataset.source;
      ConfigEditor.unmount($('#diff-self-table'));
      $('#diff-self-table').innerHTML='';
      setPairGuidePrices('self',ST.leftLadder.trims);
    }
    invalidateDiff();
    toast('竞品修正已保存，请运行对比','ok');
    if(ladder===ST.ladder && !$('#diff-competitor-editor').hidden)returnToComparisonPairs();
  }
};
$('#back-to-diff').onclick=async()=>{
  collectLadderEdits();
  if(ST.ladderPath) await api('save_ladder_edit',ST.ladderPath,ST.ladder);
  showPage('diff'); await rebuildPairs();
};
// The comparison data editor is contextual, not a second ladder workflow.
$('#ladder-raw-select').closest('.row').hidden=true;
$('#btn-export-ladder-md').hidden=true;
$('#page-settings ol').closest('.card').innerHTML='<h2>使用顺序</h2><p>配置阶梯：抓取或选择历史车型 → 检查版型 → 指定基准 → 导出MD。</p><p>竞争力对比：准备本品配置和赋值规则 → 选择历史竞品 → 配对版型 → 检查结果。</p><p class="dim">原始配置自动保留；可在竞争力对比中修正计算用的竞品配置。修正不会覆盖原始抓取记录。</p>';

$$('[data-goto]').forEach(b=>b.onclick=async()=>{
  showPage(b.dataset.goto);
  if(b.dataset.goto==='diff') await refreshDiffSelects();
});
$('#diff-get-vehicle').onclick=async()=>{showPage('scrape');await refreshRawList();$('#scrape-series').focus();};
function rawConfigurationTable(raw, indices) {
  const cell = (c = {}) => [c, ...(c.subs || [])].map(v => (v.dot || '') + (v.text || '')).filter(Boolean).join(' / ') || '—';
  return '<table class="grid"><thead><tr><th scope="col">配置项</th>' + indices.map(i => `<th scope="col">${esc(raw.trims[i].short)}</th>`).join('') +
    '</tr></thead><tbody>' + raw.rows.map(row => '<tr><td>' + esc(row.name) + '</td>' +
      indices.map(i => '<td>' + esc(cell(row.cells[i])) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
}
$('#inspect-raw').onclick = async () => {
  const wrap = $('#raw-inspector');
  const button = $('#inspect-raw');
  if (button.disabled) return;
  if (!wrap.hidden) {
    wrap.hidden = true;
    button.ariaExpanded = 'false';
    button.textContent = '查看完整配置';
    return;
  }
  const stage = ST.stage;
  button.disabled = true;
  try {
    if (!wrap.querySelector('table')) {
      const {raw} = await api('stage_get_raw');
      if (stage !== ST.stage) return;
      wrap.innerHTML = rawConfigurationTable(raw, raw.trims.map((_, i) => i));
      const input = $('#raw-filter');
      const rows = Array.from(wrap.querySelectorAll('tbody tr'));
      const values = rows.map(row => row.textContent);
      input.value = '';
      input.oninput = () => {
        let visible = 0;
        rows.forEach((row, i) => {
          const item = raw.rows[i];
          row.hidden = !ConfigEditor.fuzzyMatch(input.value, [item.name, item.group], values[i]);
          if (!row.hidden) visible++;
        });
        $('#raw-count').textContent = `显示 ${visible} / ${rows.length} 项`;
        wrap.scrollTop = 0;
      };
      input.oninput();
    }
    wrap.hidden = false;
    button.ariaExpanded = 'true';
    button.textContent = '收起完整配置';
    $('#raw-filter').focus({preventScroll: true});
  } catch (error) {
    if (stage === ST.stage) $('#scrape-status').textContent = error.message;
  } finally {
    button.disabled = false;
  }
};

// PPT import is local, draft-first, and requires explicit review before persistence.
ST.pptPath=''; ST.pptDraft=null;
function renderDraftColumns(draft) {
  PptDraftEditor.mount($('#ppt-columns'),draft,{onInvalidate:invalidateDraftPreview});
}
function collectDraftColumns() {
  return ST.pptDraft;
}
function invalidateDraftPreview() {
  $('#ppt-review').hidden=true; $('#ppt-confirm').checked=false;
  $('#btn-save-snapshot').hidden=true;
  ConfigEditor.unmount($('#snapshot-table-wrap'));
  $('#snapshot-table-wrap').innerHTML='';
  $('#snapshot-info').textContent='';
  ST.snapshot=null; ST.snapshotPath='';
  syncActionButtons();
}
function updateProductDraftCopy(manual) {
  if (manual !== undefined) {
    $('#ppt-page-step').hidden=manual;
    $('#ppt-parse').closest('.row').hidden=manual;
    $('#ppt-draft-heading').textContent=(manual ? '1' : '2')+'. 核对版型、价格与继承关系';
    $('#ppt-review-heading').textContent=(manual ? '2' : '3')+'. 核对下方完整配置表';
  }
  const kind=$('#ppt-price-kind').value;
  $('#ppt-price-help').hidden=kind==='指导价';
  $('#ppt-price-help').textContent=kind==='TP价格' ? 'TP价格仅作参考，请在完整配置表中另填指导价。' : '价格口径尚未确定，请核对来源后填写指导价。';
}
$('#btn-manual-product').onclick=()=>{
  if(ST.pptDraft && !window.confirm('开始手动填写将清空当前导入草稿，是否继续？'))return;
  ST.pptDraft={model:'',price_kind:'指导价',source:'手动填写',columns:[{name:'',base:null,price:null,text:''}]};
  $('#ppt-model').value=''; $('#ppt-price-kind').value='指导价';
  $('#ppt-import-panel').hidden=false; $('#ppt-draft-panel').hidden=false;
  updateProductDraftCopy(true);
  $('#ppt-file-label').textContent='手动填写本品配置';
  $('#ppt-status').textContent='填写车型，添加版型和价格；配置可逐行粘贴，或展开后直接在完整表格中填写。';
  renderDraftColumns(ST.pptDraft); invalidateDraftPreview();
};
$('#ppt-add-trim').onclick=()=>{
  collectDraftColumns();
  ST.pptDraft.columns.push({name:'',base:null,price:null,text:''});
  renderDraftColumns(ST.pptDraft); invalidateDraftPreview();
};
$('#ppt-add-trim').hidden=true;
// Vue owns the draft column cards and keeps the draft model current.
$('#ppt-model').addEventListener('input',invalidateDraftPreview);
$('#ppt-price-kind').addEventListener('change',()=>{ updateProductDraftCopy(); invalidateDraftPreview(); });
$('#ppt-confirm').addEventListener('change',syncActionButtons);
$('#btn-import-ppt').onclick=async()=>{
  const path=await api('open_file_dialog',['PowerPoint (*.pptx)']);
  if(!path || path.error)return;
  const res=await api('ppt_pages',path);
  ST.pptPath=path;
  updateProductDraftCopy(false);
  $('#ppt-file-label').textContent=path.split(/[\\/]/).pop();
  $('#ppt-page').innerHTML=res.pages.map(p=>`<option value="${p.page}">P${p.page} · ${esc(p.title)}</option>`).join('');
  const suggested=res.pages.find(p=>p.title.includes('配置阶梯'));
  if(suggested)$('#ppt-page').value=suggested.page;
  $('#ppt-import-panel').hidden=false; $('#ppt-draft-panel').hidden=true;$('#ppt-review').hidden=true;
  invalidateDraftPreview();
  $('#ppt-status').textContent='请选择需要导入的配置阶梯页。';
};
$('#ppt-parse').onclick=async()=>{
  $('#ppt-status').textContent='正在读取文本与版面…';
  try {
    const {draft}=await api('ppt_parse',ST.pptPath,+$('#ppt-page').value);
    ST.pptDraft=draft;
    $('#ppt-model').value=draft.model; $('#ppt-price-kind').value=draft.price_kind;
    $('#ppt-draft-panel').hidden=false; $('#ppt-review').hidden=true;
    updateProductDraftCopy(false); invalidateDraftPreview();
    renderDraftColumns(draft);
    $('#ppt-status').textContent=`已识别${draft.columns.length}个版型，请核对比较基准。` + (draft.warnings||[]).join(' ');
  } catch(e){$('#ppt-status').textContent='解析未完成：'+e.message;}
};
$('#ppt-expand').onclick=async()=>{
  const previous=ST.pptDraft.columns.map(c=>c.name);
  const rows=$$('#ppt-columns .ppt-column');
  const names=rows.map(r=>r.querySelector('.ppt-name').value.trim());
  const rename=Object.fromEntries(previous.map((n,i)=>[n,names[i]]).filter(([n])=>n));
  const draft={...ST.pptDraft,model:$('#ppt-model').value.trim(),price_kind:$('#ppt-price-kind').value,
    columns:rows.map((r,i)=>{
      const rawBase=r.querySelector('.ppt-base').value;
      return {name:names[i],base:rawBase?(rename[rawBase]||rawBase):null,
        price:r.querySelector('.ppt-price').value||null,text:r.querySelector('.ppt-text').value,
        options:r.querySelector('.ppt-options')?.value || ''};
    })};
  const res=await api('ppt_preview',draft);
  ST.snapshot=res.snapshot;ST.snapshotPath='';
  $('#snapshot-info').textContent='本品配置草稿 · 尚未保存';
  await renderSnapshot();
  $('#ppt-review').hidden=false;$('#ppt-confirm').checked=false;
  syncActionButtons();
  $('#ppt-evidence').textContent=JSON.stringify(res.snapshot.rulings[0],null,2);
  const remaining=res.snapshot.rulings[0]?.remaining||{};
  const unmatched=Object.entries(remaining).flatMap(([name,lines])=>lines.map(line=>`${name}：${line}`));
  $('#ppt-status').style.whiteSpace='pre-line';
  $('#ppt-status').textContent=unmatched.length?'以下原文未完全识别，请在下方对应配置行补充核对：\n'+unmatched.join('\n'):'完整配置已展开在下方，修改后勾选确认并保存。';
};
$('#ppt-save').onclick=async()=>{
  if(!$('#ppt-confirm').checked)return toast('请先核对并勾选确认','err');
  if(!ST.snapshot || ST.snapshot.status!=='待确认')return toast('请先展开本品完整配置','err');
  if(!collectSnapshotEdits())return;
  const res=await api('save_ppt_snapshot',ST.snapshot,true);
  ST.snapshot=res.snapshot;ST.snapshotPath=res.path;
  await renderSnapshot();
  $('#snapshot-info').textContent=res.path;
  $('#ppt-status').textContent='已保存，可到竞争力对比选择本品，或在下方继续微调后点保存。';
  $('#ppt-review').hidden=true;
  $('#btn-save-snapshot').hidden=false;
  syncActionButtons();
  toast('本品配置已保存','ok');
};

// Arrange existing controls without replacing their event handlers.
$('#comparison-setup').after($('#diff-self-editor'),$('#diff-competitor-editor'));
$('#btn-export-result').textContent='导出 Markdown';
$('#stage-result-actions').prepend(previewButton);
for(const [anchor,kind] of [['btn-stage-export','ladder'],['btn-export-result','diff']]) {
  const markdown=document.getElementById(anchor);
  const group=document.createElement('div');
  group.className='export-buttons';
  markdown.before(group);
  markdown.textContent='导出 Markdown';
  markdown.classList.remove('primary');
  markdown.classList.add('export-button');
  group.append(markdown);
  const button=document.createElement('button');
  button.id=kind==='ladder'?'btn-stage-excel':'btn-result-excel';
  button.textContent='导出 Excel';
  button.className='export-button';
  group.append(button);
  $(kind==='ladder'?'#stage-result-actions':'#comparison-result-actions').append(group);
  button.onclick=async()=>{
    if(button.dataset.busy)return;
    if(kind==='diff'&&!ST.diff)return toast('请先运行对比','err');
    if(kind==='ladder'&&!stagePlan().length)return toast('请勾选至少一个输出版型','err');
    const revision=kind==='ladder'?stageDisplayRevision:null;
    setActionBusy(button,true);
    try {
      const result=await api('export_excel',kind,kind==='ladder'?stagePlan():ST.diff);
      if(!result.cancelled) {
        toast(result.ok?'Excel 已导出：'+result.path:result.error,result.ok?'ok':'err');
        if(kind==='ladder' && result.ok && revision===stageDisplayRevision) { ST.stage.exported=true; window.syncWorkspace?.(); }
      }
    } catch (error) {
      // api() already displays a failure message.
    } finally {setActionBusy(button,false);}
  };
}
$('#page-diff .notice').hidden=true;
window.syncWorkspace = () => {
  const stageStep = !ST.stage.trims.length ? 0 : $('#ladder-visual') || ST.stage.exported ? 2 : 1;
  const leftSelected = $($('#diff-mode').value === 'competitor' ? '#diff-left-vehicle' : '#diff-snapshot').value;
  const diffStep = ST.diff?.ok ? 2 : ST.ladder && leftSelected ? 1 : 0;
  for (const [page, step] of [['scrape',stageStep],['diff',diffStep]]) {
    $$('#page-'+page+' .workflow-steps li').forEach((item,i)=>{
      item.classList.toggle('is-current',i===step);
      item.classList.toggle('is-complete',i<step);
      if(i===step) item.setAttribute('aria-current','step');
      else item.removeAttribute('aria-current');
    });
  }
};
syncActionButtons();

// Keep horizontal navigation within reach, even on systems that hide scrollbars.
function mountFloatingScroll() {
  const main=document.getElementById('main');
  const bar=document.createElement('div');
  bar.id='floating-scroll'; bar.hidden=true;
  bar.setAttribute('role','group'); bar.setAttribute('aria-label','横向滚动');
  bar.innerHTML='<span id="floating-scroll-label">左右查看</span><select id="floating-scroll-target" aria-label="选择横向滚动区域"></select><input id="floating-scroll-range" type="range" min="0" step="1" aria-label="左右滚动配置">';
  document.body.append(bar);
  const select=bar.querySelector('select'), range=bar.querySelector('input');
  const names={
    'raw-inspector':'完整配置', 'diff-ladder-table-wrap':'修改竞品配置',
    'ladder-table-wrap':'修改竞品配置', 'snapshot-table-wrap':'修改本品配置',
    'diff-self-table':'修改左侧配置', 'backup-table':'竞争力对比表',
    'detail-table':'配置判定明细', 'valuation-table-wrap':'赋值规则'
  };
  let targets=[], current=null, nextId=0, pending=false, signature='', watched=[];
  function name(target) {
    return target.classList.contains('ladder-scroll')?'配置阶梯':names[target.id]||'配置表';
  }
  function sync() {
    if(!current)return;
    range.max=Math.max(0,current.scrollWidth-current.clientWidth);
    range.value=Math.max(0,Math.min(Number(range.max),current.scrollLeft));
    range.setAttribute('aria-controls',current.id);
    range.setAttribute('aria-valuetext',`${name(current)}，已滚动 ${Math.round(Number(range.value)/Number(range.max)*100)||0}%`);
  }
  function refresh() {
    pending=false;
    const containers=[...main.querySelectorAll('.table-wrap, .ladder-scroll')];
    const observe=[main,...containers,...containers.map(t=>t.querySelector('table')||t.firstElementChild).filter(Boolean)];
    if(resize&&(observe.length!==watched.length||observe.some((t,i)=>t!==watched[i]))) {
      resize.disconnect(); observe.forEach(t=>resize.observe(t)); watched=observe;
    }
    targets=containers.filter(target=>{
      const rect=target.getBoundingClientRect();
      return target.clientWidth>0&&target.scrollWidth-target.clientWidth>1&&
        rect.width>0&&rect.height>0&&rect.bottom>0&&rect.top<window.innerHeight-64&&
        rect.right>0&&rect.left<window.innerWidth;
    });
    if(!targets.includes(current))current=targets[0]||null;
    bar.hidden=!current;
    document.body.classList.toggle('has-floating-scroll',!!current);
    if(!current)return;
    for(const target of targets)if(!target.id)target.id=`horizontal-target-${++nextId}`;
    const nextSignature=targets.map(t=>`${t.id}:${name(t)}`).join('|');
    if(signature!==nextSignature) {
      select.replaceChildren(...targets.map(target=>{
        const option=document.createElement('option');
        option.value=target.id; option.textContent=name(target); return option;
      }));
      signature=nextSignature;
    }
    select.hidden=targets.length<2;
    select.value=current.id;
    const rect=main.getBoundingClientRect();
    const left=Math.max(12,rect.left+20), right=Math.min(window.innerWidth-12,rect.right-20);
    bar.style.left=`${left}px`; bar.style.width=`${Math.max(0,right-left)}px`;
    sync();
  }
  function schedule() {
    if(!pending) { pending=true; requestAnimationFrame(refresh); }
  }
  const resize=typeof ResizeObserver==='undefined'?null:new ResizeObserver(schedule);
  new MutationObserver(schedule).observe(main,{
    childList:true,subtree:true,characterData:true,attributes:true,
    attributeFilter:['hidden','class','style']
  });
  document.addEventListener('scroll',schedule,true);
  window.addEventListener('resize',schedule);
  function choose(event) {
    const target=event.target.closest('.table-wrap, .ladder-scroll');
    if(targets.includes(target)) { current=target; select.value=target.id; sync(); }
  }
  main.addEventListener('pointerdown',choose);
  main.addEventListener('focusin',choose);
  select.addEventListener('change',()=>{
    current=targets.find(t=>t.id===select.value)||current; sync();
  });
  range.addEventListener('input',()=>{
    if(current) { current.scrollLeft=Number(range.value); sync(); }
  });
  schedule();
}
mountFloatingScroll();
