/* Vue island for the configuration-ladder trim selector. */
(() => {
  const {createApp, ref, computed} = Vue;
  let current = null;

  function mount(root, trims) {
    current?.unmount();
    const prices = trims.map(trim => {
      const match = String(trim.price_guide ?? '').replace(/,/g, '').match(/\d+(?:\.\d+)?/);
      return match ? Number(match[0]) : Infinity;
    });
    const priceOrder = [...trims.keys()].sort((a, b) => prices[a] - prices[b] || a - b);

    const app = createApp({
      setup() {
        const used = ref(trims.map(() => true));
        const baseTrim = ref(priceOrder[0] ?? '');
        const bases = ref(Object.fromEntries(priceOrder.map((i, pos) => [i, priceOrder[pos - 1] ?? ''])));
        const order = computed(() => baseTrim.value === '' ? priceOrder
          : [baseTrim.value, ...priceOrder.filter(i => i !== baseTrim.value)]);

        // 按原始下标记录每行之前已选的版型数，供比较基准下拉框和校验共用。
        const selection = computed(() => {
          const indices = [];
          const preceding = [];
          for (const i of order.value) {
            preceding[i] = indices.length;
            if (used.value[i]) indices.push(i);
          }
          return {indices, preceding};
        });
        function options(i) {
          const {indices, preceding} = selection.value;
          return indices.slice(0, preceding[i]);
        }
        root.__stagePlan = () => selection.value.indices.map(target => {
          const base = bases.value[target];
          return {target, base: base === '' || base == null ? null : Number(base)};
        });

        let previousSelection = priceOrder;
        function repairBases() {
          const {indices, preceding} = selection.value;
          // 只有原先已选的非首行，空基准才表示用户手动指定了“基本配置”。
          const previousRows = new Set(previousSelection.slice(1));
          indices.forEach((i, pos) => {
            const base = bases.value[i];
            if (base === '' && previousRows.has(i)) return;
            if (base === '' || base == null || !used.value[base] || preceding[base] >= pos) {
              bases.value[i] = indices[pos - 1] ?? '';
            }
          });
          previousSelection = indices;
        }
        function chooseBase(value = baseTrim.value) {
          if (value === '' || !priceOrder.includes(Number(value))) return;
          baseTrim.value = Number(value);
          used.value[baseTrim.value] = true;
          repairBases();
        }
        function toggle(i) {
          if (!used.value[i]) bases.value[i] = '';
          if (baseTrim.value === '' || !used.value[baseTrim.value]) {
            baseTrim.value = priceOrder.find(j => used.value[j]) ?? '';
          }
          repairBases();
        }

        function setAll(selected) {
          if (selection.value.indices.length === (selected ? trims.length : 0)) return;
          used.value = trims.map(() => selected);
          if (selected) {
            if (baseTrim.value === '') baseTrim.value = previousSelection[0] ?? priceOrder[0];
            repairBases();
          } else {
            baseTrim.value = '';
          }
          root.dispatchEvent(new Event('change', {bubbles: true}));
        }
        return {trims, priceOrder, baseTrim, order, used, bases, options, toggle, chooseBase, selection, setAll};
      },
      template: `
        <div class="stage-editor-grid">
          <label class="row">
            基本版型
            <select id="stage-primary-base" v-model="baseTrim" @change="chooseBase()" :disabled="!trims.length">
              <option v-if="baseTrim === ''" value="" disabled>请选择基本版型</option>
              <option v-for="i in priceOrder" :key="i" :value="i">
                {{trims[i].name}}（{{trims[i].price_guide ?? '待核'}}万）
              </option>
            </select>
          </label>
          <div class="stage-selection-tools">
            <span class="stage-selection-count" role="status">已选 {{selection.indices.length}} / {{trims.length}}</span>
            <button type="button" class="quiet-button" :disabled="selection.indices.length === trims.length"
                    @click="setAll(true)">全选</button>
            <button type="button" class="quiet-button" :disabled="!selection.indices.length"
                    @click="setAll(false)">清空选择</button>
          </div>
          <div class="stage-trim-head" aria-hidden="true">
            <span>输出版型 / 指导价</span>
            <span>相对哪个版型比较</span>
          </div>
          <div v-for="i in order" :key="i" class="stage-trim-row">
            <label>
              <input class="stage-use" :data-i="i" type="checkbox" v-model="used[i]" @change="toggle(i)">
              {{trims[i].name}}（{{trims[i].price_guide ?? '待核'}}万）
            </label>
            <select class="stage-base" :aria-label="trims[i].name + '的比较基准'" :data-i="i"
                    v-model="bases[i]" :disabled="!used[i] || i === baseTrim">
              <option value="">基本配置</option>
              <option v-for="j in options(i)" :key="j" :value="j">{{trims[j].name}}</option>
            </select>
          </div>
        </div>`
    });
    root.replaceChildren();
    app.mount(root);
    current = app;
  }

  window.StageEditor = {mount, plan: root => root?.__stagePlan?.() || []};
})();
