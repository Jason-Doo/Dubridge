# 음성 모니터링 루틴 종료 시 진행 로직

모니터링이 **완성된 뒤**(루틴 종료) 호출되었을 때, 렌더러 → 메인 → 렌더러 → 서버까지 이어지는 전체 흐름을 정리한 문서입니다.

---

## 1. 루틴 종료가 발생하는 경우

다음 세 가지 경우에 **루틴 종료**가 호출됩니다.

| 케이스 | 조건 | 발생 위치 |
|--------|------|------------|
| **3초 무음** | `content-analysis` 모드에서 VAD가 noiseFloor 이하로 3초 유지 | `VoiceCaptureBridge.tsx` tick → `flushSaveBuffer(true)` |
| **녹음 버튼 클릭** | `content-analysis` 모드에서 녹음(마이크) 버튼 한 번 더 클릭 | `onRecordButton` → `flushSaveBuffer(true)` |
| **녹음 중지 버튼** | `content-analysis` 모드에서 중지 버튼 클릭 | `onStopRecording` → `flushSaveBuffer(true)` |

위 모든 경우에 **`flushSaveBuffer(true)`** 가 호출되며, 이 함수가 루틴 종료의 진입점입니다.

---

## 2. 렌더러: `flushSaveBuffer(true)` (VoiceCaptureBridge.tsx)

**역할**: 녹음 버퍼를 정리하고, 메인 프로세스에 “녹음 끝 + 루틴 종료”를 알립니다.

### 2-1. 버퍼가 비어 있을 때 (`chunks.length === 0`)

- `exitingContentAnalysisRef.current = false`
- **IPC** `sendVoiceRecordingComplete('vad', false)` → 루틴 종료만 알림
- **IPC** `sendVoiceContentAnalysisEnd()` → 콘텐츠 분석 구간 종료 알림
- 함수 종료 (추가 업로드 없음)

### 2-2. 버퍼에 데이터가 있을 때 (`chunks.length > 0`)

1. **버퍼 병합**  
   `saveBufferRef.current` 의 Float32 배열들을 하나로 합침.

2. **WAV 변환**  
   `float32ToWav16k(merged, sampleRateRef.current)` 로 16kHz WAV 생성.

3. **마지막 청크 전송**  
   **IPC** `sendVoiceAudioChunk(wav.buffer)` → 메인으로 WAV 청크 전송.

4. **루틴 종료·분석 종료는 다음 틱에 전송**  
   `setTimeout(..., 0)` 으로:
   - **IPC** `sendVoiceRecordingComplete('vad', false)` → 루틴 종료
   - `exitingContentAnalysisRef.current = false`
   - **IPC** `sendVoiceContentAnalysisEnd()` → 콘텐츠 분석 구간 종료

5. **로컬 상태 정리** (호출부에서 수행)  
   - `modeRef.current = 'wake-check'`  
   - `isSavingRef.current = false`  
   - VAD/타이머 관련 ref 초기화

**의도**: `audio-chunk` 가 메인에 먼저 도착한 뒤 `recording-complete` 가 처리되도록 해, 메인에서 마지막 청크를 놓치지 않도록 함.

---

## 3. 메인: IPC 수신 및 녹음 저장 (voiceMonitor.ts)

### 3-1. `voice:audio-chunk`

- 수신한 바이너리를 **`pendingChunks`** 배열에 push.
- 별도 응답 없음.

### 3-2. `voice:recording-complete` (isSegment = false, 즉 루틴 종료)

1. **녹음 상태 알림**  
   `mainWindowRef.webContents.send('voice:recording-state', false)` → UI에 “녹음 중 아님” 반영.

2. **청크 처리 지연**  
   `setTimeout(..., ROUTINE_END_CHUNK_DELAY_MS)` (80ms) 후에  
   `saveRecordingFromChunks(true)` 호출.  
   → 아직 도착하지 않은 마지막 `voice:audio-chunk` 가 먼저 `pendingChunks`에 쌓이도록 함.

3. **`saveRecordingFromChunks(true)`**
   - **`pendingChunks` 가 비어 있으면**
     - `isRecording = false`
     - `processRoutineRecordings()` 만 호출 (이미 저장된 `record_*.wav` 만 정리·업로드 대상으로 사용).
   - **`pendingChunks` 에 데이터가 있으면**
     - 모든 청크를 하나의 버퍼로 합침.
     - **`record_MM분SS초_NN.wav`** 한 파일로 저장.
     - **`recordPathsThisRoutine.push(outPath)`** 로 경로 추가.
     - `isRecording = false`
     - **`processRoutineRecordings()`** 호출.

