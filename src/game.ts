import banks from './banks.json'

// Reserve a point per flip until the floor, including reopens.
function curve(size:number, decay:number) {
  return Array.from({length:size*size},(_,i)=>
    Math.max(80+size*size-1-i, Math.round(1000*decay**i)))
}
export const levels = [
  {label:'简单',size:6,limit:9,min:1.1,max:1.3,points:curve(6,.86)},
  {label:'普通',size:8,limit:8,min:1.3,max:1.6,points:curve(8,.88)},
  {label:'困难',size:10,limit:7,min:1.5,max:1.9,points:curve(10,.9)}
]

const ranks = [
  [100,'米哈游在逃员工','交代一下，这几张图里哪张是你画的？','工牌别藏了，已经看见了。'],
  [95,'人形图鉴','给你一根头发，你能报出整套配装。','你这双眼睛，开了元素视野吧？'],
  [85,'骨灰级玩家','你每天的委托是背立绘吗？','派蒙忘了谁是谁，都得来问你。'],
  [70,'资深玩家','嘴上说退坑，眼睛还在全勤。','有些衣角，已经刻进了 DNA。'],
  [55,'休闲玩家','熟人全认得，生人全靠缘分。','看得出来，至少抽卡的时候很认真。'],
  [40,'萌新','别慌，先把传送锚点开了。','再逛两圈提瓦特，下次换你出题。'],
  [25,'云玩家','你认识他们，他们还没见过你。','是不是只看过角色池的封面？'],
  [10,'纯云玩家','游戏没下，攻略倒是收藏了一整套。','你的冒险等级，全在弹幕里。'],
  [0,'串子','说吧，谁派你来搅局的？','你是不是在挑战避开所有正确答案？']
] as const

export function verdict(score:number,maximum:number,hell:boolean) {
  const [tier,title,a,b]=ranks.find(([min])=>score*100>=min*maximum)!
  if(hell){
    const comment=tier===100?'一格就能默写全名？输入法都没你快。':
      tier>=85?'四个选项全撤了，也没能难住你。':
      tier>=55?'认得出衣角，差点输给了生僻字。':
      tier>=25?'名字就在嘴边，怎么一到键盘上就没了？':
      '建议先从四选一开始，给运气一个机会。'
    return {title,comment}
  }
  return {title,comment:Math.random()<.5?a:b}
}
type Bank = typeof banks[number]

function shuffle<T>(input:T[]) {
  const a = [...input]
  for(let i=a.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1))
    ;[a[i],a[j]]=[a[j],a[i]]
  }
  return a
}

export function names(bank: Bank) {
  return [...new Set(bank.pictures.map(pic=>pic.name))]
}

export function drawPictures(bank: Bank) {
  return shuffle(names(bank)).slice(0,10).map(name=>
    shuffle(bank.pictures.filter(p=>p.name===name))[0])
}

export function makeRound(bank: Bank, level:typeof levels[number], pictures:Bank['pictures']) {
  const all = names(bank)
  return pictures.map(pic=>{
    const others=shuffle(all.filter(n=>n!==pic.name)).slice(0,3)
    return { ...pic, options: shuffle([pic.name,...others]), x:Math.random(), y:Math.random(),
      zoom:level.min+Math.random()*(level.max-level.min) }
  })
}

// Position the full image inside the viewport, so every tile shares one crop.
export function framing(q:ReturnType<typeof makeRound>[number], full:boolean) {
  const ratio=q.width/q.height / 1.6
  const w=full ? Math.min(1,ratio) : Math.max(1,ratio)*q.zoom
  const h=w/ratio
  return { width:w*100+'%',height:h*100+'%',left:(1-w)*(full ? .5 : q.x)*100+'%',top:(1-h)*(full ? .5 : q.y)*100+'%' }
}
