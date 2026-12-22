// @env browser

import { createFeatureManager } from './core/feature'
import { imageLightboxFeature } from './features/image-lightbox'
import { lastReadFeature } from './features/last-read'
import { notificationsFeature } from './features/notifications'

const manager = createFeatureManager([
  imageLightboxFeature,
  notificationsFeature,
  lastReadFeature,
])

manager.start()
