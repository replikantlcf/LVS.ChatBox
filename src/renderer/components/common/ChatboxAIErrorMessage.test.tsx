// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, beforeEach, expect, it, vi } from 'vitest'
import en from '../../../../packages/chatbox-i18n/src/locales/en/translation.json'

const mocks = vi.hoisted(() => ({
  loggedIn: false,
  manualLicense: false,
  navigateToSettings: vi.fn(),
}))

vi.mock('@/stores/authInfoStore', () => ({
  useAuthInfoStore: (selector: (state: { accessToken: string | null; refreshToken: string | null }) => boolean) =>
    selector({
      accessToken: mocks.loggedIn ? 'access' : null,
      refreshToken: mocks.loggedIn ? 'refresh' : null,
    }),
}))
vi.mock('@/stores/settingsStore', () => ({
  useSettingsStore: (selector: (state: { licenseActivationMethod?: 'manual' }) => boolean) =>
    selector({ licenseActivationMethod: mocks.manualLicense ? 'manual' : undefined }),
}))
vi.mock('@/modals/settings-navigation', () => ({ navigateToSettings: mocks.navigateToSettings }))

import { ChatboxAIErrorMessage } from './ChatboxAIErrorMessage'

const i18n = i18next.createInstance()

beforeAll(async () => {
  await i18n.init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } })
})

beforeEach(() => {
  mocks.loggedIn = false
  mocks.manualLicense = false
  mocks.navigateToSettings.mockClear()
})

function show(errorCode: number) {
  return render(
    <I18nextProvider i18n={i18n}>
      <ChatboxAIErrorMessage errorCode={errorCode} />
    </I18nextProvider>
  )
}

it('shows a plain plan restriction message without upgrade links for error 20001', () => {
  show(20001)
  expect(screen.getByText(/does not support the/)).toBeTruthy()
  expect(screen.queryByRole('button')).toBeNull()
})

it.each([20003, 20004])('shows the license key action for signed-out error %s', (errorCode) => {
  show(errorCode)
  fireEvent.click(screen.getByRole('button', { name: 'click here to open Settings' }))
  expect(mocks.navigateToSettings).toHaveBeenCalledWith('provider/chatbox-ai?view=licenseKey')
})

it('opens the Chatbox AI license input for a signed-in manual license error', () => {
  mocks.loggedIn = true
  mocks.manualLicense = true
  show(20004)
  expect(screen.getByText('LVS.ChatBox AI license not found')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Re-enter license key' }))
  expect(mocks.navigateToSettings).toHaveBeenCalledWith('provider/chatbox-ai?view=licenseKey')
})

it('offers the license key action for a signed-out manual license error', () => {
  mocks.manualLicense = true
  show(20004)
  fireEvent.click(screen.getByRole('button', { name: 'click here to open Settings' }))
  expect(mocks.navigateToSettings).toHaveBeenCalledWith('provider/chatbox-ai?view=licenseKey')
})

it.each([20048, 20050])('sends DeepSeek key error %s to the DeepSeek model provider settings', (errorCode) => {
  show(errorCode)
  fireEvent.click(screen.getByRole('button', { name: 'add it in the DeepSeek model provider settings' }))
  expect(mocks.navigateToSettings).toHaveBeenCalledWith('/provider/deepseek')
})

it.each([
  [20048, 'search provider', '/web-search'],
  [20050, 'document parser', '/document-parser'],
])('still offers the feature settings for DeepSeek key error %s', (errorCode, name, path) => {
  show(errorCode)
  fireEvent.click(screen.getByRole('button', { name }))
  expect(mocks.navigateToSettings).toHaveBeenCalledWith(path)
})
