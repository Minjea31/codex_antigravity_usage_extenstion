# Codex & Antigravity Usage

GNOME 42 상단 표시줄에서 Codex와 Antigravity의 Gemini 모델 사용량을 함께 확인하는 확장입니다. 기본값은 **남은 사용 가능량**이며, 메뉴와 설정은 한국어로 표시됩니다.

```text
[Codex 아이콘] 5h(04:25) 75%  weekly 60%    [Gemini 아이콘] 5h 93%  weekly 99%
```

- Codex는 5시간·주간 한도를 표시합니다. PRO 계정에는 주간 한도만 표시됩니다. `5h(04:25)`는 5시간 한도가 초기화되기까지 4시간 25분 남았다는 뜻입니다.
- Gemini 아이콘 옆에는 선택한 출처의 5시간(`5h`)·주간(`weekly`) 한도를 표시합니다. 메뉴에 표시한 출처와 초기화 시간을 확인할 수 있습니다.
- 드롭다운에는 왼쪽에 Codex, 오른쪽에 Gemini 사용량이 표시됩니다. **Codex 사용량 페이지**는 ChatGPT 설정을 열고, **Gemini 웹 한도**는 브라우저에서 Gemini 웹의 사용량 페이지를 엽니다. [Antigravity CLI 한도 안내](https://antigravity.google/docs/cli/commands/usage/) · [Gemini 웹 한도 안내](https://support.google.com/gemini/answer/16275805?hl=ko)
- 기본 갱신 간격은 60초입니다. 메뉴를 열거나 **새로고침**을 눌러 즉시 조회할 수 있습니다.
- 설정에서 잔여량·사용량, 게이지 표시 방식, 갱신 간격을 바꿀 수 있습니다. 게이지 색상은 잔여량 20% 이하에서 빨간색, 20% 초과 25% 이하에서 주황색, 25% 초과에서 초록색입니다.

## 설치

### 1. 요구 환경 확인

이 확장은 **GNOME Shell 42**용입니다. Ubuntu 22.04의 GNOME 42.9에서 동작합니다. 아래 명령으로 Shell 버전과 세션 종류를 확인할 수 있습니다.

```bash
gnome-shell --version
echo "$XDG_SESSION_TYPE"
```

Ubuntu 22.04에서 필요한 패키지가 빠져 있으면 설치합니다.

```bash
sudo apt install git gjs libglib2.0-bin python3-gi \
  gir1.2-soup-2.4 gir1.2-gtk-4.0 gir1.2-adw-1
```

### 2. 사용할 계정에 로그인

- **Codex**는 CLI에서 `codex login`을 실행합니다. 확장은 `$CODEX_HOME/auth.json` 또는 `~/.codex/auth.json`을 읽습니다.
- **Gemini**는 Antigravity CLI 1.5.22 이상에서 Google 계정으로 로그인합니다. 터미널에서 `agy usage --json`을 실행해 한도가 조회되는지 확인합니다. 확장은 GNOME Shell의 `PATH`와 `~/.local/bin`에서 `agy`를 찾습니다. [Antigravity CLI 설치와 로그인](https://antigravity.google/docs/install/?tab=cli) · [사용량 명령](https://antigravity.google/docs/cli/commands/usage/)

### 3. 확장 설치 및 적용

Git으로 저장소를 내려받고 설치 스크립트를 실행합니다. ZIP으로 내려받았다면 압축을 푼 폴더에서 `bash install.sh`를 실행합니다.

```bash
git clone https://github.com/Minjea31/codex_antigravity_usage_extenstion.git
cd codex_antigravity_usage_extenstion
./install.sh
```

설치가 끝나면 사용 중인 세션에 맞게 GNOME Shell을 다시 불러옵니다.

- **X11**에서는 `Alt+F2`를 눌러 `r`을 입력하고 Enter를 누릅니다.
- **Wayland**에서는 작업을 저장한 뒤 로그아웃하고 다시 로그인합니다.

설치 스크립트는 사용자 확장 디렉터리에 파일을 복사하고 확장을 활성화 목록에 등록합니다. 활성화 상태는 아래 명령으로 확인할 수 있습니다.

```bash
gnome-extensions info codex-usage@dcam1.github.io
gnome-extensions enable codex-usage@dcam1.github.io
```

## 업데이트와 문제 해결

- **업데이트**는 Git으로 받은 폴더에서 `git pull` 후 `./install.sh`를 다시 실행하고 Shell을 다시 불러오면 됩니다. 기존 DCAM1 버전과 확장 ID를 공유하므로 이전 설정을 이어서 사용합니다.
- **Gemini가 보이지 않음**은 `agy` 설치 위치와 Shell 재시작 여부를 확인합니다. `Gemini -`가 표시되면 터미널에서 `agy usage --json`을 실행해 Google 계정 한도가 반환되는지 확인합니다.
- **Codex가 조회되지 않음**은 Codex의 로그인 상태와 인증 파일 위치를 확인합니다. `CODEX_HOME`을 사용한다면 GNOME Shell 프로세스에서도 해당 환경 변수가 설정되어 있어야 합니다.
- **Codex가 두 번 보임**은 Kevin Pita의 확장도 활성화되어 있는지 확인합니다. 해당 확장은 `gnome-extensions disable codex-usage@kevinpita.dev`로 끌 수 있습니다.

## Gemini 웹 사용량 연결

웹 한도는 Antigravity CLI 한도와 따로 집계됩니다. [Gemini 웹 페이지](https://gemini.google.com/usage)의 5시간·주간 한도를 GNOME에 표시하려면 로그인된 Google Chrome에 보조 확장을 로드합니다.

1. 저장소 폴더에서 `./install.sh --gemini-web`을 실행합니다. 설치 스크립트가 Chrome 연결을 등록하고 GNOME의 Gemini 출처를 **Gemini 웹**으로 설정합니다.
2. Chrome에서 `chrome://extensions`를 열고 **개발자 모드**를 켭니다. **압축해제된 확장 프로그램을 로드합니다**를 눌러 스크립트가 출력한 `gemini-web` 폴더를 선택합니다.
3. Chrome에서 Gemini에 로그인합니다. 보조 확장은 전용 한도 탭을 백그라운드에서 열고 1분마다 갱신합니다. 그 탭을 닫았다면 Chrome의 **Gemini Web Usage for GNOME** 아이콘을 눌러 다시 엽니다.
4. 확장을 업데이트했다면 GNOME Shell을 다시 불러옵니다. Chrome 보조 확장이 이미 로드되어 있으면 `chrome://extensions`의 해당 확장에서 새로고침을 누릅니다.

GNOME 설정의 **Gemini 한도 출처**에서 Antigravity CLI와 Gemini 웹을 선택할 수 있습니다. 웹 데이터가 3분 넘게 갱신되지 않으면 마지막 갱신 상태를 메뉴에 표시합니다.

## 계정 정보와 통신

Codex 인증 토큰은 `chatgpt.com`의 `/backend-api/wham/usage`와 `/backend-api/wham/rate-limit-reset-credits` 조회에 사용합니다. 서비스 변경이나 세션 만료 시 조회가 중단될 수 있습니다.

Antigravity CLI 출처는 로컬의 `agy usage --json` 결과를 읽으며 인증은 CLI가 처리합니다. 웹 출처에서는 Chrome 보조 확장이 사용량 페이지에 표시된 두 비율과 초기화 문구만 읽어 이 컴퓨터의 캐시에 기록합니다. Chrome이 Google 로그인 세션을 관리합니다.

## 출처와 라이선스

GNOME 42 호환과 한국어 UI는 [DCAM1/codex-usage-extension](https://github.com/DCAM1/codex-usage-extension)을 바탕으로 합니다. 이 저장소에서 Antigravity의 Gemini 한도 조회와 표시를 추가했습니다.

DCAM1 버전은 [Kevin Pita의 codex-usage-extension](https://github.com/kevinpita/codex-usage-extension)에서, Kevin Pita 버전은 [Haletran의 claude-usage-extension](https://github.com/Haletran/claude-usage-extension)에서 파생되었습니다. 소스는 [MIT 라이선스](LICENSE)로 배포하며, 원저작권과 아이콘 관련 고지는 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)에 있습니다.
