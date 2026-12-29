"""Convert local question banks to web assets without touching the originals."""
import argparse
import json
import re
from pathlib import Path
from PIL import Image, ImageOps

def trim_vertical(image):
    """Keep every nonzero alpha pixel and up to 2% of the original height per side."""
    bounds = image.getchannel('A').getbbox()
    if bounds is None:
        raise ValueError('立绘完全透明')
    padding = round(image.height * 0.02)
    top = max(0, bounds[1] - padding)
    bottom = min(image.height, bounds[3] + padding)
    if top == 0 and bottom == image.height:
        return image
    return image.crop((0, top, image.width, bottom))


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--bank', help='只重建指定题库，保留其他题库的索引和图片')
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
index = root / 'src' / 'banks.json'
output = root / 'public' / 'art'
output.mkdir(parents=True, exist_ok=True)
sources = sorted(((d.name, d) for d in (root / 'banks').glob('*') if d.is_dir()),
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
        if title == '星穹铁道':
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
                    image = trim_vertical(image)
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