### 3-3. `voice:content-analysis-end`

- `voskPendingChunks = []` 로 VOSK 전용 버퍼 비움.
- 호출단어가 설정되어 있으면 VOSK를 **`wake-only`** 로 전환.
- `RECORDINGS_DIR` 안의 **`vosk_*.wav`** 파일만 삭제 (record_* 는 유지).

---

## 4. 메인: `processRoutineRecordings()` (voiceMonitor.ts)

**역할**: 이번 루틴에서 쌓인 `record_*.wav` 들을 읽어서 렌더러로 넘기고, 로컬 파일은 삭제.

1. **경로 목록 가져오기**  
   `recordPathsThisRoutine` 를 복사한 뒤 배열 비움.

2. **경로가 없으면**  
   `return` (업로드 없음).

3. **각 경로에 대해**
   - 파일 읽기 → base64 인코딩.
   - `{ base64, filename }` 형태로 배열에 push.
   - 로컬 파일 **삭제** (`unlinkSync`).

4. **렌더러로 전달**  
   `files.length > 0` 이면  
   `mainWindowRef.webContents.send('voice:recordings-to-upload', { files })`  
   → 업로드는 전부 렌더러에서 수행.

---

## 5. 렌더러: 업로드 (App.tsx)

### 5-1. `voice:recordings-to-upload` 수신

**핸들러**: `handleVoiceRecordingsToUpload`

1. **UI**
   - `setViewMode('split')`  
   - `setChatOpen(true)`  
   → 채팅이 보이는 분할 뷰로 전환.

2. **파일 목록 만들기**  
   각 `{ base64, filename }` 에 대해:
   - base64 → `Uint8Array` → `Blob` (audio/wav) → `{ blob, filename }` 형태로 변환.

3. **공통 업로드 함수 호출**  
   `uploadProgramTaskFile(files)`  
   - 단일/다중 모두 배열로 넘김.
   - 내부에서 **봉투암호화** 후 스토리지 업로드.
   - **`programs_tasks_files`** 테이블에 `asset_type: 'audio'`, `is_security: true` 등으로 한 건씩 insert.

4. **실패 시**  
   `console.error('[voice] recordings upload failed:', err)` 만 수행 (재시도/알림은 없음).

---

## 6. 전체 흐름 요약 (루틴 종료 시)

```
[렌더러 VoiceCaptureBridge]
  루틴 종료 조건 충족 (3초 무음 / 녹음 버튼 / 중지 버튼)
  → flushSaveBuffer(true)
     → (버퍼 있음) WAV 생성 → sendVoiceAudioChunk(마지막 WAV)
     → setTimeout(0) → sendVoiceRecordingComplete('vad', false)
                     → sendVoiceContentAnalysisEnd()
     → 모드/ref 정리 (wake-check, isSaving=false 등)

[메인 voiceMonitor]
  voice:audio-chunk 수신 → pendingChunks.push(...)
  voice:recording-complete 수신 (isRoutineEnd=true)
    → voice:recording-state false 전송
    → 80ms 후 saveRecordingFromChunks(true)
        → pendingChunks 병합 → record_*.wav 저장 → recordPathsThisRoutine에 경로 추가
        → processRoutineRecordings()
  voice:content-analysis-end 수신
    → voskPendingChunks 비우기, VOSK wake-only 전환, vosk_*.wav 삭제

[메인 processRoutineRecordings]
  recordPathsThisRoutine 경로들
    → 읽기 → base64 → 로컬 파일 삭제
    → voice:recordings-to-upload { files } 전송

[렌더러 App]
  voice:recordings-to-upload 수신
    → split 뷰 + 채팅 열기
    → files → Blob 변환 → uploadProgramTaskFile(files)
    → 스토리지 업로드 + programs_tasks_files 테이블에 등록 (봉투암호화, is_security)
```

---

## 7. 참고: 세그먼트만 끝나는 경우 (종료단어 한 번 인식)

- **`flushSaveBuffer(false)`** 호출.
- **IPC**: `sendVoiceAudioChunk` + `sendVoiceRecordingComplete('vad', true)` (isSegment=true).
- 메인: `saveRecordingFromChunks(false)`  
  → 마지막 청크만 `record_*.wav` 로 저장하고 **`recordPathsThisRoutine` 에만 추가**,  
  **`processRoutineRecordings()` 는 호출하지 않음** (업로드 없음).
- 루틴이 완전히 끝날 때 위 2~5 절이 한 번에 수행되며, 그때까지 쌓인 모든 `record_*.wav` 가 한꺼번에 `voice:recordings-to-upload` 로 넘어가 업로드됩니다.
