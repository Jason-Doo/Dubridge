#!/usr/bin/env python3
"""
VOSK WebSocket 서버 (dubridge 음성 인식용)
사용법:
  1. pip install vosk websockets
  2. 한글 모델 다운로드: https://alphacephei.com/vosk/models (vosk-model-small-ko-0.22)
  3. python scripts/vosk_server.py --model path/to/vosk-model-small-ko-0.22
  4. dubridge 설정에서 ws://localhost:2700 입력

  PyInstaller 번들 시: --model 없이 실행하면 내장 모델 사용
"""
import argparse
import asyncio
import json
import os
import struct
import sys
import traceback

try:
    from websockets.legacy.server import serve as ws_serve
    from vosk import Model, KaldiRecognizer
except ImportError as e:
    print("필요 패키지: pip install vosk websockets", file=sys.stderr)
    sys.exit(1)

SAMPLE_RATE = 16000
PORT = 2700

def _get_default_model_path():
    """PyInstaller 번들 시 내장 모델 경로"""
    if getattr(sys, "frozen", False):
        base = sys._MEIPASS
        return os.path.join(base, "vosk-model-small-ko-0.22")
    return None


def _create_recognizer(model, phrases=None):
    """phrases: 비어있으면 전체 어휘, 있으면 해당 구문만 인식 (정확도 향상)"""
    if phrases and len(phrases) > 0:
        grammar = json.dumps(phrases, ensure_ascii=False)
        rec = KaldiRecognizer(model, SAMPLE_RATE, grammar)
    else:
        rec = KaldiRecognizer(model, SAMPLE_RATE)
    rec.SetWords(True)
    return rec


async def handle_client(websocket, model):
    rec = _create_recognizer(model)  # 초기: 전체 어휘
    chunk_count = 0
    print("[VOSK] 클라이언트 연결됨", file=sys.stderr)
    try:
        await websocket.send(json.dumps({"debug": "audio_ok", "chunks": 0, "hello": "서버연결됨"}))
        print("[VOSK] 연결 직후 인사 전송", file=sys.stderr)
    except Exception as e:
        print(f"[VOSK] 인사 전송 실패: {e}", file=sys.stderr)

    try:
        async for message in websocket:
            try:
                if isinstance(message, str):
                    msg = json.loads(message)
                    if "config" in msg:
                        cfg = msg["config"]
                        phrases = cfg.get("phrases")
                        if phrases is not None:
                            try:
                                rec = _create_recognizer(model, phrases if phrases else None)
                                n = len(phrases) if phrases else 0
                                print(f"[VOSK] 문법 모드: {n}개 구문" if n else "[VOSK] 전체 어휘 모드", file=sys.stderr)
                            except Exception as e:
                                print(f"[VOSK] 문법 적용 실패, 전체 어휘 유지: {e}", file=sys.stderr)
                                rec = _create_recognizer(model, None)
                        await websocket.send(json.dumps({"debug": "audio_ok", "chunks": 0}))
                    elif msg.get("eof"):
                        result = json.loads(rec.FinalResult())
                        await websocket.send(json.dumps({"text": result.get("text", ""), "result": result.get("result", [])}))
                    elif msg.get("reset"):
                        rec.Reset()
                else:
                    # 바이너리 오디오 (16kHz 16bit PCM)
                    chunk_count += 1
                    raw = bytes(message)
                    n = len(raw)
                    # 에너지 확인: Int16 RMS (0이면 무음)
                    if n >= 2 and (chunk_count <= 3 or chunk_count % 20 == 0):
                        try:
                            samples = struct.unpack(f'<{n//2}h', raw)
                            rms = (sum(s*s for s in samples) / len(samples)) ** 0.5
                            print(f"[VOSK] 오디오 #{chunk_count} {n}B, RMS≈{int(rms)}", file=sys.stderr)
                        except Exception:
                            pass
                    if chunk_count <= 5 or chunk_count % 20 == 0:
                        await websocket.send(json.dumps({"debug": "audio_ok", "chunks": chunk_count}))
                    try:
                        if rec.AcceptWaveform(raw):
                            result = json.loads(rec.Result())
                            text = result.get("text", "")
                            if text:
                                await websocket.send(json.dumps({"text": text, "result": result.get("result", [])}))
                        else:
                            partial = json.loads(rec.PartialResult())
                            part = partial.get("partial", "").strip()
                            await websocket.send(json.dumps({"partial": part}))
                    except Exception as e:
                        print(f"[VOSK] 인식 오류 (청크 무시): {e}", file=sys.stderr)
            except Exception as e:
                print(f"[VOSK] 메시지 처리 오류: {e}", file=sys.stderr)
                traceback.print_exc(file=sys.stderr)
    except asyncio.CancelledError:
        pass
    except Exception as e:
        print(f"[VOSK] 클라이언트 연결 오류: {e}", file=sys.stderr)
        traceback.print_exc(file=sys.stderr)
    finally:
        print("[VOSK] 클라이언트 연결 종료", file=sys.stderr)


async def main():
    parser = argparse.ArgumentParser()
    default_model = _get_default_model_path()
    parser.add_argument("--model", "-m", required=(default_model is None), default=default_model,
                        help="VOSK 한글 모델 폴더 경로 (번들 시 생략 가능)")
    parser.add_argument("--port", "-p", type=int, default=PORT, help=f"포트 (기본: {PORT})")
    args = parser.parse_args()

    if not args.model or not os.path.isdir(args.model):
        print("모델 경로가 없거나 잘못되었습니다:", args.model, file=sys.stderr)
        sys.exit(1)

    print(f"모델 로딩: {args.model}")
    model = Model(args.model)
    print(f"WebSocket 서버 시작 ws://localhost:{args.port}")

    def create_handler(m):
        async def handler(websocket, path=None):
            await handle_client(websocket, m)
        return handler

    try:
        async with ws_serve(
            create_handler(model),
            "localhost",
            args.port,
            max_size=2**20,
            ping_interval=None,
            ping_timeout=None,
        ):
            await asyncio.Future()
    except OSError as e:
        if e.errno == 10048 or e.errno == 98 or "Address already in use" in str(e) or "10048" in str(e):
            print("", file=sys.stderr)
            print(f"[VOSK] 포트 {args.port}이(가) 이미 사용 중입니다.", file=sys.stderr)
            print(f"  - 다른 터미널에서 이미 서버가 실행 중이면 그대로 두고 dubridge만 실행하세요.", file=sys.stderr)
            print(f"  - 사용 중인 프로세스를 종료하려면: netstat -ano | findstr :{args.port}", file=sys.stderr)
            print(f"  - 다른 포트로 실행: --port 2701 (그 후 설정에서 ws://127.0.0.1:2701 입력)", file=sys.stderr)
            sys.exit(1)
        raise


if __name__ == "__main__":
    asyncio.run(main())
