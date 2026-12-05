export type Target = 'chrome' | 'firefox';

export interface ManifestInput {
  version: string;
  description: string;
  domains: readonly string[];
}

export interface BlockRule {
  id: number;
  priority: number;
  action: { type: 'block' };
  condition: { requestDomains: string[]; resourceTypes?: string[] };
}

export const ICON_SIZES = [16, 32, 48, 128] as const;
export const BLOCK_RULESET_ID = 'block-fake-domains';
export const BLOCK_RULES_PATH = 'rules/fake-domains.json';
// Firefox requires an email-shaped add-on ID; it identifies the extension and is never contacted.
const GECKO_ID = 'motix@fuckthewindow';

/** Both browser manifests come from this one function, so they cannot drift apart. */
export function buildManifest(target: Target, { version, description, domains }: ManifestInput): Record<string, unknown> {
  // One pattern per root covers http, https, the root itself and its subdomains.
  const matches = domains.map((domain) => `*://*.${domain}/*`);
  const icons = Object.fromEntries(ICON_SIZES.map((size) => [size, `icons/icon-${size}.png`]));
  return {
    manifest_version: 3,
    name: 'Motix',
    version,
    description,
    author: 'FuckTheWindow & Mathr81',
    icons,
    permissions: ['storage', 'activeTab', 'declarativeNetRequest'],
    action: { default_title: 'Motix', default_popup: 'popup.html', default_icon: icons },
    content_scripts: [{ matches, css: ['adapter.css'], js: ['content.js'], run_at: 'document_start' }],
    // The editor is embedded as an iframe on Movix's /themes path.
    web_accessible_resources: [{ resources: ['themes.html', 'assets/*', 'logos/*'], matches }],
    // Written to BLOCK_RULES_PATH at build time from the directory's fake_domains list; see buildBlockRules.
    declarative_net_request: { rule_resources: [{ id: BLOCK_RULESET_ID, enabled: true, path: BLOCK_RULES_PATH }] },
    ...(target === 'firefox' && {
      browser_specific_settings: {
        gecko: { id: GECKO_ID, strict_min_version: '128.0', data_collection_permissions: { required: ['none'] } },
      },
    }),
  };
}

/**
 * Static rules that stop every request to a lookalike before it leaves the browser.
 *
 * `requestDomains` matches the hostname and its subdomains. Omitting `resourceTypes` matches every
 * type except `main_frame` (same default in Chrome and Firefox), so the first rule covers scripts,
 * images, XHR, websockets and the rest, and the second covers the page itself: opening a lookalike
 * never reaches its server either. Block rules need no host permissions, only the
 * `declarativeNetRequest` permission, and the list is read once at build time.
 */
export function buildBlockRules(blockedDomains: readonly string[]): BlockRule[] {
  const requestDomains = [...blockedDomains];
  return [
    { id: 1, priority: 1, action: { type: 'block' }, condition: { requestDomains } },
    { id: 2, priority: 1, action: { type: 'block' }, condition: { requestDomains, resourceTypes: ['main_frame'] } },
  ];
}
