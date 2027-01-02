"""Convert local question banks to web assets without touching the originals."""
import argparse
import json
import re
from pathlib import Path
from PIL import Image, ImageOps

def trim_transparent(image):
    """Keep all nonzero alpha pixels and up to 2% of each original axis per side."""
    bounds = image.getchannel('A').getbbox()
    if bounds is None:
        raise ValueError('立绘完全透明')
    pad_x = round(image.width * 0.02)
    pad_y = round(image.height * 0.02)
    left = max(0, bounds[0] - pad_x)
    top = max(0, bounds[1] - pad_y)
    right = min(image.width, bounds[2] + pad_x)
    bottom = min(image.height, bounds[3] + pad_y)
    if (left, top, right, bottom) == (0, 0, image.width, image.height):
        return image
    return image.crop((left, top, right, bottom))


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--bank', help='只重建指定题库，保留其他题库的索引和图片')
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
index = root / 'src' / 'banks.json'
output = root / 'public' / 'art'
output.mkdir(parents=True, exist_ok=True)
archives = {'原神_旧版', '原神_新版', '星穹铁道_旧版', '星穹铁道_新版'}
sources = sorted(((d.name, d) for d in (root / 'banks').glob('*')
                  if d.is_dir() and d.name not in archives),
                 key=lambda item: (item[0] != '原神', item[0]))
if not sources:
    raise SystemExit('No source banks found. Existing index unchanged.')
banks = []
if args.bank:
    sources = [item for item in sources if item[0] == args.bank]
    if not sources:
        parser.error(f'找不到题库 {args.bank}')
    banks = [b for b in json.loads(index.read_text(encoding='utf8')) if b['title'] != args.bank]
for title, folder in sources:
    pictures = []
    converted = 0
    seen = set()
    for file in sorted(folder.iterdir()):
        if not file.is_file() or file.suffix.lower() not in ('.png', '.jpg', '.jpeg', '.webp'):
            continue
        name = file.stem.split('__')[0]
        if title in ('原神', '星穹铁道'):
            name = re.sub(r'_[0-9]+$', '', name)
        dest = output / title / (file.stem + '.webp')
        dest.parent.mkdir(exist_ok=True)
        if dest in seen:
            raise ValueError(f'Duplicate output: {dest}')
        seen.add(dest)
        if not args.bank and dest.exists() and dest.stat().st_mtime_ns >= file.stat().st_mtime_ns:
            with Image.open(dest) as cached:
                width, height = cached.size
        else:
            with Image.open(file) as original:
                image = ImageOps.exif_transpose(original).convert('RGBA')
                if title in ('原神', '星穹铁道'):
                    image = trim_transparent(image)
                image.thumbnail((1920, 1920), Image.Resampling.LANCZOS)
                image.save(dest, quality=90)
                width, height = image.size
                converted += 1
        pictures.append(dict(name=name, src='./'+dest.relative_to(root/'public').as_posix(),
                             width=width, height=height))
    print(f'{title}: {len(pictures)} images, {converted} converted, {len(pictures)-converted} reused')
    if len({p['name'] for p in pictures}) < 4:
        raise ValueError(f'{title} 需要至少四个不同的角色')
    banks.append(dict(title=title, pictures=pictures))
banks.sort(key=lambda b: (b['title'] != '原神', b['title']))
index.write_text(json.dumps(banks, ensure_ascii=False, indent=2), encoding='utf8')
