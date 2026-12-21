const {
  withAndroidManifest,
  withDangerousMod,
  withInfoPlist,
} = require('expo/config-plugins');
const fs = require('node:fs/promises');
const path = require('node:path');

/**
 * 只为明确列出的后端主机放开明文 HTTP，其余主机保持系统默认的禁止策略。
 * 主机来自 EXPO_PUBLIC_API_URL（构建常量），所以将来换成已备案的
 * https 域名时，这个插件会自动变成"无例外"，不需要改原生代码。
 */
const EXTRA_HOSTS = String(process.env.EXPO_PUBLIC_CLEARTEXT_HOSTS ?? '')
  .split(',')
  .map((host) => host.trim())
  .filter(Boolean);

function hostsFromConfig() {
  const url = String(process.env.EXPO_PUBLIC_API_URL ?? '');
  const match = /^[a-z][a-z0-9+.-]*:\/\/([^/:?#]+)/i.exec(url);
  const hosts = new Set(EXTRA_HOSTS);
  if (match) hosts.add(match[1]);
  // 本地联调必须允许回环与模拟器网关，否则真机/模拟器都连不上开发服务。
  for (const local of ['127.0.0.1', 'localhost', '10.0.2.2']) hosts.add(local);
  return [...hosts];
}

function isPlainHttp() {
  return /^http:\/\//i.test(String(process.env.EXPO_PUBLIC_API_URL ?? ''));
}

module.exports = function withApiNetwork(config) {
  const hosts = hostsFromConfig();

  config = withInfoPlist(config, (cfg) => {
    const ats = (cfg.modResults.NSAppTransportSecurity ??= {});
    ats.NSAllowsArbitraryLoads = false;
    ats.NSAllowsLocalNetworking = true;
    const domains = (ats.NSExceptionDomains ??= {});
    for (const host of hosts) {
      domains[host] = {
        NSExceptionAllowsInsecureHTTPLoads: true,
        NSIncludesSubdomains: false,
      };
    }
    return cfg;
  });

  config = withAndroidManifest(config, (cfg) => {
    const application = cfg.modResults.manifest.application[0].$;
    application['android:networkSecurityConfig'] = '@xml/api_network_security_config';
    if (isPlainHttp()) application['android:usesCleartextTraffic'] = 'true';
    return cfg;
  });

  return withDangerousMod(config, [
    'android',
    async (cfg) => {
      const directory = path.join(
        cfg.modRequest.platformProjectRoot,
        'app/src/main/res/xml',
      );
      await fs.mkdir(directory, { recursive: true });
      const domains = hosts.map((host) => `    <domain includeSubdomains="false">${host}</domain>`).join('\n');
      await fs.writeFile(
        path.join(directory, 'api_network_security_config.xml'),
        `<?xml version="1.0" encoding="utf-8"?>
<!-- 由 plugins/with-api-network.cjs 生成，请勿手工编辑。 -->
<network-security-config>
  <base-config cleartextTrafficPermitted="false" />
  <domain-config cleartextTrafficPermitted="true">
${domains}
  </domain-config>
</network-security-config>
`,
      );
      return cfg;
    },
  ]);
};
