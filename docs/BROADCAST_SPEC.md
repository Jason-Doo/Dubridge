# 뚜브릿지 ↔ OpenClaw Broadcast 연동 스펙

---

## 1. 전달 양식 (Broadcast Payload)

### 필수 형식 (1회 전송 + 클라이언트 애니메이션)

```json
{
  "id": "9c6d1234-5678-90ab-cdef-1234567890ab",
  "type": "partial",
  "text": "완성본 전체 텍스트",
  "seq": 0
}
```

### 필드 정의

| 필드 | 필수 | 타입 | 설명 |
|------|:----:|------|------|
| **id** | ✅ | string (uuid) | replyId(고정). broadcast와 DB insert에 동일 사용 |
| **type** | ✅ | string | `"partial"` \| `"typing"` \| `"done"` \| `"error"` |
| **text** | partial시 | string | partial일 때만 의미. 완성본 전체 텍스트 |
| **seq** | partial시 | number | partial은 seq=0 단 1회만 전송 |

### type별 용도

| type | 용도 | text | seq |
|------|------|------|-----|
| typing | 입력 중 표시 (1회) | 선택 | - |
| partial | 완성본 전체 텍스트 (1회) | 필수 | 0 |
| done | 스트리밍 종료 (1회) | 선택 | - |
| error | 처리 실패 | 선택 | - |

### 클라이언트 타이핑 애니메이션 (수신측)

- partial(seq=0) 수신 → fullText 저장, 화면에 바로 찍지 않음
- tokenize: `\n` → 문장부호 `.?!。？！` → 공백 기준 분해
- 20~60ms 간격으로 1~3토큰씩 displayText에 추가, 같은 말풍선 갱신
- DB insert 도착 → 애니메이션 종료, DB 정본으로 replace

### 선택 필드 (표시용)

| 필드 | 타입 | 설명 |
|------|------|------|
| time | string | 표시 시간 (예: "18:44") |
| created_at | string | ISO 8601 날짜 |
| isThought | boolean | 추론 메시지 여부 |
| usedModel | string | 사용 모델명 |
| totalTokens | number | 토큰 수 |

> **참고**: `payload` 또는 `payload.data` 둘 다 지원. `payload.data`가 있으면 그 값을 사용.

---

## 2. 보내는 측(브릿지) 체크 항목

### 전송 전 검증

| # | 항목 | 검증 방법 |
|---|------|----------|
| 1 | **id 유효성** | uuid v4 형식, 비어 있지 않음 |
| 2 | **type 유효값** | `partial`, `typing`, `done`, `error` 중 하나 |
| 3 | **id 일관성** | 한 메시지 흐름에서 broadcast·DB insert 모두 동일 id 사용 |
| 4 | **채널명** | `chat:{chatId}:broadcast` (chatId = 대상 채팅방 id) |
| 5 | **이벤트명** | `message` |

### 발송 순서

1. `handleMessage` 시작 시 **id 1회 생성**
2. `typing` 또는 `partial` broadcast 발송 (필요 시 여러 번)
3. LLM 응답 완료 후 `done` broadcast (선택)
4. **DB insert** (동일 id로 저장)
5. 오류 시 `error` broadcast 발송

### id 사용 규칙

- 생성: `crypto.randomUUID()` 또는 동등한 방식
- broadcast: 매 payload에 동일 id 포함
- DB insert: `messages.id`에 동일 값 사용

---

## 3. 주의 사항

### Broadcast 특성

| 항목 | 설명 |
|------|------|
| **휘발성** | 수신 시점에 연결된 클라이언트에만 전달. 연결 끊김 시 누락 가능 |
| **비저장** | 메시지 재전송·이력 조회 없음 |
| **최종 저장** | 반드시 DB insert로 최종 내용 저장. 앱 재시작/재접속 시 DB에서 로드 |

### 필수 보완 동작

| 상황 | 권장 처리 |
|------|----------|
| **DB insert 실패** | `error` type broadcast 발송. 사용자가 "입력 중" 상태로 멈추지 않도록 처리 |
| **타임아웃** | N분 이상 응답 없으면 실패 처리 후 `error` broadcast |
| **id 누락** | `id` 없으면 뚜브릿지에서 무시. 전송 전 id 검증 필수 |

### 뚜브릿지 동작

| 상황 | 동작 |
|------|------|
| `id` 없음 | payload 무시 |
| `type: "error"` | 입력 중 표시 해제 |
| `type: "done"` | 입력 중 표시 해제 |
| DB INSERT 수신 | 해당 id 말풍선을 DB 내용으로 교체 (최종 확정) |
| 채팅창 미오픈 | broadcast 미수신. 이후 `fetchMessages`로 DB에서 로드 |

### 채널·이벤트

| 항목 | 값 |
|------|-----|
| 채널 | `chat:{chatId}:broadcast` |
| 이벤트 | `message` |
| chatId (기본) | `f47ac10b-58cc-4372-a567-0e02b2c3d479` |
| sender_id (사용자) | `a4ff5a42-3805-4ba9-9176-73b2900bc76e` |
| receiver_id (AI/워커) | `e22e29b5-2eb7-4242-926f-b6733b216f8d` |

---

## 4. 플로우 요약

