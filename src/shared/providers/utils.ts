import type { ModelInterface } from '../models/types'
import { ModelProviderType, type ProviderModelInfo, type ProviderSettings } from '../types'
import type { ModelDependencies } from '../types/adapters'
import CustomClaude from './definitions/models/custom-claude'
import CustomGemini from './definitions/models/custom-gemini'
import CustomOpenAI from './definitions/models/custom-openai'
import CustomOpenAIResponses from './definitions/models/custom-openai-responses'
import type { CreateModelConfig } from './types'

/**
 * Resolve the ordered, de-duplicated list of endpoints to try for a model call:
 * the per-model override first, then the provider's primary apiHost, then any
 * configured fallbacks. Empty/blank entries are dropped.
 */
export function resolveModelEndpoints(
  model: Pick<ProviderModelInfo, 'apiHost'> | undefined,
  providerSetting: Pick<ProviderSettings, 'apiHost' | 'fallbackApiHosts'> | undefined
): string[] {
  const candidates = [
    model?.apiHost,
    providerSetting?.apiHost,
    ...(providerSetting?.fallbackApiHosts ?? []),
  ]
  const seen = new Set<string>()
  const result: string[] = []
  for (const candidate of candidates) {
    const host = (candidate ?? '').trim()
    if (!host) continue
    const key = host.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(host)
  }
  return result
}

export function createCustomProviderModel(
  config: CreateModelConfig,
  customProviderType: ModelProviderType | undefined,
  dependencies: ModelDependencies
): ModelInterface {
  const { settings, providerSetting, formattedApiHost, formattedApiPath, model } = config
  // Resolve the active endpoint at config level: per-model override first, then the
  // provider's primary host, then any configured fallbacks. The transport is untouched.
  const endpoints = resolveModelEndpoints(model, providerSetting)
  const apiHost = endpoints[0] ?? formattedApiHost

  switch (customProviderType) {
    case ModelProviderType.Claude:
      return new CustomClaude(
        {
          apiKey: config.effectiveApiKey,
          apiHost,
          model,
          temperature: settings.temperature,
          topP: settings.topP,
          maxOutputTokens: settings.maxTokens,
          stream: settings.stream,
          useProxy: providerSetting.useProxy,
        },
        dependencies
      )
    case ModelProviderType.Gemini:
      return new CustomGemini(
        {
          apiKey: config.effectiveApiKey,
          apiHost,
          model,
          temperature: settings.temperature,
          topP: settings.topP,
          maxOutputTokens: settings.maxTokens,
          stream: settings.stream,
          useProxy: providerSetting.useProxy,
        },
        dependencies
      )
    case ModelProviderType.OpenAIResponses:
      return new CustomOpenAIResponses(
        {
          apiKey: config.effectiveApiKey,
          apiHost,
          apiPath: formattedApiPath,
          model,
          temperature: settings.temperature,
          topP: settings.topP,
          maxOutputTokens: settings.maxTokens,
          stream: settings.stream,
          useProxy: providerSetting.useProxy,
        },
        dependencies
      )
    case ModelProviderType.OpenAI:
    default:
      return new CustomOpenAI(
        {
          apiKey: config.effectiveApiKey,
          apiHost,
          apiPath: formattedApiPath,
          model,
          temperature: settings.temperature,
          topP: settings.topP,
          maxOutputTokens: settings.maxTokens,
          stream: settings.stream,
          useProxy: providerSetting.useProxy,
        },
        dependencies
      )
  }
}
