/* Vue 3 configuration editor island. No network or build step at runtime. */
(() => {
  'use strict';
  const {createApp, ref, computed, watch} = Vue;
  const mounted = new Map();
  const controls = new Map();
  const afterRender = fn => (typeof Vue.nextTick === 'function' ? Vue.nextTick(fn) : Promise.resolve().then(fn));
  const SEARCH_ALIASES = {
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
  function isSubseq(needle, hay) {
    if (needle.length < 2 || /^\d+$/.test(needle) || !hay) return false;
    let i = 0;
    for (const ch of needle) {
      i = hay.indexOf(ch, i);
      if (i === -1) return false;
      i++;
    }
    return true;
  }
  function fuzzyMatch(query, primaryFields = [], extraText = '') {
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
      return !!ct && compactPrimaries.some(p => p.includes(ct) || isSubseq(ct, p));
    });
  }
  const absent = value => /^(✕|×|无|无配置|-|不适用)$/.test(value);
  const defaultSeatAdjust = '主驾6向手调+副驾4向手调';
  const configurationOrderKey = no => ({45:36.5,46:35.1,47:35.2,48:22.5})[no] ?? Number(no);
  // Use Autohome's category names and order; keep merged configuration items together.
  const categories = [
    ['基本参数', [1]],
    ['电池/充电', [2,3]],
    ['车轮制动', [4]],
    ['被动安全', [5]],
    ['驾驶操控', [6]],
    ['驾驶硬件', [7,8]],
    ['驾驶功能', [9]],
    ['外观/防盗', [11,12,13,14,15,16]],
    ['车外灯光', [17]],
    ['天窗/玻璃', [18,19,44]],
    ['外后视镜', [20]],
    ['互联/智能化', [21,22,48,23,24]],
    ['方向盘/内后视镜', [25,26,27,28,29,30,31]],
    ['车内充电', [32,33]],
    ['座椅配置', [34,35,46,47,36,45]],
    ['音响/车内灯光', [37,38,39]],
    ['空调/冰箱', [40,41,43]],
  ];
  function groupRows(rows, getNo) {
    const remaining = new Set(rows);
    const groups = categories.map(([name, numbers]) => {
      const items = rows.filter(row => numbers.includes(Number(getNo(row))));
      items.forEach(row => remaining.delete(row));
      return {name, rows:items};
    });
    if(remaining.size) groups.push({name:'其他配置', rows:[...remaining]});
    return groups.filter(group => group.rows.length);
  }
  const Cell = {
    props: ['value', 'no', 'sub', 'kind', 'choices', 'parseSeatAdjust'],
    emits: ['change'],
    setup(props, {emit}) {
      const custom = ref(false);
      const value = computed(() => {
        const v = String(props.value ?? '✕');
        return props.kind==='snapshot' && props.no===35 && /^(✕|×|X|无|-)?$/.test(v) ? defaultSeatAdjust : v;
      });
      let lastEmitted;
      const screenDraft = ref(null);
      const countDraft = ref(null);
      const send = v => {lastEmitted=v;emit('change', v);};
      watch(()=>props.value,v=>{if(v!==lastEmitted){screenDraft.value=null;countDraft.value=null;}});
      const options = computed(() => [...new Set([value.value, ...(props.sub ? ['✕','●','[待定]'] : props.choices || [])])]);
      function label(v) {
        if(props.no===32 && v==='✕') return '未注明（按基础接口数）';
        if(props.no===13 && v==='●') return '普通电动后备箱';
        return v === '✕' ? '无' : v === '●' ? '有' : v;
      }
      const choose = e => e.target.value === '__custom__' ? custom.value = true : send(e.target.value);
      const count = computed(() => countDraft.value !== null ? countDraft.value : (value.value.match(/\d+(?:\.\d+)?/) || [''])[0]);
      const simpleCount = computed(()=>countDraft.value !== null || /^[●]?\s*\d+(?:\.\d+)?\s*(?:km|扬声器|喇叭|个)?$/i.test(value.value));
      function countInput(v) {
        countDraft.value = v;
        if (v !== '') send(v + (props.no === 1 ? 'km' : '扬声器'));
      }
      function countCommit(v) {
        countDraft.value = null;
        if (v === '') send('[待定]');
      }
      const screen = computed(() => {
        if(screenDraft.value) return screenDraft.value;
        const suffix=(value.value.match(/[（(]○[^()（）]*[)）]/g)||[]).join('');
        const standard=value.value.replace(/[（(]○[^()（）]*[)）]/g,'');
        const match = standard.match(/(\d+(?:\.\d+)?)\s*(?:英寸|吋|寸)/) || standard.match(/^[●○]?\s*(\d+(?:\.\d+)?)(?![\d.]|\s*[kK])/);
        const present=!!match || /中控|娱乐屏|副驾屏|仪表/.test(standard);
        return {state: value.value.includes('[待定]') ? 'pending' : absent(value.value) ? 'absent' : present ? value.value.startsWith('○') ? 'optional' : 'present' : 'pending', size:match?.[1] || '', lcd:standard.includes('全液晶'), suffix};
      });
      function screenChange(key, v) {
        const s = {...screen.value, [key]:v};
        screenDraft.value=s;
        const name=props.no === 29 ? (s.lcd ? '全液晶仪表' : '仪表') : props.no === 21 ? '中控屏' : '副驾娱乐屏';
        send(s.state === 'absent' ? '✕' : s.state === 'pending' ? '[待定]' : (!s.size && key==='lcd') ? (s.state==='optional'?'○':'')+name+s.suffix : !s.size || +s.size <= 0 || +s.size > 100 ? '[待定]屏幕尺寸未填写' : (s.state === 'optional' ? '○' : '') + Number(s.size) + '寸' + name + s.suffix);
      }
      const emptySeats = () => ['主驾','副驾'].map(name=>({name,count:null,mode:null}));
      const seatDetail = ref({seats:emptySeats(),editable:false,hint:'正在解析座椅配置…'});
      let seatRevision = 0;
      watch(()=>props.value,async () => {
        if(props.no!==35 || props.sub) return;
        const revision=++seatRevision;
        seatDetail.value={seats:emptySeats(),editable:false,hint:'正在解析座椅配置…'};
        try {
          const details=await props.parseSeatAdjust(value.value);
          if(revision!==seatRevision) return;
          if(!details.ok) throw new Error(details.error);
          seatDetail.value=details;
        } catch(error) {
          if(revision===seatRevision) seatDetail.value={seats:emptySeats(),editable:false,hint:'座椅配置未能解析，原文已保留；请自定义填写后核对。'};
        }
      },{immediate:true});
      const seats = computed(()=>seatDetail.value.seats);
      function seatChange(i, key, v, event) {
        if(!seatDetail.value.editable) return;
        if(key === 'count') {
          if(v !== '' && v !== null && v !== undefined) {
            const n = Number(v);
            if(!Number.isInteger(n) || n < 2 || n > 30) {
              if(event?.target) {
                event.target.setCustomValidity('座椅调节方向应为 2 至 30 的整数，或留空表示未注明');
                event.target.reportValidity();
              }
              return;
            }
          }
          event?.target?.setCustomValidity?.('');
        }
        const parts = seats.value.map(s => ({...s})); parts[i][key] = v === '' ? null : v;
        send((seatDetail.value.prefix || '') + parts.filter(s=>s.count || s.mode).map(s => s.name + (s.count ? s.count + '向' : '') + (s.mode || '')).join('+') + (seatDetail.value.suffix || ''));
      }
      const mirrorText = computed(()=>value.value.replace(/电动调节/g,'电调').replace(/电动折叠/g,'折叠'));
      const simpleMirror = computed(()=>absent(value.value) || /^(?:电调|折叠|加热)+$/.test(mirrorText.value.replace(/[●+\s]/g,'')));
      function mirrorChange(part, v) {
        const parts = ['电调','折叠','加热'].filter(p => p === part ? v === '●' : mirrorText.value.includes(p));
        send(parts.join('+') || '✕');
      }
      const supportFeature = computed(() => props.no===46 ? '腿托' : '腰托');
      const supportSeats = computed(() => {
        if(![46,47].includes(props.no)) return null;
        const configured = new Set();
        const text = value.value.trim();
        if(text && !absent(text)) {
          for(const part of text.replace(/^●\s*/, '').split(/[+＋、]/)) {
            const scope = part.trim().replace(supportFeature.value, '');
            if(part.trim() !== scope+supportFeature.value || !['主驾','副驾','前排'].includes(scope)) return null;
            (scope==='前排' ? ['主驾','副驾'] : [scope]).forEach(name=>configured.add(name));
          }
        }
        return ['主驾','副驾'].map(name=>({name,present:configured.has(name)}));
      });
      function supportChange(index, state) {
        const selected = supportSeats.value.filter((seat,i)=>i===index ? state==='●' : seat.present);
        send(selected.length===2 ? '前排'+supportFeature.value : selected.length ? selected[0].name+supportFeature.value : '✕');
      }
      return {value, custom, options, label, choose, send, count, simpleCount, countInput, countCommit, screen, screenChange, seats, seatDetail, seatChange, mirrorText, simpleMirror, mirrorChange, supportFeature, supportSeats, supportChange, absent};
    },
    template: `
      <div class="ce-cell" :class="{'ce-seat-support':[46,47].includes(no)}">
        <select v-if="sub" :value="value" class="ce-binary" :aria-label="sub" @change="send($event.target.value)"><option v-for="v in options" :key="v" :value="v">{{label(v)}}</option></select>
        <template v-else-if="no===35">
          <div class="ce-seat-adjust">
            <label v-for="(seat,i) in seats" :key="seat.name">{{seat.name}}<select :aria-label="seat.name+'调节方式'" :value="seat.mode || ''" :disabled="!seatDetail.editable" @change="seatChange(i,'mode',$event.target.value)"><option value="" disabled>待核</option><option>手调</option><option>电调</option></select><input type="number" min="2" max="30" step="1" placeholder="未注明" :aria-label="seat.name+'调节方向'" :value="seat.count" :disabled="!seatDetail.editable" @input="$event.target.setCustomValidity('')" @change="seatChange(i,'count',$event.target.value,$event)">向</label>
          </div>
          <small v-if="seatDetail.hint">{{seatDetail.hint}}</small>
          <details v-if="!seatDetail.editable" class="ce-seat-source"><summary>核对调节原文</summary><input type="text" aria-label="座椅调节原文" :value="value" @change="send($event.target.value.trim() || '✕')"></details>
        </template>
        <template v-else-if="[1,37].includes(no) && simpleCount">
          <input type="number" min="0" :step="no===1?'any':'1'" :aria-label="no===1?'纯电续航':'扬声器数量'" :value="count" @input="countInput($event.target.value)" @blur="countCommit($event.target.value)" @change="countCommit($event.target.value)">
          <span>{{no===1?'km':'个'}}</span>
        </template>
        <template v-else-if="[21,22,29].includes(no)">
          <select aria-label="屏幕状态" :value="screen.state" @change="screenChange('state',$event.target.value)"><option value="present">有</option><option value="absent">无配置</option><option value="pending">待定</option><option value="optional">选装</option></select>
          <input aria-label="屏幕尺寸" type="number" min="0.1" max="100" step="0.01" :value="screen.size" :disabled="['absent','pending'].includes(screen.state)" @input="screenChange('size',$event.target.value)"><span>英寸</span>
          <label v-if="no===29"><input type="checkbox" :checked="screen.lcd" :disabled="['absent','pending'].includes(screen.state)" @change="screenChange('lcd',$event.target.checked)">全液晶</label>
          <small v-if="screen.state==='pending' || screen.suffix || screen.state==='optional' || !screen.size">原文：{{value}}{{!screen.size && ['present','optional'].includes(screen.state)?'；尺寸未注明':''}}</small>
        </template>
        <template v-else-if="no===20 && simpleMirror">
          <label v-for="part in ['电调','折叠','加热']" :key="part">{{part}}<select class="ce-binary" :aria-label="part" :value="mirrorText.includes(part)?'●':'✕'" @change="mirrorChange(part,$event.target.value)"><option value="✕">无</option><option value="●">有</option></select></label>
        </template>
        <template v-else-if="supportSeats">
          <label v-for="(seat,i) in supportSeats" :key="seat.name">{{seat.name}}<select class="ce-binary" :aria-label="seat.name+supportFeature" :value="seat.present?'●':'✕'" @change="supportChange(i,$event.target.value)"><option value="✕">无</option><option value="●">有</option></select></label>
        </template>
        <template v-else>
          <select v-if="choices && !custom" class="ce-main-choice" :value="value" aria-label="配置" @change="choose"><option v-for="v in options" :key="v" :value="v">{{label(v)}}</option><option value="__custom__">自定义填写…</option></select>
          <input v-else type="text" aria-label="配置自定义值" :value="value" @change="send($event.target.value.trim() || '✕')">
          <small v-if="[1,20,37].includes(no) && !absent(value)">保留原文；{{no===20?'分项未完整展开，请核对后选择配置。':'请核对后填写明确的数值和单位。'}}</small>
          <small v-if="[46,47].includes(no)">原文座位未完整说明，请核对后选择主驾、副驾或前排配置。</small>
        </template>
      </div>`
  };

  function mount(root, {model, kind, names = {}, choices, parseSeatAdjust, updateSnapshot, cascade, onChange, review = false}) {
    unmount(root);
    root.onchange = null; root.onfocusout = null;
    const app = createApp({
      components: {ConfigCell:Cell},
      setup() {
        const revision = ref(0);
        const search = ref('');
        const locatedKey = ref('');
        const hasQuery = computed(() => search.value.trim().length > 0);
        let locateTimer = null;
        const dirtyCells = ref(new Set());
        const dirtyKey = (no, i, sub = '') => `${no}:${i}:${sub}`;
        const cells = kind === 'snapshot' ? model.cells : model.items;
        const rows = computed(() => {
          revision.value;
          return [...cells].sort((a,b)=>configurationOrderKey(a.no)-configurationOrderKey(b.no)).flatMap(c => {
            if (c.merged_into || Number(c.no)===2) return [];
            if (c.no===36) {
              const rows = ['通风','加热','按摩','头枕音响'].map(f=>({cell:c,key:'36-'+f,name:'座椅'+f,subs:['主驾'+f,'副驾'+f]}));
              rows.push({cell:c,key:'36-rear',name:'座椅二排功能',rear:true,subs:['二排通风','二排加热','二排按摩','二排头枕音响']});
              const subs = kind==='snapshot' ? [...new Set(Object.values(c.values).flatMap(v=>v&&typeof v==='object'?Object.keys(v):[]))] : (c.subs||[]).map(s=>s.sub);
              return rows.concat(subs.filter(s=>!rows.some(r=>r.subs.includes(s))).map(s=>({cell:c,key:'36-'+s,name:'座椅功能 · '+s,sub:s})));
            }
            const subs = kind==='snapshot' ? [...new Set(Object.values(c.values).flatMap(v=>v&&typeof v==='object'?Object.keys(v):[]))] : (c.subs||[]).map(s=>s.sub);
            const name = names[c.no] || c.name || String(c.no);
            const detailRows=subs.map(s=>({cell:c,key:c.no+'-'+s,name:name+' · '+s,sub:s}));
            return kind==='snapshot' && subs.length ? detailRows : [{cell:c,key:String(c.no),name}, ...detailRows];
          });
        });
        const groups = computed(() => {
          let serial = 0;
          return groupRows(rows.value, row=>row.cell.no).map(group => ({...group,
            rows:group.rows.map(row => ({...row, serial:++serial}))}));
        });
        function get(c,i,sub) {
          revision.value;
          if (kind==='snapshot') {const v=c.values[model.trims[i].name]; return sub ? v?.[sub] ?? (typeof v==='string' && v.includes('[待定]') ? v : '✕') : v ?? '✕';}
          return sub ? c.subs?.find(s=>s.sub===sub)?.values[i] ?? '✕' : c.values[i] ?? '✕';
        }
        function change(c,i,sub,value) {
          if(kind==='snapshot') updateSnapshot(model,c.no,model.trims[i].name,value,sub||'');
          else {
            let target=c;
            if(sub) {c.subs ||= []; target=c.subs.find(s=>s.sub===sub); if(!target) {target={sub,values:model.trims.map(()=> '✕')}; c.subs.push(target);}}
            const original=[...target.values], edited=[...original]; edited[i]=value;
            target.values=cascade(original,edited);
          }
          dirtyCells.value.add(dirtyKey(c.no, i, sub || ''));
          revision.value++; onChange();
        }
        function price(i,e) {
          const n=e.target.value===''?null:Number(e.target.value);
          if(n!==null&&(!Number.isFinite(n)||n<=0)) {e.target.setCustomValidity('指导价应为正数，单位万元');e.target.reportValidity();return;}
          e.target.setCustomValidity('');model.trims[i].price_guide=n;dirtyCells.value.add(dirtyKey('price', i));revision.value++;onChange();
        }
        function rename(i,e) {
          const trim=model.trims[i], old=trim.name, name=e.target.value.trim();
          if(!name || model.trims.some((t,j)=>j!==i && t.name===name)) {
            e.target.setCustomValidity('版型名称不能为空或重复');e.target.reportValidity();return;
          }
          e.target.setCustomValidity('');
          if(name===old)return;
          for(const c of cells) {
            c.values[name]=c.values[old];delete c.values[old];
            if(c.links) {
              if(old in c.links){c.links[name]=c.links[old];delete c.links[old];}
              for(const [child,link] of Object.entries(c.links)) {
                if(link===old)c.links[child]=name;
                else if(link&&typeof link==='object')for(const sub of Object.keys(link))if(link[sub]===old)link[sub]=name;
              }
            }
          }
          for(const t of model.trims)if(t.base===old)t.base=name;
          if(kind==='snapshot' && model.options && old in model.options) {model.options[name]=model.options[old];delete model.options[old];}
          trim.name=name;revision.value++;onChange();
        }
        function optionText(i) {
          revision.value;
          return (model.options?.[model.trims[i].name] || []).join('\n');
        }
        function options(i,value) {
          model.options ||= {};
          model.options[model.trims[i].name]=[...new Set(value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean))];
          dirtyCells.value.add(dirtyKey('options', i));
          revision.value++;onChange();
        }
        function isDirty(row, i) {
          revision.value;
          if (row.subs) return row.subs.some(s => dirtyCells.value.has(dirtyKey(row.cell.no, i, s)));
          return dirtyCells.value.has(dirtyKey(row.cell.no, i, row.sub || ''));
        }
        function isMetaDirty(kindKey, i) {
          revision.value;
          return dirtyCells.value.has(dirtyKey(kindKey, i));
        }
        function metadata(t,key,value) {t[key]=value;revision.value++;onChange();}
        function priceSource(t) {
          const reference = t.price_reference == null ? '未写价格' : t.price_reference+'万元';
          if(t.price_source==='指导价') return `指导价来源：${reference}；${t.price_guide==null?'请核对后填写':'已填入，请核对'}。`;
          if(t.price_source==='TP价格') return `TP价格：${reference}，仅作参考；指导价请另填。`;
          return `原页价格：${reference}，口径未确定；请确认后填写指导价。`;
        }
        function rowExtraText(row) {
          const vals = model.trims.map((_, i) => {
            if (row.subs) return row.subs.map(s => String(get(row.cell, i, s) ?? '')).join(' ');
            return String(get(row.cell, i, row.sub) ?? '');
          });
          if (review && row.cell.basis) vals.push(row.cell.basis);
          return vals.join(' ');
        }
        function rowMatches(row, groupName = '') {
          if (!hasQuery.value) return true;
          const primaryFields = [
            row.name,
            groupName,
            '#' + row.serial,
            '#' + row.cell.no,
            String(row.serial),
            String(row.cell.no),
            SEARCH_ALIASES[row.cell.no] || '',
            ...(row.subs || []),
            row.sub || '',
          ];
          return fuzzyMatch(search.value, primaryFields, rowExtraText(row));
        }
        function groupMatchCount(group) {
          return group.rows.filter(row => rowMatches(row, group.name)).length;
        }
        function groupVisible(group) {
          return !hasQuery.value || groupMatchCount(group) > 0;
        }
        function metaVisible(kindKey) {
          if (kindKey === 'name') {
            return review && (!hasQuery.value || fuzzyMatch(search.value, ['版型名称', '基本信息'], model.trims.map(t => t.name).join(' ')));
          }
          if (kindKey === 'price') {
            return kind === 'snapshot' && (!hasQuery.value || fuzzyMatch(search.value, ['指导价', '指导价（万元）', '价格', '万元'], model.trims.map(t => t.price_guide ?? '').join(' ')));
          }
          if (kindKey === 'range') {
            return review && (!hasQuery.value || fuzzyMatch(search.value, ['续航备注', '续航', '备注'], model.trims.map(t => t.range || '').join(' ')));
          }
          if (kindKey === 'options') {
            return kind === 'snapshot' && (!hasQuery.value || fuzzyMatch(search.value, ['选装配置', '选配', '选装包'], model.trims.map(t => (model.options?.[t.name] || []).join(' ')).join(' ')));
          }
          return false;
        }
        const matchedRows = computed(() => groups.value.flatMap(g => g.rows.filter(r => rowMatches(r, g.name))));
        const totalMatched = computed(() => {
          if (!hasQuery.value) return rows.value.length;
          const metaHits = ['name', 'price', 'range', 'options'].filter(k => metaVisible(k)).length;
          return matchedRows.value.length + metaHits;
        });
        function clearSearch() { search.value = ''; }
        function locateRow(key) {
          const k = String(key);
          if (locateTimer && typeof clearTimeout === 'function') clearTimeout(locateTimer);
          locatedKey.value = k;
          search.value = '';
          afterRender(() => {
            if (typeof root.querySelectorAll !== 'function') return;
            const target = [...root.querySelectorAll('tbody tr[data-row-key]')].find(el => el.dataset?.rowKey === k);
            if (!target) return;
            if (typeof root.scrollTo === 'function' && typeof target.offsetTop === 'number') {
              root.scrollTo({top: Math.max(0, target.offsetTop - 96), behavior: 'smooth'});
            } else {
              target.scrollIntoView?.({block: 'center'});
            }
          });
          if (typeof setTimeout === 'function') {
            locateTimer = setTimeout(() => {
              if (locatedKey.value === k) locatedKey.value = '';
              locateTimer = null;
            }, 2600);
          }
        }
        function locateFirst() {
          const first = matchedRows.value[0];
          if (first) locateRow(first.key);
        }
        controls.set(root, {
          revealAllSync() {
            search.value = '';
            locatedKey.value = '';
            if (typeof root.querySelectorAll === 'function') {
              for (const tr of root.querySelectorAll('tbody tr')) {
                if (tr.style) tr.style.display = '';
              }
            }
          },
          cleanup() {
            if (locateTimer && typeof clearTimeout === 'function') { clearTimeout(locateTimer); locateTimer = null; }
          }
        });
        return {rows,groups,trims:model.trims,kind,get,change,choices,parseSeatAdjust,price,review,rename,metadata,priceSource,optionText,options,isDirty,isMetaDirty,search,locatedKey,hasQuery,rowMatches,groupMatchCount,groupVisible,metaVisible,matchedRows,totalMatched,clearSearch,locateRow,locateFirst};
      },
      template: `<div class="ce-search-bar" role="search">
        <span class="ce-search-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg></span>
        <input type="search" class="ce-search-input" data-editor-search="1" v-model="search" placeholder="搜索配置项或缩写（如：360、电尾、智驾、座椅 加热、#13）" aria-label="搜索配置项" @keydown.enter.prevent="locateFirst" @keydown.escape="clearSearch">
        <span v-if="hasQuery" class="ce-search-count">匹配 {{totalMatched}} 项</span>
        <button v-if="hasQuery && matchedRows.length" type="button" class="ce-search-locate-first" @click="locateFirst" title="展开完整表格并定位到首条匹配">定位首项</button>
        <button v-if="hasQuery" type="button" class="ce-search-clear" @click="clearSearch" aria-label="清空配置搜索">清空</button>
      </div><table class="grid ce-table"><thead><tr><th>#</th><th>配置项</th><th v-for="(t,i) in trims" :key="i">{{t.name}}</th><th v-if="review">依据</th></tr></thead><tbody>
        <tr v-if="review" v-show="metaVisible('name')"><td class="no">—</td><td>版型名称</td><td v-for="(t,i) in trims" :key="i"><input type="text" aria-label="版型名称" :value="t.name" @change="rename(i,$event)"></td><td></td></tr>
        <tr v-if="kind==='snapshot'" v-show="metaVisible('price')"><td class="no">—</td><td>指导价（万元）</td><td v-for="(t,i) in trims" :key="i" :class="{'ce-dirty':isMetaDirty('price',i)}"><input type="number" min="0.01" step="0.01" aria-label="指导价（万元）" :value="t.price_guide" @change="price(i,$event)"><small v-if="review && t.price_source">{{priceSource(t)}}</small></td><td v-if="review"></td></tr>
        <template v-if="review"><tr v-for="field in [{key:'range',name:'续航备注'}]" :key="field.key" v-show="metaVisible('range')"><td class="no">—</td><td>{{field.name}}</td><td v-for="(t,i) in trims" :key="i"><input type="text" :aria-label="field.name" :value="t[field.key] || ''" @change="metadata(t,field.key,$event.target.value)"></td><td></td></tr></template>
        <template v-for="group in groups" :key="group.name">
        <tr class="ce-group-row" v-show="groupVisible(group)"><th :colspan="trims.length+2+(review?1:0)"><span class="ce-group-title">{{group.name}}<span class="ce-group-count">{{hasQuery ? groupMatchCount(group) + ' / ' + group.rows.length : group.rows.length}} 项</span></span></th></tr>
        <tr v-for="row in group.rows" :key="row.key" :data-row-key="row.key" v-show="rowMatches(row, group.name)" :class="{'ce-row-located':locatedKey===row.key}"><td class="no">{{row.serial}}</td><td><div class="ce-name-cell"><span>{{row.name}}</span><button v-if="hasQuery" type="button" class="ce-locate-btn" @click="locateRow(row.key)" :aria-label="'定位到 '+row.name" title="展开完整表格并定位到此行">定位</button></div></td><td v-for="(t,i) in trims" :key="i" :class="{'ce-dirty':isDirty(row,i)}">
          <div v-if="row.subs" class="ce-seat-functions" :class="{'ce-rear-functions':row.rear}"><label v-for="sub in row.subs" :key="sub">{{row.rear ? sub.slice(2) : sub.slice(0,2)}}<config-cell :no="row.cell.no" :sub="sub" :value="get(row.cell,i,sub)" @change="change(row.cell,i,sub,$event)"/></label></div>
          <config-cell v-else :no="row.cell.no" :sub="row.sub" :kind="kind" :choices="choices(row.cell.no,kind)" :parse-seat-adjust="parseSeatAdjust" :value="get(row.cell,i,row.sub)" @change="change(row.cell,i,row.sub,$event)"/>
        </td><td v-if="review"><input type="text" aria-label="配置依据" :value="row.cell.basis || ''" @change="metadata(row.cell,'basis',$event.target.value)"></td></tr></template>
        <template v-if="metaVisible('options')"><tr v-if="kind==='snapshot'"><td class="no">—</td><td>选装配置<small>每行一项，仅本版型展示，不参与赋值</small></td><td v-for="(t,i) in trims" :key="i" :class="{'ce-dirty':isMetaDirty('options',i)}"><textarea :aria-label="t.name+'选装配置'" :value="optionText(i)" @change="options(i,$event.target.value)"></textarea></td><td v-if="review"></td></tr></template>
        <tr v-if="hasQuery && !totalMatched" class="ce-empty-row"><td :colspan="trims.length+2+(review?1:0)">未找到与「{{search.trim()}}」匹配的配置项 <button type="button" class="ce-search-clear" @click="clearSearch">清空搜索</button></td></tr></tbody></table>`
    });
    root.classList.add('vue-config-editor');
    app.mount(root); mounted.set(root,app);
  }
  function unmount(root) {
    controls.get(root)?.cleanup?.(); controls.delete(root);
    mounted.get(root)?.unmount(); mounted.delete(root);
    root.classList.remove('vue-config-editor');
  }
  function validate(root) {
    if (typeof document !== 'undefined' && document.activeElement && root?.contains?.(document.activeElement)
        && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    const inputs = [...root.querySelectorAll('input')].filter(input => !input.dataset?.editorSearch);
    for (const input of inputs) {
      if (typeof input.checkValidity === 'function' && !input.checkValidity()) {
        controls.get(root)?.revealAllSync?.();
        input.scrollIntoView?.({block: 'center'});
        input.reportValidity?.();
        return false;
      }
      if (typeof input.reportValidity === 'function' && !input.reportValidity()) {
        controls.get(root)?.revealAllSync?.();
        input.scrollIntoView?.({block: 'center'});
        return false;
      }
    }
    return true;
  }
  window.ConfigEditor = {mount,unmount,validate,isMounted:root=>mounted.has(root),groupRows,fuzzyMatch,SEARCH_ALIASES};
})();
