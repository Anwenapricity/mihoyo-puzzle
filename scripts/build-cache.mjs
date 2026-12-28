import {createHash} from 'node:crypto'
import {readFile,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'

// Invalidate the artwork cache even when a replacement keeps the same filename.
const index=await readFile('src/banks.json','utf8')
const version=createHash('sha256').update(index)
for(const bank of JSON.parse(index)){
  for(const {src} of bank.pictures)
    version.update(await readFile(resolve('dist',src)))
}
const worker=await readFile('scripts/art-cache.js','utf8')
await writeFile('dist/art-cache.js',worker.replace('__VERSION__',version.digest('hex')))
