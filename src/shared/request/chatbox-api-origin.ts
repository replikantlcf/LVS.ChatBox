const DEFAULT_CHATBOX_API_ORIGIN = 'http://localhost:8002'

export function getChatboxAPIOrigin(): string {
  return DEFAULT_CHATBOX_API_ORIGIN
}

export function setDynamicChatboxAPIOrigin(_origin: string): void {
  // [privacy-patch] dynamic origin override disabled for local use
}

/** True when an environment override pins the origin, so origin probing must not run. */
export function isChatboxAPIOriginOverridden(): boolean {
  return Boolean(process.env.USE_LOCAL_API || process.env.USE_BETA_API || process.env.USE_NEWDB_API)
}
