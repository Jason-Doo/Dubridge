import { getSupabase } from './supabase'
import { encryptBinaryWithEnvelope, encrypt, decrypt } from './crypto'
const STORAGE_BUCKET = 'PersonalData'
const DEFAULT_WORKER_ID = 'e22e29b5-2eb7-4242-926f-b6733b216f8d'

function getUserId(): string {
  return (import.meta.env.VITE_USER_ID as string) || 'a4ff5a42-3805-4ba9-9176-73b2900bc76e'
}

function getWorkerId(): string {
  return (import.meta.env.VITE_WORKER_ID as string) || DEFAULT_WORKER_ID
}

function generateUuid(): string {
  return crypto.randomUUID()
}

/** Signed URL 유효기간 (초): 1년 */
const SIGNED_URL_EXPIRES_IN = 60 * 60 * 24 * 365

/**
 * 파일(Blob)을 E2EE 암호화 후 Supabase Storage에 업로드
 * Private 버킷: createSignedUrl 사용. Public 버킷이라면 getPublicUrl로 대체 가능.
 * @returns storageUrl(signed URL), encryptedDek
 */
export async function uploadEncryptedFile(
  blob: Blob
): Promise<{ storageUrl: string; encryptedDek: string } | null> {
  const enc = await encryptBinaryWithEnvelope(blob)
  if (!enc) return null

  const client = getSupabase()
  const path = `assets/${generateUuid()}.enc`

  const fileBlob = new Blob([enc.encryptedContent], { type: 'application/octet-stream' })
  const { data, error } = await client.storage.from(STORAGE_BUCKET).upload(path, fileBlob, {
    contentType: 'application/octet-stream',
    upsert: false,
  })

  if (error) {
    return null
  }

  const { data: signedData, error: signedError } = await client.storage
    .from(STORAGE_BUCKET)
    .createSignedUrl(data.path, SIGNED_URL_EXPIRES_IN)

  if (signedError || !signedData?.signedUrl) {
    return null
  }

  return { storageUrl: signedData.signedUrl, encryptedDek: enc.encryptedDek }
}

/** @deprecated Use uploadEncryptedFile */
export const uploadEncryptedImage = uploadEncryptedFile

export type AssetType = 'screenshot' | 'pdf' | 'csv' | 'json' | 'image' | 'audio'

export function getAssetTypeFromFile(file: File | Blob): AssetType {
  if (file instanceof File) {
    const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
    const type = file.type.toLowerCase()
    if (type.startsWith('image/')) return 'image'
    if (type.startsWith('audio/') || ['wav', 'mp3', 'ogg', 'webm', 'm4a'].includes(ext)) return 'audio'
    if (ext === 'pdf' || type.includes('pdf')) return 'pdf'
    if (ext === 'csv' || type.includes('csv')) return 'csv'
    if (ext === 'json' || type.includes('json')) return 'json'
  } else {
    const blob = file as Blob & { type?: string; name?: string }
    if (blob.type?.startsWith?.('image/')) return 'image'
    if (blob.type?.startsWith?.('audio/')) return 'audio'
    const name = blob.name ?? ''
    if (['.wav', '.mp3', '.ogg', '.webm', '.m4a'].some((e) => name.toLowerCase().endsWith(e))) return 'audio'
  }
  return 'screenshot'
}

export interface InsertMessageAssetParams {
  messageId: string
  assetType: AssetType
  storageUrl: string
  encryptedDek: string
  filename: string
  isSecurity?: boolean
}

/**
 * messages_assets 테이블에 레코드 삽입
 */
export async function insertMessageAsset(
  params: InsertMessageAssetParams
): Promise<{ id: string } | null> {
  const dekBase64 = decrypt(params.encryptedDek)
  if (!dekBase64) {
    return null
  }
  const encFilename = encrypt(params.filename, dekBase64)
  if (!encFilename) {
    return null
  }
  const client = getSupabase()
  const row = {
    message_id: params.messageId,
    asset_type: params.assetType,
    storage_url: params.storageUrl,
    encrypted_dek: params.encryptedDek,
    encrypted_filename: encFilename,
    user_id: getUserId(),
    worker_id: getWorkerId(),
    is_security: params.isSecurity ?? true,
  }

  const { data, error } = await client.from('messages_assets').insert(row).select('id').single()

  if (error) {
    return null
  }
  return data as { id: string }
}

/** 캡처·녹음 등 프로그램/업무 연동 파일용 테이블 */
const PROGRAMS_TASKS_FILES_TABLE = 'programs_tasks_files'

export interface InsertProgramTaskFileParams {
  assetType: AssetType
  storageUrl: string
  encryptedDek: string
  filename: string
  isSecurity?: boolean
}

/**
 * programs_tasks_files 테이블에 레코드 삽입 (캡처 이미지·음성 녹음 업로드 후 스토리지 URL 기록)
 */
export async function insertProgramTaskFile(
  params: InsertProgramTaskFileParams
): Promise<{ id: string } | null> {
  const dekBase64 = decrypt(params.encryptedDek)
  if (!dekBase64) {
    return null
  }
  const encFilename = encrypt(params.filename, dekBase64)
  if (!encFilename) {
    return null
  }
  const client = getSupabase()
  const row: Record<string, unknown> = {
    asset_type: params.assetType,
    storage_url: params.storageUrl,
    encrypted_dek: params.encryptedDek,
    encrypted_filename: encFilename,
    user_id: getUserId(),
    worker_id: getWorkerId(),
    is_security: params.isSecurity ?? true,
  }
  // undefined 제거 (Supabase 400 방지)
  const cleanRow = Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined))

  const { data, error } = await client.from(PROGRAMS_TASKS_FILES_TABLE).insert(cleanRow).select('id').single()

  if (error) {
    console.error('[programs_tasks_files] insert failed:', error.code, error.message, error.details)
    return null
  }
  return data as { id: string }
}

export interface ProgramTaskFileInput {
  blob: Blob
  filename: string
}

/**
 * 시스템 명령 파일(캡처 이미지·음성 녹음)을 스토리지에 업로드하고 programs_tasks_files에 등록.
 * 단일·여러 파일 모두 지원. assetType은 파일(확장자·MIME)로 image/audio 등 자동 판단.
 * @returns 단일 입력 시 단일 결과, 배열 입력 시 결과 배열
 */
export async function uploadProgramTaskFile(
  files: ProgramTaskFileInput | ProgramTaskFileInput[]
): Promise<{ id: string } | null | ({ id: string } | null)[]> {
  const list = Array.isArray(files) ? files : [files]
  const results = await Promise.all(
    list.map(async ({ blob, filename }) => {
      const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' })
      const assetType = getAssetTypeFromFile(file)
      const uploadResult = await uploadEncryptedFile(blob)
      if (!uploadResult) return null
      return insertProgramTaskFile({
        assetType,
        storageUrl: uploadResult.storageUrl,
        encryptedDek: uploadResult.encryptedDek,
        filename,
        isSecurity: true,
      })
    })
  )
  return Array.isArray(files) ? results : results[0] ?? null
}
