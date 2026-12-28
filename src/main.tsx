import {useState, useEffect, useRef, useMemo} from 'react'
import {createRoot} from 'react-dom/client'
import {Trophy, CircleHelp, ChevronDown, ArrowRight, ChevronLeft, ChevronRight, Layers, X, Flame, House, RotateCcw, Check, Copy, Infinity as Unlimited, Images} from 'lucide-react'
import banks from './banks.json'
import {levels, verdict, drawPictures, makeRound, framing, names} from './game'
import './style.css'
import {Volume2, VolumeX} from 'lucide-react'
import {isMuted, play, setMuted, preloadSounds} from './sound'

function warm(src:string) {
  const img=new Image()
  img.fetchPriority='low'
  img.src=src
  return img
}

type RecordItem={score:number, hits:number, date:string}
type Modal='copy'|'help'|'exit'|'history'|'banks'|'image'|null
function historyFor(key:string):RecordItem[]{
  try { const data=JSON.parse(localStorage.getItem(key)||'[]'); return Array.isArray(data)?data:[] }
  catch {return []}
}
function Crystal(){
  return <svg viewBox="0 0 48 48" aria-hidden="true" className="star crystal"
    fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinejoin="round">
    <path d="M24 2 31 16 46 24 31 32 24 46 17 32 2 24 17 16Z"/>
    <path d="M24 2 27 21 46 24 27 27 24 46 21 27 2 24 21 21Z" fill="currentColor" fillOpacity=".32"/>
    <path d="m17 16 4 5m6 0 4-5m0 16-4-5m-6 0-4 5"/>
  </svg>
}
function Star(){
  return <svg viewBox="0 0 48 48" aria-hidden="true" className="star">
    <path fill="currentColor" d="M24 0Q26 21 48 24Q26 26 24 48Q22 27 0 24Q22 21 24 0"/>
    <path fill="none" stroke="currentColor" d="M24 5L43 24 24 43 5 24Z"/><path fill="#191b20" d="M24 16L27 24 24 32 21 24Z"/>
  </svg>
}
function App(){
  const [silent,setSilent]=useState(isMuted)
  function toggleSound(){
    setMuted(!silent)
    setSilent(!silent)
  }
  const [bank,setBank]=useState(banks[0])
  const count=Math.min(10,names(bank).length)
  const [level,setLevel]=useState(levels[1])
  const {size,label,points}=level
  // Keep earlier 4×4 scores accessible.
  const key='shiying:'+bank.title+':'+count+(size===4?'':':'+size)
  const [records,setRecords]=useState(()=>historyFor(key))
  useEffect(()=>setRecords(historyFor(key)),[key])
  const [award,setAward]=useState({title:'',comment:''})
  const [copied,setCopied]=useState(false)
  const [saved,setSaved]=useState(true)
  const [modal,setModal]=useState<Modal>(null)
  const dialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{if(modal) dialog.current?.showModal(); else dialog.current?.close()},[modal])
  const gallery=[...bank.pictures].reverse()
  const [slide,setSlide]=useState(()=>{
    let previous: string|null=null
    try { previous=sessionStorage.getItem('shiying:lastPortrait') } catch { /* Storage unavailable */ }
    const choices=gallery.map((_,i)=>i).filter(i=>gallery[i].src!==previous)
    return choices[Math.floor(Math.random()*choices.length)]??0
  })
  const portrait=gallery[slide]
  useEffect(()=>{
    try { sessionStorage.setItem('shiying:lastPortrait',portrait.src) } catch { /* Storage unavailable */ }
  },[portrait.src])
  const [round,setRound]=useState<ReturnType<typeof makeRound>>([])
  const [index,setIndex]=useState(0)
  const [tiles,setTiles]=useState<number[]>([])
  const [answers,setAnswers]=useState<{choice:string,earned:number,used:number}[]>([])
  const [loaded,setLoaded]=useState(false)
  const [failed,setFailed]=useState(false)
  const [attempt,setAttempt]=useState(0)
  const q=round[index], result=answers[index]
  const playing=!!q
  const upcoming=useMemo(()=>playing ? [] : drawPictures(bank),[bank,playing])
  const [shown,setShown]=useState('')
  const total=answers.reduce((a,b)=>a+b.earned,0)
  const streak=answers.length-1-answers.findLastIndex(a=>a.earned===0)
  const hits=answers.filter(a=>a.earned).length
  const available=points[Math.max(0,tiles.length-1)]
  const best=Math.max(0,...records.map(r=>r.score))
  const average=(answers.reduce((n,a)=>n+a.used,0)/count).toFixed(1)
  const accuracy=Math.round(hits/count*100)+'%'
  const report=[
    '《云玩家检测器》',bank.title+' · '+label+' · '+size+'×'+size,
    '鉴定结果：'+award.title, '得分：'+total+' / '+count*1000,
    '正确率：'+accuracy+'　平均翻开：'+average+' 格',award.comment
  ].join('\n')
  async function copyReport(){
    try {await navigator.clipboard.writeText(report);setCopied(true)}
    catch {setModal('copy')}
  }
  function resetQuestion(i:number){
    setIndex(i);setTiles([]);setLoaded(false);setFailed(false)
  }
  function start(){
    play('start')
    setCopied(false);setRound(makeRound(bank,level,upcoming));setAnswers([]);resetQuestion(0)
  }
  function next(){
    if(index===round.length-1){
      play(total===count*1000?'perfect':'finish')
      setAward(verdict(total,count))
      const list=[{score:total,hits,date:new Date().toLocaleDateString()},...records]
      setRecords(list)
      try{localStorage.setItem(key,JSON.stringify(list));setSaved(true)}catch{setSaved(false)}
    } else play('turn')
    resetQuestion(index+1)
  }
  function choose(choice:string){
    if(result||!tiles.length)return
    play(q.name===choice?'correct':'wrong')
    setAnswers([...answers,{choice,earned:q.name===choice?available:0,used:tiles.length}])
  }
  function home(){setRound([]);setModal(null);setAnswers([])}
  useEffect(()=>{
    preloadSounds()
    if(import.meta.env.PROD && 'serviceWorker' in navigator)
      void navigator.serviceWorker.register('./art-cache.js').catch(()=>{})
  },[])
  useEffect(()=>{
    if(upcoming.length) warm(upcoming[0].src)
  },[upcoming])
  useEffect(()=>{
    if(round.length || shown!==portrait.src) return
    const timer=setTimeout(()=>{
      for(const offset of [1,-1])
        warm(gallery[(slide+offset+gallery.length)%gallery.length].src)
    },1500)
    return ()=>clearTimeout(timer)
  },[round,shown,portrait.src,slide,bank])
  useEffect(()=>{
    if(!loaded || !q) return
    for(const pic of round.slice(index+1,index+3)) warm(pic.src)
  },[round,index,loaded])
  return <div className="game" onClickCapture={event=>{
    const button=(event.target as Element).closest('button')
    if(!button || button.disabled || button.matches('.sound,main .gold,.choices button,.board button:not(.zoom,.retry)'))return
    play(button.matches('.levels button,dialog .bank,.pager button')?'select':'tap')
  }}>
    <header>
      <button className="brand" onClick={()=>q?setModal('exit'):home()}><img src="./mark.svg" alt=""/>识图局</button>
      <nav>
        <button className="sound" aria-label="音效" aria-pressed={!silent}
          title={silent?'开启音效':'关闭音效'} onClick={toggleSound}>
          {silent?<VolumeX/>:<Volume2/>}
        </button>
        <button onClick={()=>setModal('history')}><Trophy/>最高分 <strong>{best}</strong></button>
        <i/><button onClick={()=>setModal('help')}><CircleHelp/>玩法说明</button>
      </nav>
    </header>
    {!round.length ? <main className="home">
      <section className="intro">
        <h1>云玩家检测器</h1>
        <p>原来，你也玩······</p>
        <button className="bank" onClick={()=>setModal('banks')}><Layers/> {bank.title} · 角色立绘 <ChevronDown/></button>
        <div className="levels" role="group" aria-label="难度">
          {levels.map(l=><button key={l.size} aria-pressed={level===l} onClick={()=>setLevel(l)}>
            {l.label}<small>{l.size} × {l.size}</small>
          </button>)}
        </div>
        <button className="gold" onClick={start}>开始检测 <ArrowRight/></button>
        <div className="meta"><Images/>{count} 题<i/><Unlimited/>不限时</div>
      </section>
      <section className="gallery" aria-label="立绘预览">
        <div className="art">
          <div className="orbit" aria-hidden="true">
            {Array.from({length:16},(_,i)=><b key={i} style={{
              transform:'rotate('+(i*22.5+i%3*4)+'deg) translateY(-'+(46+i*7%10)+'%)',
              opacity:.3+i%4*.15
            }}/>)}
          </div>
          <img key={portrait.src} src={portrait.src} alt={portrait.name} fetchPriority="high"
            onLoad={()=>setShown(portrait.src)}/>
        </div>
        <div className="pager">
          <button aria-label="上一张" onClick={()=>setSlide((slide+gallery.length-1)%gallery.length)}><ChevronLeft/></button>
          <span>{portrait.name}</span>
          <button aria-label="下一张" onClick={()=>setSlide((slide+1)%gallery.length)}><ChevronRight/></button>
        </div>
      </section>
    </main> : q ? <main className="play">
      <div className="status">
        <button aria-label="退出本局" onClick={()=>setModal('exit')}><House/></button>
        <span>{label} <strong>{index+1}</strong> / {count} 题</span>
        <span><Flame/>{streak} 连胜</span><span>总分 <strong>{total}</strong></span>
      </div>
      <div className={'board'+(result?' full':'')} key={index} style={{gridTemplate:"repeat("+size+",1fr) / repeat("+size+",1fr)"}}>
        <div className="picture">
          <img key={attempt} src={q.src} fetchPriority="high" draggable={false} alt={result?q.name:''} style={framing(q,!!result)}
            onLoad={()=>setLoaded(true)} onError={()=>setFailed(true)}/>
        </div>
        {Array.from({length:points.length},(_,i)=><button key={i} aria-label={'翻开第'+(i+1)+'格'}
          className={tiles.includes(i)?'open':''} disabled={!!result||!loaded||tiles.includes(i)}
          style={{transitionDelay:result?i*280/points.length+'ms':'0ms'}}
          onClick={()=>{play('tile');setTiles([...tiles,i])}}>{bank.title==='原神'?<Crystal/>:<Star/>}</button>)}
        {failed&&<button className="retry" onClick={()=>{setFailed(false);setAttempt(attempt+1)}}>加载失败，点击重试</button>}
        {result&&<button className="zoom" aria-label="查看完整立绘" onClick={()=>setModal('image')}><Images/></button>}
      </div>
      <div className="info" aria-live="polite">
        {result?<><strong>{result.earned?'答对了！':'答错了，答案是'} {q.name}</strong><b>+{result.earned} 分</b></>:
          <><span>{!loaded?'正在加载…':tiles.length?'已揭开 '+tiles.length+' / '+points.length+' 格':'选一格，看看是谁？'}</span><span>本题可得 <strong>{available}</strong> 分</span></>}
      </div>
      <div className="choices">{q.options.map((name,i)=><button key={name}
        disabled={!tiles.length||!!result} onClick={()=>choose(name)}
        className={result?(name===q.name?'right':name===result.choice?'wrong':'muted'):''}>
        <b>{'ABCD'[i]}</b>{name}{result&&(name===q.name?<Check/>:name===result.choice?<X/>:null)}
      </button>)}</div>
      {result&&<button className="gold next" onClick={next}>{index+1===count?'查看成绩':'下一题'}<ArrowRight/></button>}
    </main> : <main className="summary">
      <div className="eyebrow"><span/>鉴定完毕<span/></div>
      <h1>{award.title}</h1>
      <p>{award.comment}</p>
      <div className="score"><strong>{total}</strong> / {count*1000}</div>
      <p>{bank.title} · {label} · {count} 题<br/>正确率 {accuracy}　·　平均揭开 {average} 格</p>
      <div className="actions">
        <button className="bank" onClick={copyReport}>{copied?<Check/>:<Copy/>}{copied?'已复制':'复制战绩'}</button>
        <button className="gold" onClick={start}><RotateCcw/>再测一次</button>
      </div>
      {!saved&&<p>浏览器未能保存本局记录</p>}
      <div className="review">{answers.map((a,i)=><div key={i}><img src={round[i].src} alt=""/>{round[i].name}<strong>+{a.earned}</strong></div>)}</div>
      <button onClick={home}>返回首页</button>
    </main>}
    <dialog ref={dialog} onCancel={()=>setModal(null)} onClick={e=>{if(e.target===dialog.current)setModal(null)}}>
      <section><button className="close" aria-label="关闭" onClick={()=>setModal(null)}><X/></button>
      {modal==='banks'&&<><h2>选择题库</h2>{banks.map(b=><button className="bank" key={b.title} onClick={()=>{
        if(bank!==b){setBank(b);setSlide(Math.floor(Math.random()*b.pictures.length))}
        setModal(null)
      }}>{b.title} · 角色立绘　{names(b).length} 人 {bank===b&&<Check/>}</button>)}</>}
      {modal==='copy'&&<><h2>手动复制战绩</h2><textarea aria-label="战绩" rows={8} readOnly value={report} onFocus={e=>e.target.select()}/></>}
      {modal==='help'&&<><h2>玩法说明 · {label}</h2><p>每题随机缩放取景，分为 {size} × {size} 格。每局 {count} 题，不限时。任选一格翻开，再从四个名字中猜出角色。每题只能回答一次。</p><p>第一格可得 1000 分，之后每多翻一格，可得分数就会降低。透明格也计入格数。</p><p>答错得 0 分。连胜只作记录，不额外加分。按总分占满分的比例评定称号，各难度分开记录。</p>
        <div className="scale">{points.map((v,i)=><span key={v}>{i+1} 格<strong>{v}</strong></span>)}</div></>}
      {modal==='exit'&&<><h2>退出本局？</h2><p>本局进度与得分将不会保存。</p><button className="gold" onClick={()=>setModal(null)}>继续游戏</button><button onClick={home}>退出本局</button></>}
      {modal==='history'&&<><h2>{bank.title} · {label} · 历史成绩</h2><p>本机最高分　<strong>{best}</strong></p>{!records.length?'还没有完成的对局':records.map((r,i)=><div className="line" key={i}>{r.date}<span>答对 {r.hits}/{count}</span><strong>{r.score} 分</strong></div>)}</>}
      {modal==='image'&&<img className="large" src={q.src} alt={q.name}/>}
      </section>
    </dialog>
  </div>
}
createRoot(document.getElementById('root')!).render(<App/>)
