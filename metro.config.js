const fs = require('node:fs');
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

const localAuthPath = path.join(__dirname, 'scripts', 'local_auth_server.js');
let cachedMtimeMs = 0;
let activeApiMiddleware = null;

function getApiMiddleware() {
  try {
    const stat = fs.statSync(localAuthPath);
    if (!activeApiMiddleware || stat.mtimeMs !== cachedMtimeMs) {
      delete require.cache[require.resolve('./scripts/local_auth_server')];
      const { createApiMiddleware } = require('./scripts/local_auth_server');
      activeApiMiddleware = createApiMiddleware();
      cachedMtimeMs = stat.mtimeMs;
    }
  } catch {
    if (!activeApiMiddleware) {
      const { createApiMiddleware } = require('./scripts/local_auth_server');
      activeApiMiddleware = createApiMiddleware();
    }
  }
  return activeApiMiddleware;
}

// Khởi tạo ngay lúc bật Metro để in trạng thái đồng bộ MYBAE Auth
getApiMiddleware();

const previousEnhanceMiddleware = config.server?.enhanceMiddleware;

config.server = {
  ...config.server,
  enhanceMiddleware: (metroMiddleware, metroServer) => {
    const baseMiddleware = previousEnhanceMiddleware
      ? previousEnhanceMiddleware(metroMiddleware, metroServer)
      : metroMiddleware;

    return (req, res, next) => {
      if (req.url && (req.url === '/api' || req.url.startsWith('/api/'))) {
        return getApiMiddleware()(req, res, next);
      }
      return baseMiddleware(req, res, next);
    };
  },
};

module.exports = config;
