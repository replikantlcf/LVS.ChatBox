/** Fixed local origin for the Chatbox API in the local-first build. */
export const LOCAL_API_ORIGIN = 'http://localhost:8002'

export function getChatboxAPIOrigin(): string {
  return LOCAL_API_ORIGIN
}
