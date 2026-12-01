// @ts-check
/**
 * Completes a TLS certificate chain that a server sends incomplete (leaf only, intermediate missing),
 * the way FileZilla and browsers do: follow the AIA « CA Issuers » URL of each certificate until one is
 * issued by a certificate of the trust store.
 *
 * Nothing fetched here is trusted by itself. Each downloaded certificate must have issued and signed the
 * previous one, the walk must end on a certificate of the trust store, and a self-signed certificate is
 * never accepted from a download (it would become a trust anchor once passed in `ca`). The caller then
 * connects again with full verification: Node checks the whole chain up to a trusted root, and the host name.
 */
import { X509Certificate } from 'node:crypto';
import tls from 'node:tls';

/** OpenSSL verification codes of a chain whose issuer certificate is missing (not a bad or untrusted one). */
export const INCOMPLETE_CHAIN_CODES = new Set([
    'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
    'UNABLE_TO_GET_ISSUER_CERT',
    'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
]);

/** Most AIA downloads the walk makes before giving up. */
export const MAX_AIA_DEPTH = 4;
const FETCH_TIMEOUT_MS = 10_000;
/** A certificate is 1 to 2 KiB; a PEM bundle a few. */
const FETCH_MAX_BYTES = 64 * 1024;

/**
 * Why a chain could not be completed: `no-aia`, `fetch-failed`, `unsupported-format`, `not-issuer`,
 * `untrusted-root`, `max-depth`, `no-certificate`, `probe-failed`.
 */
export class ChainCompletionError extends Error {
    /**
     * @param {string} reason
     * @param {string} message
     * @param {{ url?: string, cause?: unknown }} [details]
     */
    constructor(reason, message, details = {}) {
        super(message, details.cause === undefined ? undefined : { cause: details.cause });
        this.name = 'ChainCompletionError';
        this.reason = reason;
        this.url = details.url;
    }
}

/**
 * First string `code` found on the error or along its `cause` chain.
 * @param {unknown} error
 * @returns {string}
 */
export function tlsErrorCode(error) {
    let current = error;
    for (let i = 0; i < 5 && current && typeof current === 'object'; i++) {
        if ('code' in current && typeof current.code === 'string') return current.code;
        current = 'cause' in current ? current.cause : undefined;
    }
    return '';
}

/** @param {unknown} error */
export function isIncompleteChainError(error) {
    return INCOMPLETE_CHAIN_CODES.has(tlsErrorCode(error));
}

/**
 * http(s) URLs of the « CA Issuers » entries of the certificate's Authority Information Access extension.
 * @param {X509Certificate} cert
 * @returns {string[]}
 */
export function caIssuerUrls(cert) {
    const urls = [];
    for (const line of (cert.infoAccess ?? '').split('\n')) {
        const match = /^CA Issuers - URI:(.+)$/.exec(line.trim());
        if (!match) continue;
        let value = match[1].trim();
        // Node quotes (JSON style) a value that holds special characters.
        if (value.startsWith('"')) {
            try {
                value = JSON.parse(value);
            } catch {
                continue;
            }
        }
        if (/^https?:\/\//i.test(value)) urls.push(value);
    }
    return urls;
}

/**
 * Certificates of a downloaded file: DER (the usual AIA format) or PEM, one or several.
 * @param {Buffer} data
 * @returns {X509Certificate[]}
 */
export function parseCertificates(data) {
    const text = data.toString('latin1');
    if (text.includes('-----BEGIN CERTIFICATE-----')) {
        const blocks = text.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) ?? [];
        return blocks.map((block) => new X509Certificate(block));
    }
    return [new X509Certificate(data)];
}

/**
 * Downloads an AIA « CA Issuers » file, with a timeout and a size cap.
 * Plain http is the norm for these URLs: integrity comes from the signature checks, not from the transport.
 * @param {string} url
 * @param {{ fetchImpl?: typeof fetch, timeoutMs?: number, maxBytes?: number }} [options]
 * @returns {Promise<Buffer>}
 */
