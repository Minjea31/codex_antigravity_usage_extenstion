# Codex Usage — GNOME 42

GNOME 상단 표시줄에서 Codex의 **남은 사용 가능량**을 확인하는 확장입니다.

```text
(게이지) 5h(04:25) 75%  (게이지) weekly 60%
```

표시 예시이며 실제 값은 로그인한 계정의 사용량에 따라 달라집니다.

## 동작

- Plus 등 일반 계정은 5시간·주간 잔여량을 각각 표시합니다.
- `5h(04:25)`의 괄호는 5시간 한도가 초기화되기까지 남은 4시간 25분을 뜻합니다. 시간·분으로 표시하며, 남은 초는 분 단위로 올림합니다. 초기화 시각을 모르면 `--:--`로 표시합니다.
- PRO 계정은 상단과 팝업에 주간 게이지와 잔여량만 표시합니다. API가 주간 한도를 `primary_window`로 반환하는 경우에도 자동으로 주간 항목으로 인식합니다.
- 잔여량이 20% 이하면 빨간색, 20% 초과 25% 이하면 주황색, 그보다 많으면 초록색입니다. 색상은 실제 사용량을 기준으로 합니다.
- 메뉴와 설정 화면은 한글입니다.
- 1분(60초)마다 자동으로 갱신합니다. 메뉴를 열거나 새로고침 버튼을 눌러도 갱신합니다.
- 설정에서 새로고침 간격, 표시 방식, 아이콘, 모델별 추가 한도와 프록시를 변경할 수 있습니다.
- 메뉴에는 초기화까지 남은 시간, 예상 소진 시간, 보유 초기화권도 표시합니다.

초기 설정은 잔여량·원형 게이지 표시이며, 브랜드 아이콘은 숨깁니다. 사용한 양으로 바꿔도 경고 색상은 실제 잔여 한도를 기준으로 합니다.

## 요구 환경

- GNOME Shell **42**. Ubuntu 22.04 / GNOME 42.9에서 확인했습니다.
- `gjs`, `glib-compile-schemas`, Python 3와 PyGObject
- libsoup 2.4, GTK 4, libadwaita 1.1
- Codex에 로그인되어 있고 `~/.codex/auth.json`에 인증 정보가 있는 환경

GNOME 45 이상은 모듈 로딩 방식이 다르므로 이 버전의 지원 대상이 아닙니다. 해당 환경에서는 [상위 프로젝트](https://github.com/kevinpita/codex-usage-extension)를 참고하세요.

## 설치

```bash
git clone https://github.com/DCAM1/codex-usage-extension.git
cd codex-usage-extension
./install.sh
```

설치 후 GNOME Shell을 다시 불러오세요.

- X11: `Alt+F2` → `r` → Enter
- Wayland: 작업을 저장한 뒤 로그아웃하고 다시 로그인

필요하면 다음 명령으로 활성화할 수 있습니다.

```bash
gnome-extensions enable codex-usage@dcam1.github.io
```

상위 프로젝트의 확장을 이미 사용 중이면 중복 표시를 막기 위해 비활성화하세요.

```bash
gnome-extensions disable codex-usage@kevinpita.dev
```

`install.sh`는 확장 실행에 필요한 파일만 복사하고 다음 로그인 시 활성화되도록 등록합니다. 자동 로그아웃이나 Shell 재시작은 실행하지 않습니다. 다시 실행하면 설치된 파일을 갱신하며 개인 설정은 보존합니다.

## 계정 정보와 통신

확장은 로컬의 `$CODEX_HOME/auth.json` 또는 `~/.codex/auth.json`을 읽습니다. 인증 토큰은 사용량 조회를 위해 `chatgpt.com`에만 전송하며, 이 저장소나 별도 서버에 업로드하지 않습니다.

설치 스크립트는 인증 파일을 복사하지 않습니다. 로그인 정보·API 키·개인 사용량을 저장소에 커밋하지 마세요.

사용하는 주소는 다음과 같습니다.

- `https://chatgpt.com/backend-api/wham/usage`
- `https://chatgpt.com/backend-api/wham/rate-limit-reset-credits`

공개 지원이 보장된 API가 아니므로 서비스 변경에 따라 조회가 중단될 수 있습니다. 로그인 세션이 만료되면 Codex에서 다시 로그인해야 합니다. `CODEX_HOME`은 터미널뿐 아니라 GNOME Shell 프로세스에도 설정되어 있어야 적용됩니다.

## 출처와 라이선스

이 프로젝트는 [Kevin Pita의 codex-usage-extension](https://github.com/kevinpita/codex-usage-extension)의 커밋 `7db16662f37f20c2215ff6526d2e3487c51e2824`를 바탕으로 수정했습니다. 해당 프로젝트의 원본은 [Haletran의 claude-usage-extension](https://github.com/Haletran/claude-usage-extension)입니다.

이 버전에서 변경한 내용은 GNOME 42·libsoup 2.4·libadwaita 1.1 호환, 한글 메뉴, 잔여량 기준 게이지, 주간 잔여량 표시, PRO 계정 표시 방식, 독립적인 SVG 아이콘과 설치 스크립트입니다.

[MIT 라이선스](LICENSE)로 배포합니다. 원저작자와 라이선스 고지를 보존했습니다. 자세한 출처는 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)를 참고하세요.

OpenAI와 제휴하거나 OpenAI가 제작·보증한 프로젝트가 아닙니다. Codex 등 제품명은 해당 권리자의 명칭입니다. 포함된 SVG는 이 수정본을 위해 별도로 작성한 일반적인 터미널 모양이며 OpenAI 로고가 아닙니다.
