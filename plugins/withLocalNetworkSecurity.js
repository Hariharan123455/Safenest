const fs = require('node:fs');
const path = require('node:path');
const {
  AndroidConfig,
  withAndroidManifest,
  withDangerousMod,
} = require('expo/config-plugins');

const NETWORK_SECURITY_CONFIG_XML = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false" />
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="false">10.0.2.2</domain>
    <domain includeSubdomains="false">localhost</domain>
    <domain includeSubdomains="false">127.0.0.1</domain>
  </domain-config>
</network-security-config>
`;

/**
 * Permits cleartext HTTP only for local dev/CI loopback hosts (10.0.2.2, localhost, 127.0.0.1)
 * while enforcing HTTPS for all external domains.
 */
function withLocalNetworkSecurity(config) {
  config = withAndroidManifest(config, (manifestConfig) => {
    const mainApp = AndroidConfig.Manifest.getMainApplicationOrThrow(
      manifestConfig.modResults
    );
    mainApp.$['android:networkSecurityConfig'] = '@xml/network_security_config';
    return manifestConfig;
  });

  return withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const resDir = await AndroidConfig.Paths.getResourceFolderAsync(
        modConfig.modRequest.projectRoot
      );
      const xmlDir = path.join(resDir, 'xml');
      fs.mkdirSync(xmlDir, { recursive: true });
      fs.writeFileSync(
        path.join(xmlDir, 'network_security_config.xml'),
        NETWORK_SECURITY_CONFIG_XML,
        'utf8'
      );
      return modConfig;
    },
  ]);
}

module.exports = withLocalNetworkSecurity;
