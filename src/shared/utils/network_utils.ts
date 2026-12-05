import { isLocalEndpoint } from './local-host'

/**
 * 检查 URL 是否指向本地主机
 * @param url 要检查的 URL
 * @returns 如果是本地主机则返回 true
 */
export function isLocalHost(url: string): boolean {
  return isLocalEndpoint(url)
}
