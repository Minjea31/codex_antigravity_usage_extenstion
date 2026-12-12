# Codex & Antigravity Usage

GNOME 42 상단 표시줄에서 Codex와 Gemini의 5시간·주간 한도를 함께 볼 수 있는 확장입니다. Gemini는 Antigravity CLI와 Gemini 웹 중에서 조회할 출처를 고를 수 있습니다. 기본값은 **남은 사용 가능량**이며, 메뉴와 설정은 한국어로 표시됩니다.

```text
[Codex 아이콘] 5h(04:25) 75%  weekly 60%    [Gemini 아이콘] 5h 93%  weekly 99%
```

## 설치 방식 선택

| 확인할 한도 | 설치 명령 | Gemini 설정 |
| --- | --- | --- |
| Codex와 Antigravity CLI에서 쓰는 Gemini 모델 | `bash install.sh` | Antigravity CLI 1.5.22 이상과 Google 계정 로그인 |
| Codex와 [Gemini 웹](https://gemini.google.com/usage)의 5시간·주간 한도 | `bash install.sh --gemini-web` | Google Chrome 로그인 및 **Chrome 프로필마다 보조 확장 최초 1회 로드** |

Codex만 보려면 기본 설치 명령을 사용합니다. Chrome 보조 확장은 **Gemini 웹 한도를 선택한 경우**에 필요합니다. Gemini 웹과 Antigravity CLI의 한도는 별도로 집계됩니다. [Gemini 웹 한도 안내](https://support.google.com/gemini/answer/16275805?hl=ko) · [Antigravity CLI 한도 안내](https://antigravity.google/docs/cli/commands/usage/)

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

### 2. 저장소 내려받기

```bash
git clone https://github.com/Minjea31/codex_antigravity_usage_extenstion.git
cd codex_antigravity_usage_extenstion
```

[ZIP을 내려받아](https://github.com/Minjea31/codex_antigravity_usage_extenstion/archive/refs/heads/main.zip) 압축을 푼 폴더에서 아래 설치 명령을 실행해도 됩니다.

### 3. Codex 로그인

Codex 한도를 표시하려면 터미널에서 `codex login`을 실행합니다. 확장은 `$CODEX_HOME/auth.json` 또는 `~/.codex/auth.json`을 사용합니다. Codex와 Gemini는 각각 로그인하므로 서로 다른 계정을 사용해도 됩니다.

### 4-A. Antigravity CLI 한도로 설치

1. Antigravity CLI 1.5.22 이상을 설치하고 Google 계정으로 로그인합니다. `agy usage --json`에서 Gemini 한도가 조회되는지 확인합니다. GNOME Shell의 `PATH` 또는 `~/.local/bin`에 `agy`가 있어야 합니다. [Antigravity CLI 설치와 로그인](https://antigravity.google/docs/install/?tab=cli) · [사용량 명령](https://antigravity.google/docs/cli/commands/usage/)
2. 내려받은 저장소 폴더에서 아래 명령을 실행하고 [GNOME Shell을 다시 불러옵니다](#5-gnome-shell에-적용).

```bash
bash install.sh
```

### 4-B. Gemini 웹 한도로 설치

1. Google Chrome에서 사용할 계정으로 [Gemini 웹 사용량 한도 페이지](https://gemini.google.com/usage)에 로그인합니다. 여러 Chrome 프로필을 쓰는 경우 이 페이지에 로그인된 프로필에서 아래 단계도 진행합니다.
2. 저장소 폴더에서 아래 명령을 실행합니다. GNOME의 **Gemini 한도 출처**가 **Gemini 웹**으로 설정됩니다.

   ```bash
   bash install.sh --gemini-web
   ```

3. Chrome 주소창에 `chrome://extensions`를 입력합니다. 오른쪽 위 **개발자 모드**를 켜고 **압축해제된 확장 프로그램 로드**를 누릅니다.
4. 폴더 선택 창에서 `Ctrl+L`을 누르고 설치 스크립트의 `Chrome 확장 폴더` 경로를 입력합니다. 기본 경로는 `~/.local/share/gnome-shell/extensions/codex-usage@dcam1.github.io/gemini-web`입니다. 스크립트가 출력한 전체 경로를 붙여 넣으면 사용자 이름을 따로 입력할 필요가 없습니다.
5. 목록에 **Gemini Web Usage for GNOME**이 표시되면 [GNOME Shell을 다시 불러옵니다](#5-gnome-shell에-적용). 상단 바의 Gemini 아이콘 옆에 `5h`와 `weekly` 값이 나타나고, 메뉴 오른쪽에 **Gemini 웹**이 출처로 표시됩니다.

Chrome에 보조 확장을 등록하는 단계는 **프로필마다 처음 한 번**입니다. 보조 확장은 일반 Chrome 창이 열려 있을 때 전용 한도 탭을 백그라운드에서 유지하며 1분마다 갱신합니다. 전용 탭을 닫으면 자동 갱신이 일시 중지되고, 보조 확장 아이콘을 누르면 다시 시작됩니다.

### 5. GNOME Shell에 적용

- **X11**에서는 `Alt+F2`를 눌러 영문 `r`을 입력하고 Enter를 누릅니다.
- **Wayland**에서는 작업을 저장한 뒤 로그아웃하고 다시 로그인합니다.

설치 스크립트는 사용자 확장 디렉터리에 파일을 복사하고 확장을 활성화 목록에 등록합니다. 활성화 상태는 아래 명령으로 확인할 수 있습니다.

```bash
gnome-extensions info codex-usage@dcam1.github.io
gnome-extensions enable codex-usage@dcam1.github.io
```

## 사용법

- **상단 바**에서 `5h`는 5시간 한도, `weekly`는 주간 한도입니다. Codex의 `5h(04:25)`는 4시간 25분 뒤에 5시간 한도가 초기화된다는 뜻입니다. Codex PRO 계정에는 주간 한도만 표시됩니다.
- **드롭다운**에서 왼쪽은 Codex, 오른쪽은 Gemini입니다. 선택된 출처와 초기화 시간을 볼 수 있습니다. **Codex 사용량 페이지**는 ChatGPT 사용량 설정을 열고, **Gemini 웹 한도**는 Gemini 웹 사용량 페이지를 엽니다.
- **설정**에서 Gemini 한도 출처(`Antigravity CLI`, `Gemini 웹`, `모두 표시 (웹 + CLI)`), 잔여량·사용량, 게이지와 아이콘, 갱신 간격을 바꿀 수 있습니다. 기본 갱신 간격은 60초입니다. 드롭다운을 열거나 **새로고침**을 눌러 현재 데이터를 다시 읽을 수 있습니다. 웹 출처는 Chrome이 보낸 최신 값을 읽으며, Chrome에서 즉시 조회하려면 보조 확장 아이콘을 누릅니다.
- **기본값은 잔여량**입니다. Gemini 웹에서 4% 사용으로 보이면 상단에는 96% 남음으로 표시됩니다. 게이지 색상은 잔여량 20% 이하에서 빨간색, 20% 초과 25% 이하에서 주황색, 25% 초과에서 초록색입니다.

## 업데이트

1. `git pull --ff-only`를 실행하거나 최신 ZIP을 내려받습니다.
2. 사용 중인 방식에 맞게 `bash install.sh` 또는 `bash install.sh --gemini-web`을 다시 실행합니다.
3. Gemini 웹을 사용한다면 `chrome://extensions`에서 **Gemini Web Usage for GNOME** 카드의 **↻ 새로고침**을 누릅니다.
4. GNOME Shell을 다시 불러옵니다. 이 확장은 DCAM1 버전과 같은 확장 ID를 사용하므로 기존 설정을 이어서 사용합니다.

## 문제 해결

| 증상 | 확인할 항목 |
| --- | --- |
| Gemini 웹만 `—`로 표시됨 | Chrome에서 Gemini에 로그인한 프로필에 보조 확장이 로드되어 있는지 확인합니다. GNOME의 **설정 → Gemini 한도 출처**는 **Gemini 웹**을 선택합니다. |
| Gemini 웹 값이 갱신되지 않음 | Chrome을 열고 보조 확장 아이콘을 눌러 전용 한도 탭을 다시 엽니다. 웹 값이 3분 넘게 갱신되지 않으면 상단 바와 드롭다운에 미확인(`~`) 표시와 마지막 확인 시각이 나타납니다. |
| Antigravity CLI에서는 `5h —`가 뜸 | `agy usage --json`에 5시간 한도가 포함되는지 확인합니다. CLI가 주간 한도만 반환하면 5시간 값은 `—`로 표시됩니다. |
| Codex가 조회되지 않음 | `codex login` 상태와 인증 파일 위치를 확인합니다. `CODEX_HOME`을 사용한다면 GNOME Shell 프로세스에도 같은 환경 변수를 설정합니다. |
| Codex가 두 번 표시됨 | Kevin Pita 확장도 활성화되어 있다면 `gnome-extensions disable codex-usage@kevinpita.dev`로 끌 수 있습니다. |

## 계정 정보와 통신

Codex 인증 토큰은 `chatgpt.com`의 `/backend-api/wham/usage`와 `/backend-api/wham/rate-limit-reset-credits` 조회에 사용합니다. 서비스 변경이나 세션 만료 시 조회가 중단될 수 있습니다.

Antigravity CLI 출처는 로컬의 `agy usage --json` 결과를 읽으며 인증은 CLI가 처리합니다. 웹 출처에서는 Chrome 보조 확장이 사용량 페이지에 표시된 두 비율과 초기화 문구만 읽어 이 컴퓨터의 캐시에 기록합니다. Chrome이 Google 로그인 세션을 관리합니다.

## 출처와 라이선스

GNOME 42 호환과 한국어 UI는 [DCAM1/codex-usage-extension](https://github.com/DCAM1/codex-usage-extension)을 바탕으로 합니다. 이 저장소에서 Antigravity의 Gemini 한도 조회와 표시를 추가했습니다.

DCAM1 버전은 [Kevin Pita의 codex-usage-extension](https://github.com/kevinpita/codex-usage-extension)에서, Kevin Pita 버전은 [Haletran의 claude-usage-extension](https://github.com/Haletran/claude-usage-extension)에서 파생되었습니다. 소스는 [MIT 라이선스](LICENSE)로 배포하며, 원저작권과 아이콘 관련 고지는 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)에 있습니다.
