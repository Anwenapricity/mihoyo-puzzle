import {chromium} from 'playwright-core'
import {preview} from 'vite'
import assert from 'node:assert/strict'

const server=await preview({preview:{host:'127.0.0.1',port:4291}})
let browser
try {
  browser=await chromium.launch({channel:process.env.BROWSER||'msedge',headless:true})
  for(const [width,height,size,second,deviceScaleFactor] of [[1452,968,6,880,1.25],[1366,768,4,850,1],[390,844,6,880,2],[360,740,8,900,1.5]]){
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor,reducedMotion:'reduce'})
    page.setDefaultTimeout(4000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    const $=s=>page.locator(s)
    await page.goto(server.resolvedUrls.local[0])
    await $('.art img').evaluate(img=>img.decode())
    const shot=async label=>{if(process.env.SHOTS)await page.screenshot({path:label+width+'.jpg',quality:80})}
    assert.match(await $('.levels [aria-pressed=true]').innerText(),/普通/)
    const mode=(size-4)/2
    await $('.levels button').nth(mode).click()
    await shot('home')
    const art=await $('.art img').boundingBox()
    assert(art.x>=0 && art.x+art.width<=width)
    await $('nav button').last().click()
    await $('.close').click()
    await $('.intro .gold').click()
    const seen=new Set()
    for(let i=0;i<6;i++){
      const tiles=$('.board button')
      assert.equal(await tiles.count(),size*size)
      assert(await $('.choices button').first().isDisabled())
      const box=await $('.board').boundingBox()
      assert(Math.abs(box.width/box.height-1.6)<0.001)
      const name=decodeURIComponent(await $('.board img').getAttribute('src')).split('/').pop().split('.')[0]
      assert(!seen.has(name));seen.add(name)
      const pos=await $('.board img').getAttribute('style')
      assert.equal(await $('.board img').isVisible(),false)
      assert.equal(await $('.board .crystal').count(),size*size)
      for(let j=0;j<(i===2?size*size:i===1?2:1);j++)await tiles.nth(j).click()
      assert.equal(await $('.board img').getAttribute('style'),pos)
      assert(await $('.board img').isVisible())
      if(i===0){
        // A covered edge must look identical with a black or white picture behind it.
        await page.mouse.move(0,0)
        const clip={x:box.x+box.width-12,y:box.y,width:16,height:box.height}
        const override=await page.addStyleTag({content:'.picture{background:black}.picture img{visibility:hidden}'})
        const dark=await page.screenshot({clip})
        await override.evaluate(el=>el.textContent='.picture{background:white}.picture img{visibility:hidden}')
        assert(dark.equals(await page.screenshot({clip})),'picture visible on the right edge')
        await override.evaluate(el=>el.remove())
      }
      assert.equal(await $('.info strong').textContent(),i===2?'80':i===1?String(second):'1000')
      if(i===1)await shot('play')
      const options=$('.choices button')
      const labels=await options.allTextContents()
      assert.equal(new Set(labels.map(n=>n.slice(1))).size,4)
      await options.nth(labels.findIndex(n=>n.endsWith(name)===(i!==3))).click()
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
    const score=String(3080+second)
    assert.equal(await $('.score strong').textContent(),score)
    assert.equal(await $('.summary h1').textContent(),'休闲玩家')
    await shot('summary')
    if(size===6){
      await page.context().grantPermissions(['clipboard-read','clipboard-write'])
      await $('.actions .bank').click()
      const report=await page.evaluate(()=>navigator.clipboard.readText())
      assert(report.includes(score)&&report.includes('休闲玩家')&&report.includes('普通'))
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
    assert.deepEqual(errors,[])
    console.log(width,'passed')
    await page.close()
  }
} finally {
  await browser?.close()
  server.httpServer.close()
}
