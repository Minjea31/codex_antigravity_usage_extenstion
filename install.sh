#!/usr/bin/env bash
set -euo pipefail

repo_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
uuid="codex-usage@dcam1.github.io"
target_dir="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$uuid"

if [[ "$repo_dir" == "$target_dir" ]]; then
    echo "설치된 확장 폴더에서는 실행할 수 없습니다. 소스 폴더에서 실행하세요." >&2
    exit 1
fi

command -v glib-compile-schemas >/dev/null
command -v python3 >/dev/null
python3 -c 'from gi.repository import Gio'
glib-compile-schemas --strict --dry-run "$repo_dir/schemas"

mkdir -p -- "$target_dir/schemas"
for name in extension.js prefs.js stylesheet.css usage-symbolic.svg metadata.json LICENSE THIRD_PARTY_NOTICES.md; do
    install -m 644 -- "$repo_dir/$name" "$target_dir/$name"
done
install -m 644 -- "$repo_dir/schemas/org.gnome.shell.extensions.codex-usage-dcam1.gschema.xml" "$target_dir/schemas/"
glib-compile-schemas --strict "$target_dir/schemas"

python3 - "$uuid" <<'PY'
import sys
from gi.repository import Gio

uuid = sys.argv[1]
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
