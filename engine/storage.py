"""Keep existing user data intact if a save fails before replacement."""
import os
import datetime
import re
import tempfile
import uuid


def unique_filename(stem, suffix):
    stem = re.sub(r'[<>:"/\\|?*\x00-\x1f]', '_', str(stem)).strip(' .') or '未命名'
    raw_bytes = stem.encode('utf-8')
    if len(raw_bytes) > 160:
        stem = raw_bytes[:160].decode('utf-8', errors='ignore').rstrip(' .') or '未命名'
    stamp = datetime.datetime.now().strftime('%Y-%m-%d-%H%M%S-%f')
    return f'{stem}-{stamp}-{uuid.uuid4().hex[:8]}{suffix}'


def _atomic_write(path, write, *, binary=False):
    path = os.path.abspath(path)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode='wb' if binary else 'w',
                                         encoding=None if binary else 'utf-8',
                                         dir=os.path.dirname(path),
                                         prefix='.carkit-', suffix='.tmp', delete=False) as output:
            temporary = output.name
            write(output)
            output.flush()
            os.fsync(output.fileno())
        os.replace(temporary, path)
    finally:
        if temporary is not None and os.path.exists(temporary):
            os.unlink(temporary)


def atomic_write_text(path, text):
    _atomic_write(path, lambda output: output.write(text))


def atomic_write_bytes(path, data):
    _atomic_write(path, lambda output: output.write(data), binary=True)


def atomic_save_workbook(path, workbook):
    if hasattr(path, 'write'):
        # The caller owns the stream, so there is no destination file to replace.
        workbook.save(path)
    else:
        _atomic_write(path, workbook.save, binary=True)
