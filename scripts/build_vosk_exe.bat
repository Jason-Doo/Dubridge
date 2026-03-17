@echo off
REM VOSK 서버를 단일 exe로 빌드 (PyInstaller)
REM 필수: pip install pyinstaller vosk websockets
REM resources/vosk-model-small-ko-0.22 폴더가 있어야 함

set SCRIPT_DIR=%~dp0
cd /d %SCRIPT_DIR%\..
set ROOT=%CD%

if not exist "resources\vosk-model-small-ko-0.22" (
  echo [오류] resources\vosk-model-small-ko-0.22 폴더가 없습니다.
  echo https://alphacephei.com/vosk/models 에서 vosk-model-small-ko-0.22.zip 다운로드 후 압축 해제하세요.
  exit /b 1
)

if not exist "dist-vosk" mkdir dist-vosk

REM Windows: 세미콜론(;) 사용
pyinstaller --noconfirm --onefile ^
  --name vosk_server ^
  --add-data "resources\vosk-model-small-ko-0.22;vosk-model-small-ko-0.22" ^
  --hidden-import=vosk ^
  --hidden-import=websockets ^
  --hidden-import=websockets.legacy.server ^
  --collect-all vosk ^
  scripts\vosk_server.py

if %ERRORLEVEL% neq 0 (
  echo [오류] PyInstaller 빌드 실패
  exit /b 1
)

copy /Y dist\vosk_server.exe dist-vosk\
echo.
echo [완료] dist-vosk\vosk_server.exe
exit /b 0
