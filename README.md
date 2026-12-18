# Cyber Consolidation Assessor

Vendor-neutral app to assess a customer's security estate and design, price and plan a move to a unified platform.
Covers 17 domains: NGFW, SD-WAN, SSE, WAF/DDoS, EDR/XDR, mDR, SIEM, SOAR, SOC, agentic SecOps, AI/agent security, identity, email, DLP, cloud, vulnerability/exposure, OT/IoT.
Targets: Palo Alto Networks, Fortinet, Microsoft, Cisco, Zscaler, Netskope (optional secondary platform fills the primary's gaps).
Modes: MSP/reseller presales (markup and margin) and enterprise self-assessment.

## Deploy to Netlify

The app needs the Netlify Function, so use the CLI or a Git-connected site. Drag-and-drop of the `public` folder alone will NOT include the function.

1. `npm i -g netlify-cli` then `netlify login`
2. In this folder: `netlify init` (or `netlify deploy --prod` after creating a site)
3. Site configuration > Environment variables, add:
   - `GEMINI_API_KEY` (required)
   - `APP_ACCESS_CODE` (strongly recommended: anyone with the URL could otherwise spend your Gemini quota; enter the same code in the app header)
   - `GEMINI_MODEL` (optional, default `gemini-2.5-flash`)
4. Redeploy after setting variables. Local test: `netlify dev`.

## How it works

- All numbers (costs, savings, ROI, roadmap, BoM) are computed in `public/logic.js`. Gemini only does (a) extraction from pasted/uploaded estate text and (b) the written narrative, using the computed figures.
- Cash ROI and customer value are kept separate. Admin effort saved is shown as customer value unless you tick the option to count it as cash.
- Imports are redacted in the browser first (IPs, emails, MACs, password/key/PSK values, long tokens). Preview before sending.
- Assessments are saved in the browser only (localStorage) and can be exported/imported as JSON.

## Before you use it with a customer

- `public/data.js` holds vendor capability mappings and placeholder prices. They are indicative. Verify each mapping with the vendor and replace the price book (Assumptions step).
- Netlify's free plan limits functions to about 10 seconds. The narrative uses three small parallel calls with thinking disabled to stay inside that. If a call times out, retry.
- Keep employer data, pricing and customer information out of it unless you have the right to use it.

## Files

- `public/data.js` domains, vendor mappings, placeholder prices
- `public/logic.js` scoring, business case, roadmap, BoM, redaction
- `public/app.js`, `index.html`, `styles.css` UI
- `netlify/functions/gemini.js` server-side Gemini proxy
- `netlify.toml` build and security headers (strict CSP)
