// @ts-check
/**
 * Opening an FTPS (explicit TLS) session, shared by the deploy and the auth / .htaccess commands.
 * Verification stays on; a server that sends its certificate without the intermediate gets its chain
 * completed from the AIA « CA Issuers » URLs (see tls-chain.mjs), then the login is retried once.
 */
import { X509Certificate } from 'node:crypto';
import net from 'node:net';
import { TLSSocket } from 'node:tls';
import { Client as FtpClient } from 'basic-ftp';
import {
    ChainCompletionError,
    completeChain,
    defaultTrustStore,
    describeTlsError,
    isIncompleteChainError,
} from './tls-chain.mjs';

/** @typedef {import('./deploy.mjs').DeployConfig} DeployConfig */

/** Control-socket timeout of every FTPS client (ms). */
export const FTPS_TIMEOUT_MS = 120_000;

/**
 * `client.access()` options. Returns a fresh object each time: basic-ftp writes into `secureOptions`.
 * @param {DeployConfig} config
 */
export function ftpsAccessOptions(config) {
    /** @type {import('node:tls').ConnectionOptions | undefined} */
    let secureOptions;
    if (config.ftpsInsecure) secureOptions = { rejectUnauthorized: false };
    else if (config.ftpsCa) secureOptions = { ca: config.ftpsCa };
    return {
        host: config.host,
        port: config.port,
        user: config.username,
        password: config.password,
        secure: /** @type {const} */ (true),
        secureOptions,
    };
}

/** @param {FtpClient} client */
function closeQuietly(client) {
    try {
        client.close();
    } catch {
        /* ignore */
    }
}

/**
 * Reads the server certificate on a separate control connection: AUTH TLS without verification,
 * certificate read, connection closed. No USER / PASS is ever sent on it.
 * @param {DeployConfig} config
 * @param {() => FtpClient} [createClient]
 * @returns {Promise<X509Certificate>}
 */
export async function readFtpsServerCertificate(config, createClient = () => new FtpClient(FTPS_TIMEOUT_MS)) {
    const probe = createClient();
    try {
        await probe.connect(config.host, config.port);
        await probe.useTLS({
            rejectUnauthorized: false,
            host: config.host,
            ...(net.isIP(config.host) ? {} : { servername: config.host }),
        });
        const socket = probe.ftp.socket;
        const peer = socket instanceof TLSSocket ? socket.getPeerCertificate(true) : undefined;
        if (!peer?.raw) {
            throw new ChainCompletionError('no-certificate', 'the server did not present a certificate');
        }
        return new X509Certificate(peer.raw);
    } finally {
        closeQuietly(probe);
    }
}

/**
 * Logs into the FTPS server on `session.client`. When the TLS upgrade fails only because the server
 * leaves out the intermediate certificate, completes the chain from AIA and retries once on a new client
 * with `ca` = Node's default trust store + the fetched certificates, verification still on.
 * The completed list is kept in `config.ftpsCa`: later sessions (refreshes, auth commands) reuse it,
 * and basic-ftp applies the same TLS options to every data connection of the session.
 * @param {{ client: FtpClient }} session
 * @param {DeployConfig} config
 * @param {{
 *   createClient?: () => FtpClient,
 *   readServerCertificate?: (config: DeployConfig) => Promise<X509Certificate>,
 *   completeChain?: typeof completeChain,
 *   trustedPems?: () => string[],
 *   log?: (line: string) => void,
 * }} [deps]
 */
export async function connectFtps(session, config, deps = {}) {
    const {
        createClient = () => new FtpClient(FTPS_TIMEOUT_MS),
        readServerCertificate = (cfg) => readFtpsServerCertificate(cfg, createClient),
        completeChain: complete = completeChain,
        trustedPems = () => defaultTrustStore().pems,
        log = (line) => console.log(line),
    } = deps;
    try {
        await session.client.access(ftpsAccessOptions(config));
        return;
    } catch (error) {
        if (config.ftpsInsecure || config.ftpsCa || !isIncompleteChainError(error)) throw error;
        closeQuietly(session.client);
        try {
            const leaf = await readServerCertificate(config);
            const { pems, urls } = await complete(leaf);
            // The fetched certificates only fill the gap: Node still verifies the whole chain on the retry,
            // up to a root of its own trust store, and the host name.
            config.ftpsCa = [...trustedPems(), ...pems];
            log(
                `🔗 FTPS: the server sent its certificate without the intermediate; fetched it from ${urls.join(' then ')} (AIA « CA Issuers »). Verification stays on.`,
            );
        } catch (completionError) {
            if (completionError instanceof ChainCompletionError) throw completionError;
            throw new ChainCompletionError(
                'probe-failed',
                `could not read the server certificate (${completionError instanceof Error ? completionError.message : String(completionError)})`,
                { cause: completionError },
            );
        }
    }
    session.client = createClient();
    await session.client.access(ftpsAccessOptions(config));
}

/**
 * Prints why an FTPS operation failed, with the real cause of a certificate error.
 * @param {unknown} error
 * @param {string} host
 * @param {string} action e.g. "FTPS upload failed"
 * @param {(...args: unknown[]) => void} [print]
 */
export function reportFtpsError(error, host, action, print = (...args) => console.error(...args)) {
    const tlsProblem = describeTlsError(error, host);
    if (!tlsProblem) {
        print(`❌ ${action}:`, error);
        return;
    }
    print(`❌ ${action}: ${tlsProblem.summary}`);
    for (const hint of tlsProblem.hints) print(`   ${hint}`);
}
