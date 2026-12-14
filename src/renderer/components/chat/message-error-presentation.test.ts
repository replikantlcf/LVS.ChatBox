import { MESSAGE_ERROR_CODES } from '@shared/models/errors'
import type { Message } from '@shared/types'
import { describe, expect, it } from 'vitest'
import { resolveMessageErrorPresentation } from './message-error-presentation'

function message(overrides: Partial<Message>): Message {
  return {
    id: 'assistant-error',
    role: 'assistant',
    contentParts: [],
    error: 'request failed',
    ...overrides,
  } as Message
}

describe('resolveMessageErrorPresentation', () => {
  it.each([20003, 20004])('routes Chatbox AI license error %s to account guidance', (errorCode) => {
    expect(resolveMessageErrorPresentation(message({ errorCode }))).toMatchObject({
      kind: 'known-chatbox-api',
      errorCode,
    })
  })

  it('resolves normalized generic error variants before rendering', () => {
    expect(
      resolveMessageErrorPresentation(
        message({ error: 'provider failed', errorCode: 10001, errorExtra: { httpStatusCode: 429 } })
      )
    ).toMatchObject({ kind: 'api', httpStatusCode: 429 })
    expect(
      resolveMessageErrorPresentation(
        message({ error: 'offline', errorCode: 10002, aiProvider: 'custom-provider', errorExtra: { host: 'api.test' } })
      )
    ).toMatchObject({ kind: 'network', host: 'api.test', providerId: 'custom-provider' })
    expect(resolveMessageErrorPresentation(message({ error: 'OCR failed', errorCode: 10006 }))).toMatchObject({
      kind: 'ocr-failed',
    })
  })

  it('maps a removed provider to the provider-missing presentation', () => {
    const presentation = resolveMessageErrorPresentation(
      message({ errorCode: MESSAGE_ERROR_CODES.MODEL_PROVIDER_NOT_FOUND })
    )

    expect(presentation.kind).toBe('provider-missing')
  })

  it('keeps unrelated failures in the unknown presentation', () => {
    const presentation = resolveMessageErrorPresentation(message({ errorCode: 99999 }))

    expect(presentation.kind).toBe('unknown')
  })
})
