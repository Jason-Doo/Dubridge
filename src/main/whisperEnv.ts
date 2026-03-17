/** Whisper ONNX 스레드 수 - 모든 import 전에 실행되어야 함 */
if (typeof process !== 'undefined' && process.env && process.env.OMP_NUM_THREADS === undefined) {
  process.env.OMP_NUM_THREADS = '2'
}
