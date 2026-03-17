import CryptoJS from 'crypto-js'

// VITE_MASTER_KEY: .env에서 로드. env 미로드 시 fallback 사용
const MASTER_KEY =
  (import.meta.env.VITE_MASTER_KEY as string | undefined) || 'ddulacell@gmail.com'

/**
 * AES-256으로 문자열 암호화 (구형 메시지용)
 * @param plaintext 암호화할 평문
 * @param key 암호화 키 (생략 시 AES_MASTER_KEY 사용)
 */
export function encrypt(plaintext: string, key?: string): string | null {
  const k = key ?? MASTER_KEY
  if (!k) return null
  try {
    return CryptoJS.AES.encrypt(plaintext, k).toString()
  } catch {
    return null
  }
}

/**
 * AES-256으로 암호문 복호화 (구형 메시지 fallback용)
 * @param ciphertext Base64 형식 암호문
 * @param key 암호화 키 (생략 시 AES_MASTER_KEY 사용)
 */
export function decrypt(ciphertext: string, key?: string): string | null {
  const k = key ?? MASTER_KEY
  if (!k) return null
  try {
    const bytes = CryptoJS.AES.decrypt(ciphertext, k)
    const result = bytes.toString(CryptoJS.enc.Utf8)
    return result || null
  } catch {
    return null
  }
}

/**
 * 암호화 기능 사용 가능 여부 (마스터키가 설정되었는지)
 */
export function isEncryptionAvailable(): boolean {
  return !!MASTER_KEY
}

/**
 * 봉투 암호화: 내용은 DEK로, DEK는 마스터키(AES_MASTER_KEY)로 암호화
 * DEK는 매번 랜덤 생성되며 지정하지 않음
 */
export function encryptWithEnvelope(
  plaintext: string,
  masterKey?: string
): { encryptedContent: string; encryptedDek: string } | null {
  const mk = masterKey ?? MASTER_KEY
  if (!mk) return null
  try {
    const dek = CryptoJS.lib.WordArray.random(256 / 8)
    const dekBase64 = CryptoJS.enc.Base64.stringify(dek)
    const encryptedContent = CryptoJS.AES.encrypt(plaintext, dekBase64).toString()
    const encryptedDek = CryptoJS.AES.encrypt(dekBase64, mk).toString()
    return { encryptedContent, encryptedDek }
  } catch {
    return null
  }
}

/**
 * 바이너리(이미지) E2EE: Blob을 DEK로 AES-256 암호화, DEK는 마스터키로 암호화
 * @returns encryptedContent(암호화된 base64 문자열), encryptedDek
 */
export function encryptBinaryWithEnvelope(
  blob: Blob,
  masterKey?: string
): Promise<{ encryptedContent: string; encryptedDek: string } | null> {
  const mk = masterKey ?? MASTER_KEY
  if (!mk) return Promise.resolve(null)
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const base64 = (reader.result as string).split(',')[1] ?? (reader.result as string)
        const enc = encryptWithEnvelope(base64, mk)
        resolve(enc)
      } catch (e) {
        resolve(null)
      }
    }
    reader.onerror = () => resolve(null)
    reader.readAsDataURL(blob)
  })
}

/**
 * 봉투 복호화: 마스터키로 DEK 복호화 후 내용 복호화
 */
export function decryptWithEnvelope(
  encryptedContent: string,
  encryptedDek: string,
  masterKey?: string
): string | null {
  const mk = masterKey ?? MASTER_KEY
  if (!mk) return null
  try {
    const dekBase64 = CryptoJS.AES.decrypt(encryptedDek, mk).toString(CryptoJS.enc.Utf8)
    if (!dekBase64) return null
    const bytes = CryptoJS.AES.decrypt(encryptedContent, dekBase64)
    const result = bytes.toString(CryptoJS.enc.Utf8)
    if (!result) return null
    return result
  } catch {
    return null
  }
}
