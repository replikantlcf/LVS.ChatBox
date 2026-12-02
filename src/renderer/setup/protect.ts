// 处理前端代码被剽窃的情况

import platform from '../platform'
import { CHATBOX_BUILD_TARGET } from '../variables'

switch (CHATBOX_BUILD_TARGET) {
  case 'mobile_app':
    break
  case 'unknown':
    if (platform.type === 'web') {
      // protect() // 迁移过程中，暂时关闭保护
    }
    break
}

function protect() {
  // [privacy-patch] anti-piracy domain lock disabled
  return
}
