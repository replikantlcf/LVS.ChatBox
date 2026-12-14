import { ChatboxAIAPIError, MESSAGE_ERROR_CODES } from '@shared/models/errors'
import type { Message } from '@shared/types'

type MessageErrorDetails = {
  errorMessage: string
  requestId?: string
}

export type MessageErrorPresentation = MessageErrorDetails &
  (
    | { kind: 'context-limit' }
    | { kind: 'ocr-failed'; provider: string }
    | { kind: 'api'; providerId?: string; httpStatusCode?: number }
    | { kind: 'network'; host: string; providerId?: string }
    | { kind: 'paint-not-supported'; providerId?: string }
    | { kind: 'provider-missing' }
    | { kind: 'known-chatbox-api'; errorCode: number }
    | { kind: 'unknown' }
  )

function isHtmlContent(text: string): boolean {
  const trimmed = text.trimStart().toLowerCase()
  return trimmed.startsWith('<!doctype') || trimmed.startsWith('<html')
}

function resolveErrorMessage(msg: Message): string {
  if (!msg.errorExtra?.responseBody) return msg.error || ''

  const body = String(msg.errorExtra.responseBody)
  if (isHtmlContent(body)) {
    return msg.error || 'The server returned an error page. Please try again later.'
  }
  try {
    return JSON.stringify(JSON.parse(body), null, 2)
  } catch {
    return body
  }
}

function resolveRequestId(msg: Message): string | undefined {
  const requestId = msg.errorExtra?.requestId
  if (typeof requestId !== 'string' || requestId.length === 0) return undefined

  const uniqueRequestIds = [
    ...new Set(
      requestId
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean)
    ),
  ]
  return uniqueRequestIds.length > 0 ? uniqueRequestIds.join(', ') : undefined
}

function resolveHttpStatusCode(msg: Message): number | undefined {
  const extraCode = msg.errorExtra?.httpStatusCode
  if (typeof extraCode === 'number' && extraCode >= 400) return extraCode

  const match = msg.error?.match(/Status Code (\d{3})/)
  return match ? Number.parseInt(match[1], 10) : undefined
}

function isContextLengthError(errorText: string | null | undefined): boolean {
  if (!errorText) return false
  const text = errorText.toLowerCase()
  return (
    text.includes('context_length_exceeded') ||
    text.includes('prompt is too long') ||
    text.includes('maximum context length') ||
    text.includes('input token limit') ||
    (text.includes('token') && text.includes('exceed') && text.includes('limit')) ||
    (text.includes('exceed') && text.includes('max_prompt_tokens'))
  )
}

export function resolveMessageErrorPresentation(msg: Message): MessageErrorPresentation {
  const details = {
    errorMessage: resolveErrorMessage(msg),
    requestId: resolveRequestId(msg),
  }

  if (isContextLengthError(msg.error) || isContextLengthError(details.errorMessage)) {
    return { ...details, kind: 'context-limit' }
  }
  if (msg.errorCode === MESSAGE_ERROR_CODES.OCR_FAILED || msg.error?.startsWith('OCR Error')) {
    const provider = msg.errorExtra?.aiProvider
    return { ...details, kind: 'ocr-failed', provider: typeof provider === 'string' ? provider : 'AI Provider' }
  }
  if (msg.errorCode === 10001 || msg.error?.startsWith('API Error')) {
    return {
      ...details,
      kind: 'api',
      providerId: msg.aiProvider,
      httpStatusCode: resolveHttpStatusCode(msg),
    }
  }
  if (msg.errorCode === 10002 || msg.error?.startsWith('Network Error')) {
    const host = msg.errorExtra?.host
    return {
      ...details,
      kind: 'network',
      host: typeof host === 'string' ? host : 'AI Provider',
      providerId: msg.aiProvider,
    }
  }
  if (msg.errorCode === 10003) {
    return { ...details, kind: 'paint-not-supported', providerId: msg.aiProvider }
  }
  if (msg.errorCode === MESSAGE_ERROR_CODES.MODEL_PROVIDER_NOT_FOUND) {
    return { ...details, kind: 'provider-missing' }
  }
  if (msg.errorCode && ChatboxAIAPIError.getDetail(msg.errorCode)) {
    return { ...details, kind: 'known-chatbox-api', errorCode: msg.errorCode }
  }
  return { ...details, kind: 'unknown' }
}
