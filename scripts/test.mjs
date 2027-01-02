import {chromium} from 'playwright-core'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {genshinAliases,matchesName} from '../src/aliases.ts'

function artworkName(src){
  return decodeURIComponent(src).split('/').pop().replace(/\.webp$/,'').split('__')[0].replace(/_\d+$/,'')
}

for(const [name,answer,expected] of [
  ['纳西妲',' 草神 ',true],['纳西妲','纳西达',false],['雷电将军','影',true],
  ['雷电将军','雷电浆军',false],['达达利亚','公子',true],['流浪者','阿帽',true],
  ['流浪者','流浪着',false],['流浪者','sanbing',false]
]) assert.equal(matchesName('原神',name,answer),expected)
assert(!matchesName('其他','流浪者','散兵'))
assert(matchesName('星穹铁道','丹恒·腾荒','丹恒•腾荒'))
assert(matchesName('星穹铁道','开拓者·毁灭','毁灭主'))
assert(!matchesName('星穹铁道','开拓者·毁灭','开拓者·毁灭_2'))
assert(!matchesName('星穹铁道','丹恒·腾荒','丹恒·饮月'))

const shotsDir='reports/screenshots'
if(process.env.SHOTS)await mkdir(shotsDir,{recursive:true})
const server=await preview({preview:{host:'127.0.0.1',port:4291}})
let browser
try {
  browser=await chromium.launch({channel:process.env.BROWSER||'msedge',headless:true})
  for(const [width,height,size,second,deviceScaleFactor] of [[1452,968,8,880,1.25],[1366,768,6,860,1],[390,844,8,880,2],[360,740,10,900,1.5]]){
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor,hasTouch:width<500,reducedMotion:'reduce'})
    page.setDefaultTimeout(4000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    const $=s=>page.locator(s)
    await page.addInitScript(()=>{
      window.preloaded=[]
      const NativeImage=window.Image
      window.Image=function(...args){
        const img=new NativeImage(...args)
        window.preloaded.push(img)
        return img
      }
      window.played=[]
      window.decoded=0
      const decode=BaseAudioContext.prototype.decodeAudioData
      BaseAudioContext.prototype.decodeAudioData=async function(...args){
        const buffer=await decode.apply(this,args)
        if(window.slowAudio) await new Promise(resolve=>setTimeout(resolve,650))
        window.decoded++
        return buffer
      }
      const start=AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start=function(...args){
        if(window.slowAudio && !window.played.length){
          const meter=this.context.createAnalyser()
          meter.fftSize=8192
          this.connect(meter)
          const data=new Float32Array(meter.fftSize)
          const timer=setInterval(()=>{
            meter.getFloatTimeDomainData(data)
            if(data.some(v=>Math.abs(v)>.001)){
              window.firstSignal=true
              clearInterval(timer)
            }
          },15)
          this.addEventListener('ended',()=>setTimeout(()=>clearInterval(timer),100))
        }
        start.apply(this,args)
        window.played.push([Math.round(this.buffer.duration*1000),this.playbackRate.value])
      }
    })
    await page.goto(server.resolvedUrls.local[0])
    await page.waitForFunction(()=>navigator.serviceWorker.controller)
    await page.waitForFunction(()=>window.decoded===9)
    assert.deepEqual(await page.evaluate(()=>window.played),[])
    const portrait=()=>$('.art img').getAttribute('src')
    const initial=await portrait()
    if(width===1366) await page.addInitScript(()=>{window.slowAudio=true})
    await page.reload()
    const refreshed=await portrait()
    assert.notEqual(refreshed,initial)
    await $('.pager button').last().click()
    if(width===1366){
      await page.waitForFunction(()=>window.firstSignal)
      assert.equal(await page.evaluate(()=>window.played.length),1)
    }
    assert.notEqual(await portrait(),refreshed)
    await $('.pager button').first().click()
    assert.equal(await portrait(),refreshed)
    if(width===360){
      await $('.sound').click()
      await page.reload()
      assert.equal(await $('.sound').getAttribute('aria-pressed'),'false')
      await $('.levels button').first().click()
      await $('.levels button').nth(1).click()
      assert.deepEqual(await page.evaluate(()=>window.played),[])
      await $('.sound').click()
      await page.waitForFunction(()=>window.played.length>0)
    }
    await $('.art img').evaluate(img=>img.decode())
    const shot=async label=>{if(process.env.SHOTS)await page.screenshot({path:shotsDir+'/'+label+width+'.jpg',quality:80})}
    assert.match(await $('.levels [aria-pressed=true]').innerText(),/普通/)
    const mode=(size-6)/2
    const limit=[9,8,7][mode]
    await $('.levels button').nth(mode).click()
    const startButton=$('.intro .gold')
    const centerOffset=await startButton.evaluate(el=>{
      const button=el.getBoundingClientRect(),label=el.querySelector('span').getBoundingClientRect()
      return Math.abs(label.left+label.width/2-button.left-button.width/2)
    })
    assert(centerOffset<1)
    await shot('home')
    const art=await $('.art img').boundingBox()
    assert(art.x>=0 && art.x+art.width<=width)
    const beforeHelp=await portrait()
    await page.getByRole('button',{name:'玩法说明'}).click()
    assert.equal(await $('dialog h2').innerText(),'玩法说明')
    assert.equal(await $('dialog .scale').count(),0)
    await $('.close').click()
    assert.equal(await portrait(),beforeHelp)
    const prepared=await page.evaluate(()=>window.preloaded.splice(0)[0].src)
    await $('.intro .gold').click()
    assert.equal(await $('.board img').evaluate(img=>img.src),prepared)
    await page.waitForFunction(()=>window.preloaded.slice(-2).every(img=>img.naturalWidth)
      && window.preloaded.length>=2)
    const nextTwo=await page.evaluate(()=>window.preloaded.slice(-2).map(img=>img.src))
    await page.waitForFunction(async url=>!!(await caches.match(url)),nextTwo[0])
    const seen=new Set()
    for(let i=0;i<10;i++){
      const tiles=$('.board button')
      if(i===1||i===2) assert.equal(await $('.board img').evaluate(img=>img.src),nextTwo[i-1])
      assert.equal(await tiles.count(),size*size)
      assert(await $('.choices button').first().isDisabled())
      const box=await $('.board').boundingBox()
      if(width<500) assert(Math.abs(box.width-width*.91)<1)
      assert(Math.abs(box.width/box.height-1.6)<0.001)
      const name=artworkName(await $('.board img').getAttribute('src'))
      assert(!seen.has(name));seen.add(name)
      const pos=await $('.board img').getAttribute('style')
      assert.equal(await $('.board img').isVisible(),false)
      assert.equal(await $('.board .crystal').count(),size*size)
      const flip=async j=>width<500?tiles.nth(j).tap():tiles.nth(j).click()
      for(let j=0;j<(i===2?size*size:i===1?2:1);j++){
        await flip(j)
        if(j===limit-1){
          assert.equal(await $('.board .open').count(),limit)
          assert(await $('.board .open').evaluateAll(cells=>cells.every(el=>getComputedStyle(el).opacity==='0')))
        }
        if(j===limit){
          const before=Number(await $('.info strong').textContent())
          assert(await tiles.first().isEnabled())
          await flip(0)
          assert(await tiles.nth(1).isEnabled())
          assert(await tiles.nth(2).isDisabled())
          assert.equal(await $('.board .open').count(),limit)
          assert(Number(await $('.info strong').textContent())<before)
          assert((await $('.info').innerText()).includes('已翻 '+(limit+2)+' 次'))
        }
      }
      if(i===2){
        await flip(1)
        assert.equal(await $('.board .open').count(),limit)
        assert((await $('.info').innerText()).includes('已翻 '+(size*size+2)+' 次'))
      }
      assert.equal(await $('.board img').getAttribute('style'),pos)
      assert(await $('.board img').isVisible())
      if(i===0){
        // A covered edge must look identical with a black or white picture behind it.
        await page.mouse.move(0,0)
        await $('.board').evaluate(el=>Promise.all(el.getAnimations({subtree:true}).map(a=>a.finished)))
        const clip={x:box.x+box.width-12,y:box.y,width:16,height:box.height}
        const override=await page.addStyleTag({content:'.picture{background:black}.picture img{visibility:hidden}'})
        const dark=await page.screenshot({clip})
        await override.evaluate(el=>el.textContent='.picture{background:white}.picture img{visibility:hidden}')
        const light=await page.screenshot({clip})
        // GPU gradient dithering can differ by two levels across frames.
        const delta=await page.evaluate(async images=>{
          const [a,b]=await Promise.all(images.map(async bytes=>{
            const bitmap=await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:'image/png'}))
            const ctx=new OffscreenCanvas(bitmap.width,bitmap.height).getContext('2d')
            ctx.drawImage(bitmap,0,0)
            return ctx.getImageData(0,0,bitmap.width,bitmap.height).data
          }))
          return a.reduce((max,v,j)=>Math.max(max,Math.abs(v-b[j])),0)
        },[Array.from(dark),Array.from(light)])
        assert(delta<=2,'picture visible on the right edge: '+delta)
        await override.evaluate(el=>el.remove())
      }
      assert.equal(await $('.info strong').textContent(),i===2?'80':i===1?String(second):'1000')
      if(i===1)await shot('play')
      const options=$('.choices button')
      const labels=await options.allTextContents()
      assert.equal(new Set(labels.map(n=>n.slice(1))).size,4)
      const correct=labels.findIndex(n=>n.slice(1)===name)
      assert.notEqual(correct,-1)
      await options.nth(i===3?(correct+1)%4:correct).click()
      await $('.right').waitFor()
      const next=await $('.next').boundingBox()
      assert(next.y+next.height<=height)
      if(i===0){
        await $('.zoom').click()
        await $('.large').waitFor()
        const image=await $('.large').boundingBox()
        assert(Math.abs(image.x+image.width/2-width/2)<1)
        assert(Math.abs(image.y+image.height/2-height/2)<1)
        await page.keyboard.press('Escape')
      }
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      await $('.next').click()
    }
    const score=String(7080+second)
    assert.equal(await $('.score strong').textContent(),score)
    assert.equal(await $('.summary h1').textContent(),'资深玩家')
    await shot('summary')
    await page.waitForFunction(()=>window.played.some(([ms])=>ms===1200))
    const sounds=await page.evaluate(()=>window.played)
    for(const ms of [100,150,200,300,400,500,600,1200]){
      assert(sounds.some(([duration])=>ms===duration),'missing cue '+ms)
    }
    assert(sounds.filter(([ms])=>ms===200).every(([,rate])=>rate>=.95 && rate<=1.05))
    if(size===8){
      await page.context().grantPermissions(['clipboard-read','clipboard-write'])
      await $('.actions .bank').click()
      const report=await page.evaluate(()=>navigator.clipboard.readText())
      assert(report.includes(score)&&report.includes('资深玩家')&&report.includes('普通'))
    }else{
      await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:null}))
      await $('.actions .bank').click()
      assert((await $('textarea').inputValue()).includes(score))
    }
    await page.reload()
    await $('.levels button').nth((mode+1)%3).click()
    await page.waitForFunction(()=>document.querySelector('nav strong')?.textContent==='0')
    await $('.levels button').nth(mode).click()
    await page.waitForFunction(expected=>document.querySelector('nav strong')?.textContent===expected,score)
    if(width===1366){
      await $('.intro .gold').click()
      for(let i=0;i<10;i++){
        await $('.board button').first().click()
        const answer=await $('.board img').getAttribute('src')
        const name=artworkName(answer)
        const options=$('.choices button')
        const correct=(await options.allTextContents()).findIndex(n=>n.slice(1)===name)
        assert.notEqual(correct,-1)
        await options.nth(correct).click()
        await $('.next').click()
      }
      await page.waitForFunction(()=>window.played.some(([ms])=>ms===1800))
      assert.equal(await $('.score strong').textContent(),'10000')
    }
    if(width===390||width===360){
      await $('.hell').click()
      assert.equal(await $('.levels [aria-pressed=true]').evaluate(el=>getComputedStyle(el).borderColor),'rgb(255, 172, 113)')
      await page.waitForFunction(()=>document.querySelector('nav strong').textContent==='0')
      await $('.intro .gold').click()
      const perfect=width===390
      for(let i=0;i<10;i++){
        const input=$('.write-in input')
        assert.equal(await $('.choices').count(),0)
        assert(await input.isDisabled())
        assert(await $('.give-up').isDisabled())
        assert.equal(await input.inputValue(),'')
        await $('.board button').first().click()
        const name=artworkName(await $('.board img').getAttribute('src'))
        assert.equal(await $('.info strong').textContent(),'1500')
        const inputTop=(await input.boundingBox()).y
        if(!perfect && i===0){
          await $('.give-up').click()
          assert((await $('.info').innerText()).includes('揭晓答案'))
        }else{
          await input.fill('　 ')
          assert(await $('.write-in .gold').isDisabled())
          if(!perfect && i===2){
            await $('.board button').nth(1).click()
            assert.equal(await $('.info strong').textContent(),'1350')
          }
          const answer=!perfect&&i===1?name+'错':genshinAliases[name]?.[0]??name
          await input.fill(' '+answer+' ')
          if(i===3){
            await input.dispatchEvent('keydown',{key:'Enter',isComposing:true})
            assert(await input.isVisible())
          }
          if(i%2) await input.press('Enter')
          else await $('.write-in .gold').click()
        }
        assert((await $('.info').innerText()).includes(name))
        assert.equal(await $('.write-in').count(),0)
        assert.equal((await $('.next').boundingBox()).y,inputTop)
        const streak=perfect?i+1:Math.max(0,i-1)
        assert.equal(await $('.play').getAttribute('data-flame'),streak===10?'red':streak>=5?'orange':streak>=3?'blue':'')
        assert.equal(await $('.streak-burst').count(),[3,5,10].includes(streak)?1:0)
        await $('.next').click()
      }
      const hellScore=perfect?'15000':'11850'
      assert.equal(await $('.score strong').textContent(),hellScore)
      assert((await $('.summary').innerText()).includes('地狱模式'))
      if(perfect){
        assert.equal(await $('.summary h1').textContent(),'米哈游在逃员工')
        await $('.actions .bank').click()
        await page.waitForFunction(async()=> (await navigator.clipboard.readText()).includes('15000 / 15000'))
      }
      await $('.summary>button').click()
      await page.waitForFunction(s=>document.querySelector('nav strong').textContent===s,hellScore)
      await $('.hell').click()
      await page.waitForFunction(s=>document.querySelector('nav strong').textContent===s,score)
      if(width===360){
        await page.emulateMedia({reducedMotion:'no-preference'})
        await $('.intro .gold').click()
        const cells=$('.board button')
        for(let j=0;j<limit;j++)await cells.nth(j).tap()
        await $('.board').evaluate(el=>Promise.all(el.getAnimations({subtree:true}).map(a=>a.finished)))
        await cells.nth(limit).tap()
        const motions=await $('.board').evaluate(el=>el.getAnimations({subtree:true}).map(a=>a.animationName))
        assert(motions.includes('fold-card')&&motions.includes('flip-card'))
        // Reopen the outgoing tile before its reverse animation finishes.
        await cells.first().tap()
        await page.waitForFunction(()=>!document.querySelector('.closing'))
        assert(await cells.first().isDisabled())
        assert(await cells.nth(1).isEnabled())
        assert.equal(await $('.board .open').count(),limit)
        assert.equal(await $('.tile-back').count(),limit)
        assert((await $('.info').innerText()).includes('已翻 '+(limit+2)+' 次'))
      }
    }
    if(width===390){
      await $('.intro .bank').tap()
      await $('dialog .bank').filter({hasText:'星穹铁道'}).tap()
      await $('.art img').evaluate(img=>img.decode())
      assert((await portrait()).includes('星穹铁道'))
      await page.waitForFunction(()=>document.querySelector('nav strong').textContent==='0')
      for(const typed of [false,true]){
        if(typed)await $('.hell').tap()
        await $('.intro .gold').tap()
        const names=new Set()
        for(let i=0;i<10;i++){
          await $('.board button').first().tap()
          const src=await $('.board img').getAttribute('src')
          assert(decodeURIComponent(src).includes('/星穹铁道/'))
          const name=artworkName(src)
          assert(!names.has(name))
          names.add(name)
          if(typed){
            await $('.write-in input').fill(name.replace('·',''))
            await $('.write-in .gold').tap()
          }else{
            const options=await $('.choices button').allTextContents()
            assert(!options.some(option=>/_\d+$/.test(option)))
            const correct=options.findIndex(option=>option.slice(1)===name)
            assert(correct>=0)
            await $('.choices button').nth(correct).tap()
          }
          await $('.next').tap()
        }
        assert.equal(await $('.score strong').textContent(),typed?'15000':'10000')
        await $('.summary>button').tap()
      }
    }
    assert.deepEqual(errors,[])
    console.log(width,'passed')
    await page.close()
  }
} finally {
  await browser?.close()
  server.httpServer.close()
}
