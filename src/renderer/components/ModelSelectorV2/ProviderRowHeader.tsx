import { Badge, Text } from '@mantine/core'
import { IconChevronDown } from '@tabler/icons-react'
import clsx from 'clsx'
import { useTranslation } from 'react-i18next'
import { ScalableIcon } from '../common/ScalableIcon'
import ProviderIcon from '../icons/ProviderIcon'
import { MODEL_SELECTOR_STICKY_BAR_CLASS } from './constants'

export function ProviderRowHeader({
  provider,
  modelCount,
  collapsed,
  variant = 'generic',
  onToggle,
}: {
  provider: { id: string; name: string; isCustom?: boolean; isLocal?: boolean }
  modelCount: number
  collapsed: boolean
  variant?: 'chatbox' | 'generic'
  onToggle: () => void
}) {
  const { t } = useTranslation()
  const isChatbox = variant === 'chatbox'
  return (
    <button
      type="button"
      onClick={onToggle}
      className={clsx(
        'w-full flex items-center gap-2 border-0 border-b border-solid text-chatbox-tint-primary cursor-pointer transition-colors focus:outline-none focus-visible:outline-none',
        isChatbox
          ? ['sticky top-0 z-20 h-11 pl-4 pr-2.5 border-chatbox-border-primary', MODEL_SELECTOR_STICKY_BAR_CLASS]
          : 'h-10 px-2.5 border-chatbox-border-primary bg-transparent hover:bg-chatbox-background-secondary-hover'
      )}
    >
      <ScalableIcon
        icon={IconChevronDown}
        size={15}
        className={clsx('transition-transform', collapsed && '-rotate-90')}
      />
      <span
        className={clsx(
          'flex items-center justify-center flex-shrink-0',
          isChatbox && 'h-6 w-6 rounded bg-chatbox-background-secondary'
        )}
      >
        <ProviderIcon provider={provider.id} size={isChatbox ? 19 : 18} />
      </span>
      <Text span fw={isChatbox ? 720 : 650} size="sm" lh={1.2} className="min-w-0 flex-1 text-left truncate">
        {provider.name}
        {provider.isLocal && (
          <Badge size="xs" variant="light" color="chatbox-brand" className="ml-1.5 align-middle">
            {t('LOCAL')}
          </Badge>
        )}
      </Text>
      <Text span size="xs" c="chatbox-tertiary" className={clsx(isChatbox && 'font-semibold')}>
        {modelCount}
      </Text>
    </button>
  )
}
