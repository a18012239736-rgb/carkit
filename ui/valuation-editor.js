/* Vue 3 valuation-rule editor. It edits the existing ST.valuation shape in place. */
(() => {
  'use strict';
  const {createApp, ref, computed} = Vue;
  const configurationOrderKey = no => ({45:36.5,46:35.1,47:35.2,48:22.5})[no] ?? Number(no);
  const afterRender = fn => (typeof Vue.nextTick === 'function' ? Vue.nextTick(fn) : Promise.resolve().then(fn));
  const FALLBACK_ALIASES = {
    1: 'cltc wltc nedc 里程 km',
    2: '电池类型 宁德 弗迪 电芯',
    3: '800v 400v 快充平台',
    4: '轮毂 轮圈 铝合金 钢轮毂 r17 r18 r19 r20',
    5: '安全气囊 侧气囊 气帘 头部气囊 膝部气囊 中央气囊',
    6: '空气悬架 空悬 魔毯 cdc 软硬 高低',
    7: '360 540 全景影像 透明底盘 倒车影像',
    8: 'lidar 线数 禾赛 速腾',
    9: '智驾 noa 高速noa 城市noa l2 巡航 acc',
    11: '电吸门 吸合门',
    12: '前备厢 frunk 电动前备箱',
    13: '电尾 电动尾门 尾门 感应后备箱 感应尾门 后备厢 位置记忆',
    14: '行李架',
    15: '主动进气格栅 格栅',
    16: 'v2l 外放电 放电功率',
    17: 'led大灯 大灯 近光 远光 矩阵',
    18: '全景天窗 光感天幕 天幕 可开启',
    19: '雨刮 后雨刮',
    20: '后视镜 折叠 加热 电调',
    21: '中控屏幕 大屏 向日葵',
    22: '副驾屏 娱乐屏',
    23: '4g 5g 网络 ota',
    24: 'ktv 卡拉ok',
    25: '真皮方向盘 皮质 仿皮 翻毛皮',
    26: '方向盘电调 手动调',
    29: '全液晶仪表 液晶仪表 行车电脑',
    30: '抬头显示 ar-hud arhud',
    31: '流媒体 防眩目',
    32: 'type-c typec 接口 usb接口',
    33: '手机无线充 50w 快充',
    34: '织物 仿皮 真皮 翻毛皮 nappa',
    35: '主驾 副驾 电调 手调 零重力 调节方向',
    36: '座椅通风 座椅加热 座椅按摩 头枕音响 二排 后排',
    37: '喇叭 音响 扬声器',
    38: '车外喇叭 外放',
    39: '环境灯 单色 多色',
    40: '热泵 空调',
    41: '后座出风口 出风口',
    43: '冷暖箱 冷暖冰箱 车内冰箱',
    44: '雨量感应 感应雨刷 雨刷',
    45: '电动座椅记忆',
    46: '腿部支撑 女王副驾',
    47: '腰撑 腰部支撑',
    48: '座舱芯片 智能芯片 8295 8155',
  };
  const normSearch = s => String(s ?? '').toLowerCase().trim();
  const compactSearch = s => normSearch(s).replace(/[\s/·()（）\-_.,，、:：#+]+/g, '');
  function fallbackIsSubseq(needle, hay) {
    if (needle.length < 2 || /^\d+$/.test(needle) || !hay) return false;
    let i = 0;
    for (const ch of needle) {
      i = hay.indexOf(ch, i);
      if (i === -1) return false;
      i++;
    }
    return true;
  }
  function fallbackFuzzyMatch(query, primaryFields = [], extraText = '') {
    const tokens = normSearch(query).split(/\s+/).filter(Boolean);
    if (!tokens.length) return true;
    const normPrimaries = primaryFields.map(normSearch).filter(Boolean);
    const nonNumText = primaryFields.filter(f => !/^#?\d+$/.test(normSearch(f))).concat(extraText).map(normSearch).join(' ');
    const hay = normPrimaries.concat(normSearch(extraText)).join(' ');
    const compactPrimaries = primaryFields.map(compactSearch).filter(Boolean);
    return tokens.every(token => {
      if (/^#?\d+$/.test(token)) {
        if (normPrimaries.includes(token)) return true;
        return !token.startsWith('#') && nonNumText.includes(token);
      }
      if (hay.includes(token)) return true;
      const ct = compactSearch(token);
      return !!ct && compactPrimaries.some(p => p.includes(ct) || fallbackIsSubseq(ct, p));
    });
  }
  const getFuzzyMatch = () => window.ConfigEditor?.fuzzyMatch || fallbackFuzzyMatch;
  const getAliases = () => window.ConfigEditor?.SEARCH_ALIASES || FALLBACK_ALIASES;
  let app = null;
  let activeRoot = null;
  let activeControls = null;
  function mount(root, model, schema, names, onEdit) {
    app?.unmount();
    activeControls?.cleanup?.();
    activeRoot = root;
    app = createApp({
      setup() {
        const valuation = ref(model);
        const search = ref('');
        const locatedNo = ref(null);
        const hasQuery = computed(() => search.value.trim().length > 0);
        let locateTimer = null;
        const rows = computed(() => [...valuation.value.items]
          .filter(item => names[item.no] != null)
          .sort((a,b) => configurationOrderKey(a.no)-configurationOrderKey(b.no)));
        const groups = computed(() => {
          let start = 0;
          return window.ConfigEditor.groupRows(rows.value, item=>item.no).map(group => {
            const numbered = {...group, start};
            start += group.rows.length;
            return numbered;
          });
        });
        const label = no => names[no] || String(no);
        const specs = no => schema[String(no)] || [];
        const ruleLabel = rule => rule==='excluded' ? '不参与赋值' : rule==='display_only' ? '仅展示' : rule==='dynamic' ? '动态分档' : '固定金额';
        const setFixed = (item, value) => {
          item.val = value === '' ? null : Number(value);
          onEdit?.();
        };
        const setParam = (item, key, value) => {
          item.params ||= {};
          item.params[key] = value === '' ? null : Number(value);
          onEdit?.();
        };
        const rangeExplanation = item => {
          const threshold = item.params?.threshold_km, rate = item.params?.per_km;
          if (!Number.isFinite(threshold) || !Number.isFinite(rate)) return '请填写续航差计价阈值和单价。';
          const gap = threshold + 30;
          return `未触发豁免时，续航差≥${threshold}km 按全差值×${rate}元/km 计价；例：${gap}km×${rate}元/km＝${Number((gap*rate).toFixed(2))}元，不扣除阈值。`;
        };
        function itemVisible(item, groupName = '', serial = null) {
          if (!hasQuery.value) return true;
          const aliases = getAliases()[item.no] || '';
          const specLabels = specs(item.no).map(s => s.label);
          const primaryFields = [
            label(item.no),
            groupName,
            ruleLabel(item.rule),
            ...(serial != null ? ['#' + serial, String(serial)] : []),
            '#' + item.no,
            String(item.no),
            aliases,
            ...specLabels,
          ];
          const extra = [
            item.val != null ? String(item.val) : '',
            ...Object.values(item.params || {}).filter(v => v != null).map(String),
          ].join(' ');
          return getFuzzyMatch()(search.value, primaryFields, extra);
        }
        function groupMatchCount(group) {
          return group.rows.filter((item, idx) => itemVisible(item, group.name, group.start + idx + 1)).length;
        }
        function groupVisible(group) {
          return !hasQuery.value || groupMatchCount(group) > 0;
        }
        const matchedItems = computed(() => groups.value.flatMap(g =>
          g.rows.filter((item, idx) => itemVisible(item, g.name, g.start + idx + 1))));
        function clearSearch() { search.value = ''; }
        function locateItem(no) {
          const targetNo = Number(no);
          if (locateTimer && typeof clearTimeout === 'function') clearTimeout(locateTimer);
          locatedNo.value = targetNo;
          search.value = '';
          afterRender(() => {
            if (!activeRoot || typeof activeRoot.querySelectorAll !== 'function') return;
            const target = [...activeRoot.querySelectorAll('tbody tr[data-item-no]')].find(el => Number(el.dataset?.itemNo) === targetNo);
            if (!target) return;
            if (typeof activeRoot.scrollTo === 'function' && typeof target.offsetTop === 'number') {
              activeRoot.scrollTo({top: Math.max(0, target.offsetTop - 96), behavior: 'smooth'});
            } else {
              target.scrollIntoView?.({block: 'center'});
            }
          });
          if (typeof setTimeout === 'function') {
            locateTimer = setTimeout(() => {
              if (locatedNo.value === targetNo) locatedNo.value = null;
              locateTimer = null;
            }, 2600);
          }
        }
        function locateFirst() {
          const first = matchedItems.value[0];
          if (first) locateItem(first.no);
        }
        activeControls = {
          replaceModel(next) { valuation.value = next; },
          revealAllSync(container = activeRoot) {
            search.value = '';
            locatedNo.value = null;
            if (container && typeof container.querySelectorAll === 'function') {
              for (const tr of container.querySelectorAll('tbody tr')) {
                if (tr.style) tr.style.display = '';
              }
            }
          },
          cleanup() {
            if (locateTimer && typeof clearTimeout === 'function') { clearTimeout(locateTimer); locateTimer = null; }
          }
        };
        return {valuation, rows, groups, label, specs, ruleLabel, setFixed, setParam, rangeExplanation, search, locatedNo, hasQuery, itemVisible, groupMatchCount, groupVisible, matchedItems, clearSearch, locateItem, locateFirst};
      },
      template: `<div class="valuation-search-bar" role="search">
        <span class="valuation-search-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg></span>
        <input type="search" class="valuation-search-input" data-editor-search="1" v-model="search" placeholder="搜索赋值配置项、分组或规则（如：电尾、热泵、动态分档、不参与、#13）" aria-label="搜索赋值规则" @keydown.enter.prevent="locateFirst" @keydown.escape="clearSearch">
        <span v-if="hasQuery" class="valuation-search-count">匹配 {{matchedItems.length}} 项</span>
        <button v-if="hasQuery && matchedItems.length" type="button" class="valuation-search-locate-first" @click="locateFirst" title="展开完整规则表并定位到首条匹配">定位首项</button>
        <button v-if="hasQuery" type="button" class="valuation-search-clear" @click="clearSearch" aria-label="清空规则搜索">清空</button>
      </div><table class="grid valuation-grid vue-valuation-table"><thead><tr><th>#</th><th>配置项</th><th>计价方式</th><th>可修改的金额与阈值</th></tr></thead><tbody>
        <template v-for="group in groups" :key="group.name">
        <tr class="valuation-group-row" v-show="groupVisible(group)"><th colspan="4"><span class="valuation-group-title">{{group.name}}<span class="valuation-group-count">{{hasQuery ? groupMatchCount(group) + ' / ' + group.rows.length : group.rows.length}} 项</span></span></th></tr>
        <tr v-for="(item,index) in group.rows" :key="item.no" :data-item-no="item.no" v-show="itemVisible(item,group.name,group.start+index+1)" :class="{'valuation-excluded':item.rule==='excluded','valuation-row-located':locatedNo===item.no}">
          <td class="no">{{group.start+index+1}}</td><td><div class="valuation-name-cell"><span>{{label(item.no)}}</span><button v-if="hasQuery" type="button" class="valuation-locate-btn" @click="locateItem(item.no)" :aria-label="'定位到 '+label(item.no)" title="展开完整规则表并定位到此项">定位</button></div></td>
          <td><span class="valuation-rule" :class="'valuation-rule-'+item.rule">{{ruleLabel(item.rule)}}</span></td>
          <td v-if="item.rule==='excluded'" class="dim">本轮对比不纳入；原始配置仍可查看</td>
          <td v-else-if="item.rule==='display_only'">独立对比，暂不单独赋值</td>
          <td v-else><div class="valuation-fields"><label v-if="item.rule!=='dynamic'" class="valuation-field"><span>固定金额</span><span class="valuation-input"><input type="number" min="0" step="any" :value="item.val ?? ''" @input="setFixed(item,$event.target.value)"><em>元</em></span></label><label v-for="spec in specs(item.no)" :key="spec.key" class="valuation-field"><span>{{spec.label}}</span><span class="valuation-input"><input type="number" min="0" step="any" :value="item.params?.[spec.key] ?? ''" @input="setParam(item,spec.key,$event.target.value)"><em>{{spec.unit||''}}</em></span></label></div><p v-if="item.no===1 && item.rule==='dynamic'" class="valuation-explanation">{{rangeExplanation(item)}}</p></td>
        </tr></template>
        <tr v-if="hasQuery && !matchedItems.length" class="valuation-empty-row"><td colspan="4">未找到与「{{search.trim()}}」匹配的赋值规则 <button type="button" class="valuation-search-clear" @click="clearSearch">清空搜索</button></td></tr></tbody></table>`
    });
    root.classList.add('vue-valuation-editor');
    app.mount(root);
  }
  function unmount() {
    activeControls?.cleanup?.(); activeControls = null; activeRoot = null;
    app?.unmount(); app = null;
  }
  function validate(root) {
    for(const input of root.querySelectorAll('input[type=number]')) {
      if(input.value==='' || !input.checkValidity() || !Number.isFinite(Number(input.value))) {
        activeControls?.revealAllSync?.(root);
        input.scrollIntoView?.({block: 'center'});
        input.focus?.();
        input.reportValidity?.();
        return false;
      }
    }
    return true;
  }
  function replaceModel(model) {
    activeControls?.replaceModel(model);
  }
  window.ValuationEditor={mount,unmount,validate,replaceModel};
})();
