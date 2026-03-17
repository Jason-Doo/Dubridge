/**
 * 공휴일 API 호출 (Electron IPC로 CORS 우회)
 */
export interface HolidayItem {
  date: number
  name: string
}

export interface HolidaysResponse {
  success: boolean
  message: string
  data: HolidayItem[]
}

export async function fetchHolidays(year: string, year2?: string): Promise<HolidaysResponse> {
  if (
    year.length !== 4 ||
    (year2 && year2.length !== 4) ||
    !/^\d+$/.test(year) ||
    (year2 && !/^\d+$/.test(year2))
  ) {
    return { success: false, message: 'Please enter the year correctly.', data: [] }
  }
  if (year < '2004' || (year2 && year2 < '2004')) {
    return {
      success: false,
      message: 'Invalid input range. We provides data from 2004 onwards.',
      data: []
    }
  }
  try {
    if (window.electronAPI?.fetchHolidays) {
      return window.electronAPI.fetchHolidays(year, year2)
    }
    const response = await fetch('https://scheduler-getholidaydate-lkny2xhv4a-du.a.run.app', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ year, year2 })
    })
    if (!response.ok) {
      return { success: false, message: 'Failed to fetch holiday data', data: [] }
    }
    const result = await response.json()
    return { success: true, message: 'Success', data: result.data ?? [] }
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Unknown error',
      data: []
    }
  }
}
