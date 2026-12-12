#!/usr/bin/env bash
set -euo pipefail

repo_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
uuid="codex-usage@dcam1.github.io"
target_dir="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$uuid"
gemini_web=false

if [[ "${1:-}" == --gemini-web && $# == 1 ]]; then
    gemini_web=true
elif [[ $# != 0 ]]; then
    printf '%s\n' '사용법: ./install.sh [--gemini-web]' >&2
    exit 1
fi

if [[ "$repo_dir" == "$target_dir" ]]; then
    echo "설치된 확장 폴더에서는 실행할 수 없습니다. 소스 폴더에서 실행하세요." >&2
    exit 1
fi

if ! command -v glib-compile-schemas >/dev/null; then
    printf '%s\n' 'glib-compile-schemas가 필요합니다. Ubuntu에서는 libglib2.0-bin을 설치하세요.' >&2
    exit 1
fi

python_bin=python3
if ! "$python_bin" -c 'from gi.repository import Gio' 2>/dev/null; then
    python_bin=/usr/bin/python3
    if ! "$python_bin" -c 'from gi.repository import Gio' 2>/dev/null; then
        printf '%s\n' 'PyGObject를 사용할 수 있는 Python 3가 필요합니다. Ubuntu에서는 python3-gi를 설치하세요.' >&2
        exit 1
    fi
fi
glib-compile-schemas --strict --dry-run "$repo_dir/schemas"

mkdir -p -- "$target_dir/schemas"
for name in extension.js geminiUsage.js prefs.js stylesheet.css codex-icon-22.png gemini-icon.png metadata.json LICENSE THIRD_PARTY_NOTICES.md; do
    install -m 644 -- "$repo_dir/$name" "$target_dir/$name"
done
install -m 644 -- "$repo_dir/schemas/org.gnome.shell.extensions.codex-usage-dcam1.gschema.xml" "$target_dir/schemas/"
glib-compile-schemas --strict "$target_dir/schemas"

if [[ "$gemini_web" == true ]]; then
    mkdir -p -- "$target_dir/gemini-web"
    for name in manifest.json background.js content.js; do
        install -m 644 -- "$repo_dir/gemini-web/$name" "$target_dir/gemini-web/$name"
    done
    install -m 755 -- "$repo_dir/gemini-web/native-host.py" "$target_dir/gemini-web-native-host"
fi

"$python_bin" - "$uuid" "$target_dir" "$gemini_web" <<'PY'
import base64
import hashlib
import json
import os
from pathlib import Path
import sys
from gi.repository import Gio

uuid, destination, gemini_web = sys.argv[1:]
target = Path(destination).resolve()
if gemini_web == 'true':
    host_name = 'io.github.minjea31.gemini_usage'
    browser_manifest = json.loads((target / 'gemini-web' / 'manifest.json').read_text())
    public_key = base64.b64decode(browser_manifest['key'])
    digest = hashlib.sha256(public_key).hexdigest()[:32]
    extension_id = digest.translate(str.maketrans('0123456789abcdef', 'abcdefghijklmnop'))
    config_home = Path(os.environ.get('XDG_CONFIG_HOME') or Path.home() / '.config')
    hosts = config_home / 'google-chrome' / 'NativeMessagingHosts'
    hosts.mkdir(mode=0o700, parents=True, exist_ok=True)
    (hosts / f'{host_name}.json').write_text(json.dumps({
        'name': host_name,
        'description': 'Gemini web usage for GNOME Shell',
        'path': str(target / 'gemini-web-native-host'),
        'type': 'stdio',
        'allowed_origins': [f'chrome-extension://{extension_id}/'],
    }, indent=2) + '\n')

    schemas = Gio.SettingsSchemaSource.new_from_directory(str(target / 'schemas'), None, False)
    schema = schemas.lookup('org.gnome.shell.extensions.codex-usage-dcam1', False)
    extension_settings = Gio.Settings.new_full(schema, None, None)
    if not extension_settings.set_string('gemini-source', 'both'):
        raise SystemExit('Gemini 한도 출처 설정을 변경할 수 없습니다.')

settings = Gio.Settings.new('org.gnome.shell')
enabled = settings.get_strv('enabled-extensions')
if uuid not in enabled:
    if not settings.set_strv('enabled-extensions', enabled + [uuid]):
        raise SystemExit('확장 활성화 설정을 변경할 수 없습니다.')
disabled = settings.get_strv('disabled-extensions')
if uuid in disabled:
    if not settings.set_strv('disabled-extensions', [item for item in disabled if item != uuid]):
        raise SystemExit('확장 비활성화 설정을 변경할 수 없습니다.')
Gio.Settings.sync()
PY

printf '설치 완료: %s\n' "$target_dir"
printf '%s\n' 'X11: Alt+F2 → r → Enter / Wayland: 작업을 저장한 뒤 로그아웃하고 다시 로그인하세요.'
printf '%s\n' "필요하면: gnome-extensions enable $uuid"
if [[ "$gemini_web" == true ]]; then
    printf '%s\n' 'Chrome에서 chrome://extensions를 열고 개발자 모드의 압축해제된 확장 프로그램 로드를 선택하세요.'
    printf 'Chrome 확장 폴더: %s\n' "$target_dir/gemini-web"
fi
