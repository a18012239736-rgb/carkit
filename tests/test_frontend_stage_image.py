from test_frontend_comparison_state import run_node


def test_image_export_uses_preview_order_and_skips_cancelled_and_stale_results():
    run_node(r"""
const button=node('#btn-stage-image'), status=node('#stage-export-status');
let panel=node('#ladder-visual'), preview, finish;
ST.stage={model:'测试车',exported:false};
context.$=s=>s==='#ladder-visual'?panel:node(s);
context.stageDisplayRevision=1;
context.stagePlan=()=>[{target:1,base:null},{target:0,base:1}];
context.buildLadderPanel=data=>data;
context.StageImage={render:source=>{preview=source;return 'png';}};
const calls=[];
context.api=(...args)=>{calls.push(args);return new Promise(resolve=>finish=resolve);};
load("$('#btn-stage-image').onclick =", '$("#btn-stage-export").addEventListener');

const first=button.onclick();await button.onclick();
assert.strictEqual(preview,panel);
assert.deepStrictEqual(calls,[['stage_export_image','测试车','png']]);
finish({ok:true,cancelled:true});await first;
assert(!ST.stage.exported && !button.dataset.busy);
panel=null;
const stale=button.onclick();
assert.deepStrictEqual(calls[1],['stage_preview',context.stagePlan()]);
context.stageDisplayRevision++;
finish({ok:true,model:'旧车型'});await stale;
assert.strictEqual(calls.length,2);

const fresh=button.onclick(), detached={model:'测试车'};
finish(detached);await new Promise(resolve=>setImmediate(resolve));
assert.strictEqual(preview,detached);
assert.deepStrictEqual(calls[3],['stage_export_image','测试车','png']);
finish({ok:true,path:'测试车.png'});await fresh;
assert(ST.stage.exported && status.textContent.includes('测试车.png'));
context.StageImage.render=()=>{throw new Error('图片过大');};
panel={};await button.onclick();
assert.strictEqual(status.textContent,'图片过大');
assert.strictEqual(status.className,'status err');
assert(!button.dataset.busy && button.textContent==='导出图片');
""")


def test_png_canvas_includes_all_summary_sections_in_card_order_and_wraps_long_items():
    run_node(r"""
const drawn=[], sizes=[];
const ctx={
  measureText:s=>({width:s.length*14}),fillText:s=>drawn.push(s),
  beginPath(){},rect(){},fill(){},stroke(){},fillRect(){},translate(){},scale(){},save(){},restore(){},
};
context.document={body:{},createElement:()=>({
  getContext:()=>ctx,toDataURL(mime){sizes.push([this.width,this.height]);return 'data:'+mime+';base64,abc';}
})};
context.getComputedStyle=()=>({fontFamily:'sans-serif'});
vm.runInContext(fs.readFileSync('ui/stage-image.js','utf8'),context);
const label=textContent=>({textContent});
const section=(name,...items)=>({
  previousElementSibling:{tagName:name==='选装'?'SUMMARY':'STRONG',textContent:name,
    classList:{contains:()=>name.endsWith('-：')}},
  children:items.map(label),
});
const card=(name,...groups)=>({
  classList:{contains:()=>name==='低配'},
  querySelector:selector=>({
    'h4':label(name),'.ladder-badge':label(name==='低配'?'基础版型':'差异配置'),
    '.ladder-price':{firstChild:label('11.99'),querySelector:s=>label(s==='small'?'万元':'同价')},
  })[selector],
  querySelectorAll:s=>s==='.ladder-card-summary ul'?groups:[],
});
const panel=cards=>({querySelector:()=>label('示例车 · 配置阶梯'),querySelectorAll:()=>cards});
const base=card('低配',section('基本配置：','全景天窗'));
const longText='超长配置'.repeat(14)+'（原15W）';
const high=card('高配',section('低配+：','座椅加热'),section('低配-：','全景天窗'),section('选装',longText));
const render=context.window.StageImage.render;
assert.strictEqual(render(panel([high,base])),'data:image/png;base64,abc');
assert(drawn.indexOf('高配') < drawn.indexOf('低配'));
for(const s of ['低配+：','座椅加热','低配-：','全景天窗','选装配置 · 1 项','基本配置：'])assert(drawn.includes(s),s);
assert(!drawn.includes(longText) && drawn.join('').includes(longText));
assert(!drawn.includes('）'));
render(panel([base]));
assert(sizes[0][0]>sizes[1][0] && sizes[0][1]>sizes[1][1]);
assert.throws(()=>render(panel([])),/勾选/);
assert.throws(()=>render(panel(Array(120).fill(base))),/图片过大/);
""")
