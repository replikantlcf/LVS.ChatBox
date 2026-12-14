import { CHATBOX_AI_PARSER_LICENSE_KEY_REQUIRED_ERROR } from '@shared/file-parse-errors'
import { describe, expect, test } from 'vitest'
import { getChatboxAIParserAccountError, getChatboxAIParserAccountErrorLabel, getFileParseErrorI18nKey } from './file-parse-error'

describe('getFileParseErrorI18nKey', () => {
  test('offers a parser alternative without sign-in upsell', () => {
    const key = getFileParseErrorI18nKey(CHATBOX_AI_PARSER_LICENSE_KEY_REQUIRED_ERROR)
    expect(key).toContain('<OpenDocumentParserSettingButton>document parser</OpenDocumentParserSettingButton>')
    expect(key).not.toContain('Sign in')
  })

  test('uses the registered error key for other file parsing failures', () => {
    expect(getFileParseErrorI18nKey('chatbox_ai_parser_failed')).toBe(
      'Chatbox AI document parsing failed. Please try again later.'
    )
  })
})

describe('getChatboxAIParserAccountError', () => {
  test.each([
    ['token_quota_exhausted', 'points-exhausted', 'Not enough points'],
    ['free_token_quota_exhausted', 'free-points-exhausted', 'Not enough points'],
    ['token_quota_exhausted_free', 'free-points-exhausted', 'Not enough points'],
    ['expired_license', 'plan-expired', 'License expired'],
    ['license_downgraded', 'plan-expired', 'License expired'],
  ])('classifies %s', (errorCode, accountError, label) => {
    expect(getChatboxAIParserAccountError(errorCode)).toBe(accountError)
    expect(getChatboxAIParserAccountErrorLabel(errorCode, (key) => key)).toBe(label)
  })

  test.each(['chatbox_ai_parser_failed', 'constructor', undefined])('ignores %s', (errorCode) => {
    expect(getChatboxAIParserAccountError(errorCode)).toBeUndefined()
    expect(getChatboxAIParserAccountErrorLabel(errorCode, (key) => key)).toBeUndefined()
  })
})
