import fs from 'node:fs'
const j = JSON.parse(fs.readFileSync('figma.json','utf8'))
const hex = c => c ? ('#'+[c.r,c.g,c.b].map(v=>Math.round(v*255).toString(16).padStart(2,'0')).join('')) : null
const fills = n => (n.fills||[]).filter(f=>f.visible!==false).map(f=>f.type==='SOLID'?hex(f.color):'GRAD').join('|')||'none'
const VERB = /批准|拒绝|驳回|发送|提交|保存|取消|确定|通过|应用|忽略|重试|创建|新建|添加|删除|编辑|导出|下载|复制|分享|确认|下一步|完成|开始|停止|启用|停用|连接|断开|授权|登录|注册|搜索|筛选|查看全部|加载更多|展开|收起|关闭|打开|选择|上传|打印|预览|发布|撤回|归档|恢复|置顶|取消置顶|标记|清除|重置|立即|稍后|知道了|好的|跳过|查看详情|了解更多|免费试用|升级|购买|续费|管理|设置|自定义|全部|进行中|已完成|待处理|草稿|回收站/
const stats = {}
function walk(n, pm) {
  if (n.type==='TEXT' && VERB.test(n.name||'')) {
    let p = pm.get(n); const frames=[]
    while (p && frames.length<2) { if (p.type==='FRAME'||p.type==='INSTANCE') frames.push(p); p = pm.get(p) }
    const f = frames[0]; if (!f) return
    const b = f.absoluteBoundingBox||{}; const w=Math.round(b.width||0), h=Math.round(b.height||0)
    if (w<40||w>600||h<20||h>80) return
    const r = f.rectangleCornerRadii ? JSON.stringify(f.rectangleCornerRadii) : String(f.cornerRadius??'-')
    const key = w+'x'+h+' r='+r+' fill='+fills(f)
    stats[key] = (stats[key]||0)+1
  }
  for (const c of n.children||[]) walk(c, pm)
}
function findNode(n,id){ if(!n) return null; if(n.id===id) return n; for(const c of n.children||[]){const r=findNode(c,id); if(r) return r} return null }
for (const sid of ['630:2','633:2','631:2','717:2','721:2','670:2','635:2']) {
  const scr = findNode(j.document, sid); if (!scr) continue
  const pm = new Map(); (function b(n,p){pm.set(n,p);for(const c of n.children||[])b(c,n)})(scr,null)
  walk(scr, pm)
}
for (const [k,c] of Object.entries(stats).sort((a,b)=>b[1]-a[1]).slice(0,40)) console.log(c+'x '+k)
