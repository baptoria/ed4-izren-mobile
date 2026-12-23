"""Apply after the R8.5 patches to an extracted working copy."""
from pathlib import Path

host = next(Path('emulators/native').rglob('host.inc'))
source = host.read_text()
# Both commands revoke eligibility. The displayed frame persists until the
# next actual redraw. Keep the separate E14C CUT reset and timer cleanup.
old = 'if(value==0xe14b0000 && glyph_gate){'
new = 'if((value==0xe14b0000 || value==0xe14c0000) && glyph_gate){'
if source.count(old) != 1:
    raise ValueError('Unexpected R8.5 portrait reset branch')
host.write_text(source.replace(old, new))
