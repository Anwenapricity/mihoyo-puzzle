import {useState, useEffect, useRef, useMemo} from 'react'
import {createRoot} from 'react-dom/client'
import {Trophy, CircleHelp, ChevronDown, ArrowRight, ChevronLeft, ChevronRight, Layers, X, Flame, House, RotateCcw, Check, Copy, Infinity as Unlimited, Images} from 'lucide-react'
import banks from './banks.json'
import {matchesName} from './aliases'
import {levels, verdict, drawPictures, makeRound, framing, names} from './game'
import './style.css'
import {Disc3, Skull, Volume2, VolumeX} from 'lucide-react'
import {isMuted, play, setMuted, preloadSounds} from './sound'

// The local soundtrack is optional.
const [track]=Object.values(import.meta.glob<string>('../music/Liyue.mp3',
  {eager:true,query:'?url',import:'default'}))
const musicKey='shiying:music'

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
function StreakBurst(){
  return <div className="streak-burst" aria-hidden="true">
    <svg width="100%" height="100%">
      <rect width="100%" height="100%" rx="12" pathLength="100"/>
      <rect width="100%" height="100%" rx="12" pathLength="100"/>
    </svg>
    {[0,1,2,3].map(i=><div className="sparks" key={i}><Star/><Star/><Star/></div>)}
  </div>
}
function App(){
  const music=useRef<HTMLAudioElement>(null)
  const [spinning,setSpinning]=useState(false)
  const [musicOn,setMusicOn]=useState(()=>{
    try {return localStorage.getItem(musicKey)!=='off'} catch {return true}
  })
  function playMusic(){
    const player=music.current
    if(!player?.paused) return
    player.volume=.3
    void player.play().catch(error=>{
      if(error.name!=='AbortError' && error.name!=='NotAllowedError' && player.paused) setMusicOn(false)
    })
  }
  useEffect(()=>{
    if(!track || !musicOn) return
    playMusic()
    // Retry on a permitted gesture if the browser blocked autoplay.
    function retry(event:Event){
      if(event.target instanceof Element && event.target.closest('.music')) return
      playMusic()
    }
    document.addEventListener('click',retry,true)
    document.addEventListener('keydown',retry,true)
    return ()=>{
      document.removeEventListener('click',retry,true)
      document.removeEventListener('keydown',retry,true)
    }
  },[musicOn])
  function toggleMusic(){
    if(musicOn) music.current?.pause()
    else playMusic()
    setMusicOn(!musicOn)
    try {localStorage.setItem(musicKey,musicOn?'off':'on')} catch { /* Session only */ }
  }
  const [silent,setSilent]=useState(isMuted)
  function toggleSound(){
    setMuted(!silent)
    setSilent(!silent)
  }
  const [bank,setBank]=useState(banks[0])
  const count=Math.min(10,names(bank).length)
  const [level,setLevel]=useState(levels[1])
  const {size,label,points,limit}=level
  const [hell,setHell]=useState(false)
  const [draft,setDraft]=useState('')
  const mode=hell?'地狱模式':'常规模式'
  const multiplier=hell?1.5:1
  const maximum=count*1000*multiplier
  const key='shiying:limited:'+bank.title+':'+count+':'+size+(hell?':hell':'')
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
  const [{tiles,flips,closing},setView]=useState<{tiles:number[],flips:number,closing:number[]}>({tiles:[],flips:0,closing:[]})
  function reveal(i:number){
    play('tile')
    const animate=!window.matchMedia('(prefers-reduced-motion: reduce)').matches
    setView(prev=>{
      if(prev.tiles.includes(i))return prev
      const closing=prev.closing.filter(id=>id!==i)
      if(animate && prev.tiles.length===limit) closing.push(prev.tiles[0])
      return {tiles:[...prev.tiles,i].slice(-limit),flips:prev.flips+1,closing}
    })
  }
  function finishClose(i:number){
    setView(prev=>({...prev,closing:prev.closing.filter(id=>id!==i)}))
  }
  const [answers,setAnswers]=useState<{choice:string|null,earned:number,used:number}[]>([])
  const [loaded,setLoaded]=useState(false)
  const [failed,setFailed]=useState(false)
  const [attempt,setAttempt]=useState(0)
  const q=round[index], result=answers[index]
  const frame=q && framing(q,!!result)
  const playing=!!q
  const upcoming=useMemo(()=>playing ? [] : drawPictures(bank),[bank,playing])
  const [shown,setShown]=useState('')
  const total=answers.reduce((a,b)=>a+b.earned,0)
  const streak=answers.length-1-answers.findLastIndex(a=>a.earned===0)
  const flame=streak>=10?'red':streak>=5?'orange':streak>=3?'blue':''
  const hits=answers.filter(a=>a.earned).length
  const available=Math.round(points[Math.min(points.length-1,Math.max(0,flips-1))]*multiplier)
  const best=Math.max(0,...records.map(r=>r.score))
  const average=(answers.reduce((n,a)=>n+a.used,0)/count).toFixed(1)
  const accuracy=Math.round(hits/count*100)+'%'
  const report=[
    '《云玩家检测器》',bank.title+' · '+mode+' · '+label+' · '+size+'×'+size,
    '鉴定结果：'+award.title, '得分：'+total+' / '+maximum,
    '正确率：'+accuracy+'　平均每题翻 '+average+' 次',award.comment
  ].join('\n')
  async function copyReport(){
    try {await navigator.clipboard.writeText(report);setCopied(true)}
    catch {setModal('copy')}
  }
  function resetQuestion(i:number){
    setIndex(i);setView({tiles:[],flips:0,closing:[]});setLoaded(false);setFailed(false);setDraft('')
  }
  function start(){
    play('start')
    setCopied(false);setRound(makeRound(bank,level,upcoming));setAnswers([]);resetQuestion(0)
  }
  function next(){
    if(index===round.length-1){
      play(total===maximum?'perfect':'finish')
      setAward(verdict(total,maximum,hell))
      const list=[{score:total,hits,date:new Date().toLocaleDateString()},...records]
      setRecords(list)
      try{localStorage.setItem(key,JSON.stringify(list));setSaved(true)}catch{setSaved(false)}
    } else play('turn')
    resetQuestion(index+1)
  }
  function choose(choice:string|null){
    if(result||!tiles.length||choice==='')return
    const correct=choice!==null && (hell?matchesName(bank.title,q.name,choice):q.name===choice)
    play(correct?'correct':'wrong')
    setAnswers([...answers,{choice,earned:correct?available:0,used:flips}])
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
    if(!button || button.disabled || button.matches('.music,.sound')) return
    if(button.matches('main .gold,.choices button,.write-in button,.board button:not(.zoom,.retry)'))return
    play(button.matches('.levels button,dialog .bank,.pager button')?'select':'tap')
  }}>
    <header>
      <button className="brand" onClick={()=>q?setModal('exit'):home()}><img src="./mark.svg" alt=""/>识图</button>
      <nav>
        <button className="best" aria-label={'最高分 '+best} onClick={()=>setModal('history')}>
          <Trophy/><span>最高分</span> <strong>{best}</strong>
        </button>
        <i/>
        <div className="nav-controls">
          <button className="help" aria-label="玩法说明" title="玩法说明" onClick={()=>setModal('help')}><CircleHelp/></button>
          {track && <>
            <audio ref={music} src={track} loop preload="none" onPlaying={()=>setSpinning(true)}
              onPause={()=>setSpinning(false)} onWaiting={()=>setSpinning(false)} onError={()=>setSpinning(false)}/>
            <button className="music" data-spinning={spinning} aria-label="背景音乐" aria-pressed={musicOn}
              title={musicOn?'关闭背景音乐':'开启背景音乐'} onClick={toggleMusic}>
              <Disc3/>
            </button>
          </>}
          <button className="sound" aria-label="音效" aria-pressed={!silent}
            title={silent?'开启音效':'关闭音效'} onClick={toggleSound}>
            {silent?<VolumeX/>:<Volume2/>}
          </button>
        </div>
      </nav>
    </header>
    {!round.length ? <main className="home">
      <section className="intro" data-hell={hell}>
        <h1>云玩家检测器</h1>
        <p>原来，你也玩······</p>
        <button className="bank" onClick={()=>setModal('banks')}><Layers/> {bank.title} · 角色立绘 <ChevronDown/></button>
        <div className="levels" role="group" aria-label="难度">
          {levels.map(l=><button key={l.size} aria-pressed={level===l} onClick={()=>setLevel(l)}>
            {l.label}<small>{l.size} × {l.size}</small>
          </button>)}
        </div>
        <button className="hell" role="switch" aria-checked={hell} aria-label="地狱模式"
          aria-describedby="hell-note" onClick={()=>setHell(!hell)}>
          <Skull/><span>地狱模式<small id="hell-note">没有选项，全靠实力。积分 ×1.5</small></span>
          <span className="track" aria-hidden="true"/>
        </button>
        <button className="gold" onClick={start}><span>开始检测</span></button>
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
    </main> : q ? <main className="play" data-flame={flame}>
      <div className="status">
        <button aria-label="退出本局" onClick={()=>setModal('exit')}><House/></button>
        <span>{hell&&<Skull className="hell-mark" aria-label="地狱模式"/>}{label} <strong>{index+1}</strong> / {count} 题</span>
        <span key={flame} className="streak"><Flame/>{streak} 连胜</span>
        <span>总分 <strong>{total}</strong></span>
      </div>
      <svg className="tile-mask" aria-hidden="true">
        <defs>
          <clipPath id="revealed" clipPathUnits="objectBoundingBox">
            {tiles.map(i=><rect key={i} x={(i%size)/size} y={Math.floor(i/size)/size} width={1/size} height={1/size}/>)}
          </clipPath>
        </defs>
      </svg>
      <div className="board-frame">
        <div className={'board'+(result?' full':'')} key={index} style={{gridTemplate:"repeat("+size+",1fr) / repeat("+size+",1fr)"}}>
          <div className="picture">
            <img key={attempt} src={q.src} fetchPriority="high" draggable={false} alt={result?q.name:''} style={frame}
              onLoad={()=>setLoaded(true)} onError={()=>setFailed(true)}/>
          </div>
          {Array.from({length:points.length},(_,i)=><button key={i} aria-label={'翻开第'+(i+1)+'格'}
            className={tiles.includes(i)?'open':!result&&closing.includes(i)?'closing':''} disabled={!!result||!loaded||tiles.includes(i)}
            style={{transitionDelay:result?i*280/points.length+'ms':'0ms'}}
            onClick={()=>reveal(i)}>
            <span className="tile-face" onAnimationEnd={e=>{if(e.animationName==='fold-card')finishClose(i)}}>
              {bank.title==='原神'?<Crystal/>:<Star/>}
            </span>
            {(tiles.includes(i)||closing.includes(i))&&!result&&<span className="tile-back" aria-hidden="true">
              <span style={{left:-(i%size)*100/size+'cqw',top:-Math.floor(i/size)*62.5/size+'cqw'}}>
                <span style={{...frame,backgroundImage:'url('+JSON.stringify(q.src)+')'}}/>
              </span>
            </span>}
          </button>)}
          {failed&&<button className="retry" onClick={()=>{setFailed(false);setAttempt(attempt+1)}}>加载失败，点击重试</button>}
          {result&&<button className="zoom" aria-label="查看完整立绘" onClick={()=>setModal('image')}><Images/></button>}
        </div>
        {result && [3,5,10].includes(streak) && <StreakBurst/>}
      </div>
      <div className="info" aria-live="polite">
        {result?<><strong>{result.earned?'答对了！':result.choice===null?'揭晓答案 ·':'答错了，答案是'} {q.name}</strong><b>+{result.earned} 分</b></>:
          <><span>{!loaded?'正在加载…':flips?'已翻 '+flips+' 次 · 可见 '+tiles.length+'/'+limit+' 格':'选一格，最多看 '+limit+' 格'}</span><span>本题可得 <strong>{available}</strong> 分</span></>}
      </div>
      {hell ? !result && <form className="write-in" onSubmit={e=>{
        e.preventDefault()
        choose(draft.trim())
      }}>
        <input aria-label="角色名称" placeholder="请输入角色名称…" autoComplete="off" spellCheck={false}
          enterKeyHint="done" disabled={!tiles.length} value={draft} onChange={e=>setDraft(e.target.value)}
          onKeyDown={e=>{
            if(e.key==='Enter' && (e.nativeEvent.isComposing || e.nativeEvent.keyCode===229)) e.preventDefault()
          }}/>
        <button className="gold" disabled={!tiles.length||!draft.trim()}>确认答案</button>
        <button type="button" className="give-up" disabled={!tiles.length} onClick={()=>choose(null)}>我是云玩家</button>
      </form> : <div className="choices">{q.options.map((name,i)=><button key={name}
        disabled={!tiles.length||!!result} onClick={()=>choose(name)}
        className={result?(name===q.name?'right':name===result.choice?'wrong':'muted'):''}>
        <b>{'ABCD'[i]}</b>{name}{result&&(name===q.name?<Check/>:name===result.choice?<X/>:null)}
      </button>)}</div>}
      {result&&<button className="gold next" onClick={next}>{index+1===count?'查看成绩':'下一题'}<ArrowRight/></button>}
    </main> : <main className="summary">
      <div className="eyebrow"><span/>鉴定完毕<span/></div>
      <h1>{award.title}</h1>
      <p>{award.comment}</p>
      <div className="score"><strong>{total}</strong> / {maximum}</div>
      <p>{bank.title} · {mode} · {label} · {count} 题<br/>正确率 {accuracy}　·　平均每题翻 {average} 次</p>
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
      {modal==='banks'&&<><h2>选择题库</h2>{banks.map(b=><button className="bank" aria-pressed={bank===b} key={b.title} onClick={()=>{
        if(bank!==b){setBank(b);setSlide(Math.floor(Math.random()*b.pictures.length))}
        setModal(null)
      }}><span>{b.title} · 角色立绘　{names(b).length} 人</span>{bank===b&&<Check/>}</button>)}</>}
      {modal==='copy'&&<><h2>手动复制战绩</h2><textarea aria-label="战绩" rows={8} readOnly value={report} onFocus={e=>e.target.select()}/></>}
      {modal==='help'&&<><h2>玩法说明</h2>
        <p>每局 {count} 题，不限时。至少翻一格再作答，每题只有一次机会。翻得越少，得分越高，透明格也算。</p>
        <p><strong>常规模式</strong>　四选一，只翻一格答对得 1000 分。</p>
        <p><strong>地狱模式</strong>　自己输入角色名，积分 ×1.5。接受收录的别名，不接受错别字。点「我是云玩家」直接揭晓答案。</p>
        <p><strong>有限视野</strong>　简单 6×6 同时看 9 格，普通 8×8 看 8 格，困难 10×10 看 7 格。达到上限后再翻一格，最早翻开的格子就会自动关上。</p>
        <p>已关闭的格子可以重翻，每次都计入翻开次数。降到最低分后还能继续翻，作答后揭晓完整立绘。</p>
        <p>答错或放弃得 0 分，连胜不加分。按得分率评定称号，最高分按模式和难度分别记录。</p>
      </>}
      {modal==='exit'&&<><h2>退出本局？</h2><p>本局进度与得分将不会保存。</p><button className="gold" onClick={()=>setModal(null)}>继续游戏</button><button onClick={home}>退出本局</button></>}
      {modal==='history'&&<><h2>历史成绩</h2><p>{bank.title} · {mode} · {label}<br/>本机最高分　<strong>{best}</strong></p>{!records.length?'还没有完成的对局':records.map((r,i)=><div className="line" key={i}>{r.date}<span>答对 {r.hits}/{count}</span><strong>{r.score} 分</strong></div>)}</>}
      {modal==='image'&&<img className="large" src={q.src} alt={q.name}/>}
      </section>
    </dialog>
  </div>
}
createRoot(document.getElementById('root')!).render(<App/>)
