import { createClient, SupabaseClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

let supabase: SupabaseClient | null = null

export function getSupabase(): SupabaseClient {
  if (!supabase) {
    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error('Supabase URL 또는 Anon Key가 .env에 설정되지 않았습니다.')
    }
    supabase = createClient(supabaseUrl, supabaseAnonKey)
  }
  return supabase
}

/**
 * 테이블에서 데이터 조회 예시
 * 사용: const { data, error } = await fetchFromTable<YourType>('your_table')
 */
export async function fetchFromTable<T = Record<string, unknown>>(
  tableName: string,
  columns = '*'
) {
  const client = getSupabase()
  const { data, error } = await client.from(tableName).select(columns)
  return { data: data as T[] | null, error }
}
