"""Convert local question banks to web assets without touching the originals."""
import json
from pathlib import Path
from PIL import Image, ImageOps

root = Path(__file__).resolve().parents[1]
output = root / 'public' / 'art'
output.mkdir(parents=True, exist_ok=True)
sources = sorted(((d.name, d) for d in (root / 'banks').glob('*') if d.is_dir()),
                 key=lambda item: (item[0] != '原神', item[0]))
if not sources:
    raise SystemExit('No source banks found. Existing index unchanged.')
banks = []
for title, folder in sources:
    pictures = []
    converted = 0
    seen = set()
    for file in sorted(folder.iterdir()):
        if not file.is_file() or file.suffix.lower() not in ('.png', '.jpg', '.jpeg', '.webp'):
            continue
        name = file.stem.split('__')[0]
        dest = output / title / (file.stem + '.webp')
        dest.parent.mkdir(exist_ok=True)
        if dest in seen:
            raise ValueError(f'Duplicate output: {dest}')
        seen.add(dest)
        if dest.exists() and dest.stat().st_mtime_ns >= file.stat().st_mtime_ns:
            with Image.open(dest) as cached:
                width, height = cached.size
        else:
            with Image.open(file) as original:
                image = ImageOps.exif_transpose(original).convert('RGBA')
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
(root/'src'/'banks.json').write_text(json.dumps(banks, ensure_ascii=False, indent=2), encoding='utf8')
