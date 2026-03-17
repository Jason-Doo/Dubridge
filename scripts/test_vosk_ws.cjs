#!/usr/bin/env node
/**
 * VOSK WebSocket 수신 테스트
 * 사용: node scripts/test_vosk_ws.js
 * - Python 서버(npm run vosk:server) 실행 후 실행
 * - 서버에서 오는 메시지가 수신되는지 확인
 */
const WebSocket = require('ws')

const url = process.argv[2] || 'ws://127.0.0.1:2700'
console.log('연결 시도:', url)

const ws = new WebSocket(url)
ws.on('open', () => {
  console.log('연결됨! config 전송...')
  ws.send(JSON.stringify({ config: { sample_rate: 16000 } }))
})
ws.on('message', (data) => {
  const str = typeof data === 'string' ? data : data.toString()
  console.log('수신:', str.slice(0, 120))
})
ws.on('error', (err) => console.error('오류:', err.message))
ws.on('close', (code, reason) => console.log('종료:', code, reason?.toString()))
