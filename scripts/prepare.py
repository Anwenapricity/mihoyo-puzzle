"""Convert local question banks to web assets without touching the originals."""
import json
from pathlib import Path
from PIL import Image, ImageOps

root = Path(__file__).resolve().parents[1]
output = root / 'public' / 'art'
output.mkdir(parents=True, exist_ok=True)
sources = [('原神', root / 'test_images')]
sources.extend((d.name, d) for d in sorted((root / 'banks').glob('*')) if d.is_dir())
banks = []
for title, folder in sources:
    pictures = []
    for file in sorted(folder.iterdir()):
        if file.suffix.lower() not in ('.png', '.jpg', '.jpeg', '.webp'):
            continue
        name = file.stem.split('__')[0]
        dest = output / title / (file.stem + '.webp')
        dest.parent.mkdir(exist_ok=True)
        with Image.open(file) as original:
            image = ImageOps.exif_transpose(original).convert('RGBA')
            image.thumbnail((1920, 1920), Image.Resampling.LANCZOS)
            image.save(dest, quality=90)
            pictures.append(dict(name=name, src='./'+dest.relative_to(root/'public').as_posix(),
                                 width=image.width, height=image.height))
    if len({p['name'] for p in pictures}) < 4:
        raise ValueError(f'{title} 需要至少四个不同的角色')
    banks.append(dict(title=title, pictures=pictures))
(root/'src'/'banks.json').write_text(json.dumps(banks, ensure_ascii=False, indent=2), encoding='utf8')