1. 사용자 메시지 전송 → 브릿지 수신
2. 브릿지: message id(uuid) 생성
3. LLM 처리 중: broadcast로 `partial`/`typing` 발송 (동일 id)
4. 최종 완료: `messages`에 insert (동일 id)
5. 뚜브릿지: broadcast로 입력 중 말풍선 표시 → DB insert 구독 시 해당 말풍선을 DB 내용으로 교체

---

## 5. 뚜브릿지 검증 체크리스트

### Payload 검증 (수신 시)

| 항목 | 동작 |
|------|------|
| `id` 빈 값 | payload 무시 |
| `type` ∉ `partial` \| `typing` \| `done` \| `error` | payload 무시 |
| `text` | string, done 시 빈 문자열 허용 |

### 상태 처리

| type | isAiTyping | 말풍선 |
|------|------------|--------|
| typing, partial | true | 생성/갱신 (텍스트 replace) |
| done, error | false | done: 확정, error: "실패" 표시(빨간텍스트) |

### partial 다수(ticker) 처리

- 동일 id 말풍선은 **텍스트 교체만** (append 금지)

### done/error 후 처리 (레이스 방지)

- `completedIdsRef`: done 수신 시 또는 DB insert(AI 메시지) 수신 시 등록
- `errorIdsRef`: error 수신 시 등록
- 이후 해당 id의 partial/typing 수신 시 무시 (늦게 도착한 패킷 대비)
- DB insert로 이미 확정된 id에 대한 broadcast는 전부 무시 (채팅창 늦게 열림 등)

### 디버깅 로그 (DEV)

| 시점 | 로그 형식 |
|------|----------|
| broadcast 수신 | `{id, type, textLen}` |
| broadcast 무시 | `ignored: completedIdsRef has(id)` / `errorIdsRef has(id)` / `invalid payload (no id)` / `invalid payload (type)` |
| partial 반영 | `apply partial: {id, beforeTextLen, afterTextLen}` |
| completedIdsRef 등록 | `completedIdsRef.add from done` / `from insert` |
| insert 수신 | `{id, created_at}` |
| subscribe 상태 | `[broadcast] subscribe status: SUBSCRIBED | CHANNEL_ERROR | TIMED_OUT | CLOSED` |

### "처리 중…(Ms)만 흐르다가 insert만 뜸" 원인 체크

| 질문 | YES → 원인 |
|------|------------|
| partial 수신 로그는 찍히는데 화면이 안 바뀌나요? | UI 반영 문제 (1-1, 1-2, 1-4) |
| insert 전에 `ignored: completedIdsRef has(id)`가 찍히나요? | completedIdsRef 타이밍 이슈 (1-3) |
| subscribe status가 중간에 SUBSCRIBED를 잃나요? | 구독/네트워크 문제 (2번) |

---

## 6. 브릿지 DB insert 스펙 (필수)

뚜브릿지가 DB insert를 올바르게 수신·복호화하려면 브릿지는 아래 형식을 따라야 합니다.

### 6-1. messages 테이블 컬럼

| 컬럼 | 필수 | 타입 | 설명 |
|------|:----:|------|------|
| **id** | ✅ | uuid | broadcast와 동일한 id (replyId) |
| **chat_id** | ✅ | string | 채팅방 id (예: f47ac10b-58cc-4372-a567-0e02b2c3d479) |
| **sender_id** | ✅ | string | AI 메시지이므로 워커 id 사용: `e22e29b5-2eb7-4242-926f-b6733b216f8d` |
| **receiver_id** | ✅ | string | 사용자 id 사용: `a4ff5a42-3805-4ba9-9176-73b2900bc76e` |
| **encrypted_content** | ✅ | string | 봉투암호화된 내용 (AES + DEK) |
| **encrypted_dek** | ✅ | string | 마스터키로 암호화된 DEK |
| **is_thought** | | boolean | 추론 메시지 여부 (기본 false) |
| **used_model** | | string | 사용 모델명 |
| **total_tokens** | | number | 토큰 수 |

### 6-2. 암호화 방식 (필수)

뚜브릿지와 **동일한 봉투암호화**를 사용해야 합니다.

1. DEK: 256bit 랜덤 생성
2. `encrypted_content` = AES(plaintext, DEK)
3. `encrypted_dek` = AES(DEK, MASTER_KEY)
4. MASTER_KEY: dubridge와 동일한 값 사용 (env 등으로 공유)

> `encryptWithEnvelope` (dubridge `crypto.ts`)와 동일 알고리즘 필요.  
> 암호화가 맞지 않으면 뚜브릿지에서 복호화 실패 시 fallback으로 평문 처리될 수 있으나, 보안·일관성을 위해 동일 방식을 권장합니다.

### 6-3. insert 시점

- LLM 응답 완료 직후
- `done` broadcast 직후 또는 직전 (순서는 상관 없음)
- `error` 시에는 insert 하지 말 것

### 6-4. insert vs upsert (권장)

동일 id로 insert가 두 번 시도되면(재시도/중복 처리) PK 충돌이 발생합니다.

| 권장 | 내용 |
|------|------|
| **upsert (onConflict:id)** | "이미 있으면 update/무시"로 재시도에 안전하게 처리 |