export async function fetchCaIssuer(
    url,
    { fetchImpl = fetch, timeoutMs = FETCH_TIMEOUT_MS, maxBytes = FETCH_MAX_BYTES } = {},
) {
    if (!/^https?:\/\//i.test(url)) throw new Error(`unsupported URL scheme: ${url}`);
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs), redirect: 'follow' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const declared = Number(response.headers.get('content-length'));
    if (declared > maxBytes) throw new Error(`file larger than ${maxBytes} bytes`);
    if (!response.body) return Buffer.alloc(0);
    /** @type {Buffer[]} */
    const chunks = [];
    let total = 0;
    for await (const chunk of response.body) {
        total += chunk.length;
        if (total > maxBytes) throw new Error(`file larger than ${maxBytes} bytes`);
        chunks.push(Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
}

/** @type {{ pems: string[], certs: X509Certificate[] } | undefined} */
let defaultTrust;

/**
 * Node's default trust store (bundled roots, plus NODE_EXTRA_CA_CERTS, plus the system store under
 * --use-system-ca), as PEM strings and parsed certificates. Parsed once.
 */
export function defaultTrustStore() {
    if (!defaultTrust) {
        const pems = tls.getCACertificates('default');
        /** @type {X509Certificate[]} */
        const certs = [];
        for (const pem of pems) {
            try {
                certs.push(new X509Certificate(pem));
            } catch {
                /* a certificate Node cannot parse cannot anchor a chain either */
            }
        }
        defaultTrust = { pems, certs };
    }
    return defaultTrust;
}

/** @param {unknown} error */
function errorDetail(error) {
    if (!(error instanceof Error)) return String(error);
    // fetch() reports network failures as "fetch failed" with the useful part in `cause`.
    const cause = error.cause instanceof Error ? `: ${error.cause.message}` : '';
    return `${error.message}${cause}`;
}

/**
 * @param {X509Certificate} child
 * @param {X509Certificate} parent
 */
const issued = (child, parent) => child.checkIssued(parent) && child.verify(parent.publicKey);

/**
 * Follows AIA « CA Issuers » URLs from `leaf` until a certificate issued by the trust store.
 * @param {X509Certificate} leaf
 * @param {{
 *   fetchCertificate?: (url: string) => Promise<Buffer>,
 *   trustStore?: X509Certificate[],
 *   maxDepth?: number,
 * }} [options]
 * @returns {Promise<{ pems: string[], urls: string[] }>} the missing certificates, leaf side first, and where each came from
 */
export async function completeChain(leaf, options = {}) {
    const {
        fetchCertificate = (url) => fetchCaIssuer(url),
        trustStore = defaultTrustStore().certs,
        maxDepth = MAX_AIA_DEPTH,
    } = options;
    /** @type {string[]} */
    const pems = [];
    /** @type {string[]} */
    const urls = [];
    let child = leaf;
    for (let depth = 0; ; depth++) {
        if (trustStore.some((anchor) => issued(child, anchor))) return { pems, urls };
        if (depth >= maxDepth) {
            throw new ChainCompletionError(
                'max-depth',
                `no trusted root reached after ${maxDepth} AIA download(s) (last: ${child.subject.replace(/\n/g, ', ')})`,
            );
        }
        const candidates = caIssuerUrls(child);
        if (candidates.length === 0) {
            const whose = depth === 0 ? 'the server certificate' : `the downloaded certificate ${urls[urls.length - 1]}`;
            throw new ChainCompletionError('no-aia', `${whose} has no AIA « CA Issuers » URL to fetch its issuer from`);
        }
        /** @type {X509Certificate | undefined} */
        let parent;
        /** @type {ChainCompletionError | undefined} */
        let failure;
        for (const url of candidates) {
            /** @type {Buffer} */
            let data;
            try {
                data = await fetchCertificate(url);
            } catch (error) {
                const detail = errorDetail(error);
                failure = new ChainCompletionError('fetch-failed', `could not download ${url} (${detail})`, { url, cause: error });
                continue;
            }
            /** @type {X509Certificate[]} */
            let certs;
            try {
                certs = parseCertificates(data);
            } catch (error) {
                failure = new ChainCompletionError(
                    'unsupported-format',
                    `${url} did not serve a DER or PEM certificate (${errorDetail(error)})`,
                    { url, cause: error },
                );
                continue;
            }
            const found = certs.find((cert) => issued(child, cert));
            if (!found) {
                failure = new ChainCompletionError(
                    'not-issuer',
                    `the certificate served by ${url} did not sign ${depth === 0 ? 'the server certificate' : 'the previous one'} (name or signature mismatch)`,
                    { url },
                );
            } else if (found.checkIssued(found)) {
                failure = new ChainCompletionError(
                    'untrusted-root',
                    `${url} served a self-signed root that is not in the trust store`,
                    { url },
                );
            } else {
                parent = found;
                urls.push(url);
                break;
            }
        }
        if (!parent) throw failure;
        pems.push(parent.toString());
        child = parent;
    }
}

/**
 * Plain-language cause and advice for a TLS verification failure, keyed on the OpenSSL / Node code.
 * @param {unknown} error
 * @param {string} host the host name that was checked
 * @returns {{ kind: string, summary: string, hints: string[] } | null} null when it is not a certificate error
 */
export function describeTlsError(error, host) {
    if (error instanceof ChainCompletionError) {
        return {
            kind: 'incomplete-chain',
            summary: `the server sends an incomplete certificate chain (intermediate missing), and it could not be completed: ${error.message}.`,
            hints: [
                'Ask the host to serve the full chain on its FTP service, or set NODE_EXTRA_CA_CERTS to a PEM file holding the missing intermediate certificate.',
            ],
        };
    }
    const code = tlsErrorCode(error);
    if (code === 'ERR_TLS_CERT_ALTNAME_INVALID') {
        const reason = error && typeof error === 'object' && 'reason' in error ? String(error.reason) : '';
        return {
            kind: 'hostname',
            summary: `the TLS certificate does not carry the host name ${host}.${reason ? ` ${reason}` : ''}`,
            hints: [
                'Set DEPLOY_HOST to a name listed on the certificate (on shared hosting, often the server name rather than your domain).',
                'Last resort only: DEPLOY_FTPS_INSECURE=true turns certificate verification off.',
            ],
        };
    }
    if (INCOMPLETE_CHAIN_CODES.has(code)) {
        return {
            kind: 'incomplete-chain',
            summary: `the certificate chain could not be verified up to a trusted root (${code}).`,
            hints: [
                'Ask the host to serve the full chain on its FTP service, or set NODE_EXTRA_CA_CERTS to a PEM file holding the missing intermediate certificate.',
            ],
        };
    }
    if (code === 'CERT_HAS_EXPIRED') {
        return {
            kind: 'expired',
            summary: 'the server certificate has expired.',
            hints: ['The host has to renew it; also check that this machine’s date and time are right.'],
        };
    }
    if (code === 'CERT_NOT_YET_VALID') {
        return {
            kind: 'not-yet-valid',
            summary: 'the server certificate is not valid yet.',
            hints: ['Check that this machine’s date and time are right.'],
        };
    }
    if (code === 'DEPTH_ZERO_SELF_SIGNED_CERT' || code === 'SELF_SIGNED_CERT_IN_CHAIN') {
        return {
            kind: 'self-signed',
            summary: 'the server certificate is self-signed: no public certificate authority vouches for it.',
            hints: [
                'If this server is yours and you trust it, add its certificate to a PEM file named by NODE_EXTRA_CA_CERTS.',
            ],
        };
    }
    return null;
}
