/* Catalog: security domains, vendor capability mapping, default price book.
 * ALL vendor mappings and prices are INDICATIVE PLACEHOLDERS from public product knowledge.
 * Verify against vendor documentation and replace the price book with your own before proposing. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CyberData = factory();
})(typeof self !== 'undefined' ? self : this, function () {

  // unit: sizing key used for quantity ('flat' = 1 platform/service)
  // price: placeholder annual unit price. base/per: migration effort days = base + per * qty (capped at 150)
  const DOMAINS = [
    { id: 'ngfw', name: 'Next-gen firewall (NGFW)', group: 'Network & access', unit: 'firewalls', unitLabel: 'per firewall / yr', price: 7500, base: 10, per: 2, wave: 2,
      hints: ['Palo Alto PA-Series', 'Fortinet FortiGate', 'Cisco Secure Firewall', 'Check Point', 'Juniper SRX', 'Sophos XGS'] },
    { id: 'sdwan', name: 'SD-WAN', group: 'Network & access', unit: 'sites', unitLabel: 'per site / yr', price: 2000, base: 10, per: 0.5, wave: 2,
      hints: ['Prisma SD-WAN', 'FortiGate SD-WAN', 'Cisco Catalyst SD-WAN', 'Meraki', 'VMware VeloCloud', 'Versa', 'Cato'] },
    { id: 'sse', name: 'SSE (SWG, ZTNA, CASB)', group: 'Network & access', unit: 'users', unitLabel: 'per user / yr', price: 110, base: 15, per: 0.02, wave: 2,
      hints: ['Prisma Access', 'Zscaler ZIA/ZPA', 'Netskope', 'Cisco Secure Access', 'FortiSASE', 'Cloudflare One'] },
    { id: 'waf', name: 'WAF, DDoS and API protection', group: 'Network & access', unit: 'apps', unitLabel: 'per public app / yr', price: 4000, base: 5, per: 1, wave: 2,
      hints: ['Cloudflare', 'Akamai', 'Imperva', 'F5', 'Azure WAF', 'FortiWeb'] },
    { id: 'edr', name: 'Endpoint protection (EDR / XDR)', group: 'Detection & response', unit: 'devices', unitLabel: 'per device / yr', price: 60, base: 8, per: 0.01, wave: 1,
      hints: ['CrowdStrike Falcon', 'SentinelOne', 'Defender for Endpoint', 'Cortex XDR', 'FortiEDR', 'Sophos', 'Trend Micro'] },
    { id: 'mdr', name: 'Managed detection and response (mDR)', group: 'Detection & response', unit: 'devices', unitLabel: 'per device / yr', price: 45, base: 5, per: 0.002, wave: 3,
      hints: ['Arctic Wolf', 'Red Canary', 'Defender Experts', 'Cortex MDR', 'Secureworks', 'Sophos MDR'] },
    { id: 'siem', name: 'SIEM', group: 'Detection & response', unit: 'logGB', unitLabel: 'per GB/day ingest / yr', price: 900, base: 20, per: 0.5, wave: 3,
      hints: ['Microsoft Sentinel', 'Splunk', 'Cortex XSIAM', 'FortiSIEM', 'IBM QRadar', 'Elastic', 'Google SecOps', 'Sumo Logic'] },
    { id: 'soar', name: 'SOAR (security automation)', group: 'Detection & response', unit: 'flat', unitLabel: 'per platform / yr', price: 30000, base: 15, per: 0, wave: 3,
      hints: ['Cortex XSOAR', 'Splunk SOAR', 'FortiSOAR', 'Sentinel playbooks', 'Tines', 'Torq'] },
    { id: 'soc', name: 'SOC (24x7 monitoring service)', group: 'Detection & response', unit: 'flat', unitLabel: 'per service / yr', price: 200000, base: 25, per: 0, wave: 3,
      hints: ['In-house SOC', 'MSSP SOC', 'FortiGuard SOCaaS', 'Unit 42', 'Arctic Wolf'] },
    { id: 'agentic_soc', name: 'Agentic SecOps (AI SOC analyst)', group: 'Detection & response', unit: 'flat', unitLabel: 'per platform / yr', price: 40000, base: 10, per: 0, wave: 4,
      hints: ['Security Copilot', 'Cortex AgentiX', 'Torq', 'Dropzone', 'Prophet Security'] },
    { id: 'ai_sec', name: 'AI and agent security', group: 'Detection & response', unit: 'flat', unitLabel: 'per platform / yr', price: 35000, base: 10, per: 0, wave: 4,
      hints: ['Prisma AIRS', 'Cisco AI Defense', 'Defender for AI', 'Lakera', 'Protect AI'] },
    { id: 'iam', name: 'Identity and access (IAM, MFA, PAM, ITDR)', group: 'Identity, data and cloud', unit: 'users', unitLabel: 'per user / yr', price: 45, base: 15, per: 0.01, wave: 1,
      hints: ['Entra ID', 'Okta', 'Cisco Duo', 'CyberArk', 'Ping', 'SailPoint'] },
    { id: 'email', name: 'Email security', group: 'Identity, data and cloud', unit: 'users', unitLabel: 'per user / yr', price: 30, base: 5, per: 0.005, wave: 1,
      hints: ['Proofpoint', 'Mimecast', 'Defender for Office 365', 'FortiMail', 'Cisco Secure Email', 'Abnormal'] },
    { id: 'dlp', name: 'Data protection (DLP)', group: 'Identity, data and cloud', unit: 'users', unitLabel: 'per user / yr', price: 35, base: 15, per: 0.01, wave: 2,
      hints: ['Microsoft Purview', 'Forcepoint', 'Netskope DLP', 'Symantec DLP', 'Zscaler DLP'] },
    { id: 'cloud', name: 'Cloud security (CNAPP, CSPM, CWPP)', group: 'Identity, data and cloud', unit: 'workloads', unitLabel: 'per workload / yr', price: 350, base: 10, per: 0.2, wave: 4,
      hints: ['Prisma Cloud', 'Wiz', 'Defender for Cloud', 'Orca', 'FortiCNAPP', 'Lacework'] },
    { id: 'vuln', name: 'Exposure and vulnerability management', group: 'Identity, data and cloud', unit: 'devices', unitLabel: 'per asset / yr', price: 14, base: 6, per: 0.002, wave: 1,
      hints: ['Tenable', 'Qualys', 'Rapid7', 'Defender Vulnerability Management', 'Cortex Xpanse'] },
    { id: 'ot', name: 'OT and IoT security', group: 'Identity, data and cloud', unit: 'otSites', unitLabel: 'per OT site / yr', price: 6000, base: 10, per: 2, wave: 4,
      hints: ['Claroty', 'Nozomi', 'Armis', 'Cisco Cyber Vision', 'Defender for IoT'] }
  ];

  const SIZING = [
    { key: 'users', label: 'Users' },
    { key: 'devices', label: 'Endpoints and servers' },
    { key: 'sites', label: 'Branch / office sites' },
    { key: 'firewalls', label: 'Firewalls (count of units or HA pairs)' },
    { key: 'logGB', label: 'Log ingest (GB per day)' },
    { key: 'workloads', label: 'Cloud workloads' },
    { key: 'apps', label: 'Public-facing apps' },
    { key: 'otSites', label: 'OT / industrial sites' }
  ];

  const WAVES = {
    1: 'Foundations and quick wins',
    2: 'Network, access and data',
    3: 'Detection and response',
    4: 'Cloud, AI and optimise'
  };

  const L = (level, product, note) => ({ level, product, note: note || '' });
  const N = (p, n) => L('native', p, n);
  const P = (p, n) => L('partial', p, n);
  const X = (n) => L('none', '', n || '');

  const VENDORS = [
    { id: 'paloalto', name: 'Palo Alto Networks', domains: {
      ngfw: N('PA-Series / VM-Series (PAN-OS)'), sdwan: N('Prisma SD-WAN'), sse: N('Prisma Access'),
      waf: P('Prisma Cloud WAAS', 'App-layer only; no stand-alone volumetric DDoS'),
      edr: N('Cortex XDR'), mdr: N('Cortex MDR'), siem: N('Cortex XSIAM'), soar: N('Cortex XSOAR'),
      soc: P('Unit 42 managed services / XSIAM-based partner SOC', 'Verify 24x7 scope'),
      agentic_soc: N('Cortex AgentiX', 'Verify availability and scope'), ai_sec: N('Prisma AIRS'),
      iam: P('Identity threat detection in Cortex', 'No native IdP or PAM'), email: X('Typically partner'),
      dlp: N('Enterprise DLP (with Prisma Access)'), cloud: N('Prisma Cloud / Cortex Cloud'),
      vuln: P('Cortex Xpanse (attack surface)', 'Not a full internal vuln scanner'), ot: N('Industrial OT Security') } },

    { id: 'fortinet', name: 'Fortinet', domains: {
      ngfw: N('FortiGate'), sdwan: N('FortiGate Secure SD-WAN'), sse: N('FortiSASE'),
      waf: N('FortiWeb / FortiDDoS'), edr: N('FortiEDR'), mdr: N('FortiGuard MDR Service'),
      siem: N('FortiSIEM'), soar: N('FortiSOAR'), soc: N('FortiGuard SOCaaS'),
      agentic_soc: P('FortiAI assistants', 'Assistive, not autonomous agents'),
      ai_sec: P('FortiAI-based controls', 'Limited AI/agent runtime security'),
      iam: P('FortiAuthenticator / FortiToken / FortiPAM', 'No full workforce IdP'), email: N('FortiMail'),
      dlp: P('FortiSASE DLP / FortiCASB', 'Lighter than dedicated DLP suites'), cloud: N('FortiCNAPP'),
      vuln: P('FortiRecon / FortiDAST', 'Verify internal scanning coverage'), ot: N('Fortinet OT Security Platform') } },

    { id: 'microsoft', name: 'Microsoft', domains: {
      ngfw: P('Azure Firewall Premium', 'Cloud-centric; not branch/datacentre NGFW parity'), sdwan: X('Partner SD-WAN needed'),
      sse: N('Entra Internet Access / Private Access + Defender for Cloud Apps'),
      waf: P('Azure WAF / Azure DDoS Protection', 'Azure-hosted apps only'),
      edr: N('Defender for Endpoint / Defender XDR'), mdr: N('Defender Experts for XDR'), siem: N('Microsoft Sentinel'),
      soar: N('Sentinel automation (playbooks)'), soc: P('Defender Experts for Hunting / partner SOC'),
      agentic_soc: N('Security Copilot agents'), ai_sec: N('Defender for AI services, Entra Agent ID, Purview for AI'),
      iam: N('Entra ID, ID Protection, PIM'), email: N('Defender for Office 365'), dlp: N('Microsoft Purview DLP'),
      cloud: N('Defender for Cloud (CNAPP)'), vuln: N('Defender Vulnerability Management / EASM'), ot: P('Defender for IoT') } },

    { id: 'cisco', name: 'Cisco', domains: {
      ngfw: N('Cisco Secure Firewall'), sdwan: N('Catalyst SD-WAN / Meraki SD-WAN'), sse: N('Cisco Secure Access'),
      waf: X('Typically partner'), edr: N('Cisco Secure Endpoint / Cisco XDR'),
      mdr: P('Cisco XDR with managed service', 'Verify scope and delivery model'),
      siem: N('Splunk Enterprise Security'), soar: N('Splunk SOAR'), soc: P('Partner or Splunk-based managed SOC'),
      agentic_soc: P('Splunk / Cisco AI assistants', 'Assistive'), ai_sec: N('Cisco AI Defense'),
      iam: P('Cisco Duo / ISE', 'MFA and network access; no full IdP/PAM'), email: N('Cisco Secure Email'),
      dlp: P('Secure Access DLP'), cloud: P('Cisco Multicloud Defense'), vuln: X('Typically partner (Tenable, Qualys)'),
      ot: N('Cisco Cyber Vision') } },

    { id: 'zscaler', name: 'Zscaler', domains: {
      ngfw: P('Zscaler Cloud Firewall', 'FWaaS; not a branch or datacentre NGFW'), sdwan: P('Zero Trust SD-WAN / Branch Connector'),
      sse: N('ZIA / ZPA / CASB'), waf: P('ZPA AppProtection', 'Inline app inspection only'),
      edr: X('Partner (e.g. CrowdStrike)'), mdr: P('Red Canary MDR', 'Verify integration status'),
      siem: X('Streams logs to partner SIEM'), soar: X(), soc: X(), agentic_soc: X(),
      ai_sec: P('Zscaler AI Guard', 'Verify scope'), iam: P('Identity posture / ITDR'), email: X(),
      dlp: N('Zscaler Data Protection'), cloud: P('Posture Control (CSPM / CIEM)'), vuln: P('Unified Vulnerability Management'),
      ot: P('Zero Trust for OT access') } },

    { id: 'netskope', name: 'Netskope', domains: {
      ngfw: X('No NGFW; FWaaS only in SSE'), sdwan: P('Netskope Borderless SD-WAN'), sse: N('Netskope One SSE'),
      waf: X(), edr: X(), mdr: X(), siem: X(), soar: X(), soc: X(), agentic_soc: X(),
      ai_sec: P('Netskope One AI security'), iam: X(), email: X(), dlp: N('Netskope One DLP'),
      cloud: P('Netskope CSPM / SSPM'), vuln: X(), ot: P('Device intelligence (IoT/OT discovery)') } }
  ];

  // Used to recognise the vendor of a product the user typed or Gemini detected.
  const VENDOR_KEYWORDS = {
    paloalto: ['palo alto', 'paloalto', 'pan-os', 'panos', 'prisma', 'cortex', 'panorama', 'xsoar', 'xsiam', 'unit 42', 'pa-'],
    fortinet: ['forti', 'fortinet'],
    microsoft: ['microsoft', 'defender', 'sentinel', 'entra', 'azure', 'purview', 'intune', 'security copilot'],
    cisco: ['cisco', 'meraki', 'duo', 'splunk', 'umbrella', 'viptela', 'talos', 'secure access', 'catalyst'],
    zscaler: ['zscaler', 'zia', 'zpa', 'red canary'],
    netskope: ['netskope'],
    crowdstrike: ['crowdstrike', 'falcon'], sentinelone: ['sentinelone', 'singularity'],
    checkpoint: ['check point', 'checkpoint', 'harmony', 'quantum'], sophos: ['sophos'], trendmicro: ['trend micro', 'trendmicro', 'vision one'],
    okta: ['okta'], proofpoint: ['proofpoint'], mimecast: ['mimecast'], tenable: ['tenable', 'nessus'], qualys: ['qualys'],
    rapid7: ['rapid7', 'insightidr', 'insightvm'], wiz: ['wiz'], cato: ['cato'], versa: ['versa'], vmware: ['vmware', 'velocloud', 'vmware sd-wan'],
    juniper: ['juniper', 'srx', 'mist'], arcticwolf: ['arctic wolf'], secureworks: ['secureworks', 'taegis'], elastic: ['elastic'],
    ibm: ['ibm', 'qradar'], google: ['google', 'chronicle', 'mandiant'], darktrace: ['darktrace'], cyberark: ['cyberark'],
    sailpoint: ['sailpoint'], broadcom: ['broadcom', 'symantec'], akamai: ['akamai'], cloudflare: ['cloudflare'], imperva: ['imperva'],
    f5: ['f5', 'big-ip'], radware: ['radware'], claroty: ['claroty'], nozomi: ['nozomi'], armis: ['armis'], orca: ['orca'],
    forcepoint: ['forcepoint'], tines: ['tines'], torq: ['torq'], logrhythm: ['logrhythm'], sumo: ['sumo logic'], ping: ['ping identity', 'pingidentity']
  };

  const VENDOR_LABELS = { checkpoint: 'Check Point', sentinelone: 'SentinelOne', crowdstrike: 'CrowdStrike', trendmicro: 'Trend Micro', arcticwolf: 'Arctic Wolf',
    ibm: 'IBM', f5: 'F5', vmware: 'VMware', cyberark: 'CyberArk', sailpoint: 'SailPoint', logrhythm: 'LogRhythm', sumo: 'Sumo Logic', ping: 'Ping Identity' };

  return { DOMAINS, SIZING, WAVES, VENDORS, VENDOR_KEYWORDS, VENDOR_LABELS };
});
