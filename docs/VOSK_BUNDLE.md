# VOSK 음성 인식 (내장)

음성 모니터링은 **내장 VOSK**만 사용합니다. Python 설치 불필요. 설치 파일 하나로 모든 기능이 동작합니다.

## 사용자 환경

- **설치**: 1개의 exe 설치 파일만 실행
- **Python**: 불필요 (이미 있어도 사용하지 않음)
- **동작**: 앱 실행 시 음성 모니터링이 켜져 있으면 VOSK 서버가 백그라운드에서 자동 시작 (터미널 창 없음)

## 개발자 빌드 (배포용)

배포용 설치 파일을 만들 때:

```bash
# 1. Python 3.8+ 및 패키지 (빌드 PC에서만 필요)
pip install pyinstaller vosk websockets

# 2. 한글 모델 (최초 1회)
# https://alphacephei.com/vosk/models → vosk-model-small-ko-0.22.zip
# resources/ 폴더에 압축 해제

# 3. Windows 설치 파일 빌드 (VOSK 포함, 패키지 1개로 전체 설치)
npm run dist:win
```

- `dist/Dubridge Setup 2.5.0.exe` — 단일 설치 파일 (앱 + 내장 VOSK 포함)
- 설치 후 Python 불필요, 음성 모니터링 즉시 사용 가능
