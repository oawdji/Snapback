import { defineManifest } from '@crxjs/vite-plugin'

export default defineManifest({
  manifest_version: 3,
  default_locale: 'en',
  name: '__MSG_extName__',
  short_name: '__MSG_extShortName__',
  version: '0.1.0',
  description: '__MSG_extDescription__',
  action: {
    default_title: 'Snapback',
    default_popup: 'src/popup/index.html',
  },
  options_ui: {
    open_in_tab: true,
    page: 'src/viewer/index.html',
  },
  background: {
    service_worker: 'src/background/index.ts',
    type: 'module',
  },
  content_scripts: [
    {
      matches: ['<all_urls>'],
      js: ['src/content/index.ts'],
      run_at: 'document_idle',
    },
  ],
  permissions: ['storage', 'alarms'],
  commands: {
    'save-snapshot': {
      suggested_key: { default: 'Ctrl+Shift+S' },
      description: 'Save the current page as a snapshot',
    },
  },
  host_permissions: ['<all_urls>'],
  icons: {
    16: 'icons/icon-16.png',
    32: 'icons/icon-32.png',
    48: 'icons/icon-48.png',
    128: 'icons/icon-128.png',
  },
  browser_specific_settings: {
    gecko: {
      id: 'snapback@web-time-machine',
      strict_min_version: '121.0',
    },
  },
})
