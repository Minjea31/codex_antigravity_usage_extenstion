#!/usr/bin/python3
"""Receive Gemini quota numbers over Chrome native messaging and cache them locally."""

import json
import math
import os
from pathlib import Path
import struct
import sys
import tempfile
import time


def window_from_message(window):
    if not isinstance(window, dict):
        raise ValueError('Invalid quota window')
    utilization = window.get('utilization')
    if type(utilization) not in (int, float) or not math.isfinite(utilization) or not 0 <= utilization <= 100:
        raise ValueError('Invalid utilization')
    reset = window.get('resetLabel')
    if reset is not None and (not isinstance(reset, str) or len(reset) > 100):
        raise ValueError('Invalid reset label')
    return {'utilization': utilization, 'resetLabel': reset}


def save_usage(message):
    if not isinstance(message, dict):
        raise ValueError('Invalid quota payload')
    data = {
        'observedAt': int(time.time()),
        'primary': window_from_message(message.get('primary')),
        'secondary': window_from_message(message.get('secondary')),
    }
    cache_home = Path(os.environ.get('XDG_CACHE_HOME') or Path.home() / '.cache')
    directory = cache_home / 'codex-antigravity-usage'
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=directory, mode='w', encoding='utf-8', delete=False) as file:
        temp_path = Path(file.name)
        try:
            json.dump(data, file, ensure_ascii=False)
            file.close()
            temp_path.replace(directory / 'gemini-web.json')
        finally:
            temp_path.unlink(missing_ok=True)


def main():
    try:
        size, = struct.unpack('=I', sys.stdin.buffer.read(4))
        if not 0 < size <= 4096:
            raise ValueError('Invalid quota message size')
        message = sys.stdin.buffer.read(size)
        if len(message) != size:
            raise ValueError('Incomplete quota message')
        save_usage(json.loads(message))
        reply = b'{"ok":true}'
    except (OSError, ValueError, OverflowError, struct.error):
        reply = b'{"ok":false}'

    sys.stdout.buffer.write(struct.pack('=I', len(reply)) + reply)
    sys.stdout.buffer.flush()


if __name__ == '__main__':
    main()
