/**
 * print-source.js — resolução PURA da origem do cardápio para impressão (sem DOM).
 *
 * print.html precisa abrir um cardápio SALVO (v1/v2/v3) sem exigir que ele esteja
 * numa URL fetchável commitada no GitHub em produção. Fontes suportadas:
 *   ?file= / ?url=            -> URL fetchável (http(s), raw.githubusercontent, relativa)
 *   ?data= / ?json=           -> JSON inline (string; URL-encoded aceito)
 *   ?base64=                  -> JSON inline em base64 (URL-safe aceito)
 *   #d= / ?d=                 -> link compartilhável autocontido (gzip + base64url)
 *   ?src=localstorage&key=    -> JSON salvo no localStorage (ou ?local=1&key=)
 *   ?src=last  (= last-print) -> usa chave padrão do último gerado
 *
 * O formato compartilhável fica no FRAGMENTO (#) para nunca ser enviado ao
 * servidor/GitHub Pages e não sofrer limite de tamanho de query string:
 *   print.html#d=gz.<base64url(gzip(JSON))>
 *   print.html#d=u.<base64url(JSON)>       (fallback sem CompressionStream)
 *
 * UMD. Usa JSON, TextEncoder/TextDecoder, base64 nativo e CompressionStream
 * quando disponível (com fallback determinístico).
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.PrintSource = factory();
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    var DEFAULT_LOCAL_KEY = 'food-menu:last-print';
    var ALSO_LAST_KEY = 'food-menu:last-cardapio';
    var SHARE_GZIP = 'gz.';
    var SHARE_UTF8 = 'u.';

    function tryJson(s) {
        if (s == null) return { ok: false, error: 'vazio' };
        try { return { ok: true, value: JSON.parse(String(s)) }; }
        catch (e) { return { ok: false, error: (e && e.message) ? e.message : 'JSON inválido' }; }
    }

    function b64decode(s) {
        s = String(s).replace(/-/g, '+').replace(/_/g, '/').replace(/ /g, '+');
        while (s.length % 4) s += '=';
        try {
            if (typeof atob === 'function') {
                var bin = atob(s);
                try { return decodeURIComponent(Array.prototype.map.call(bin, function (c) { return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2); }).join('')); }
                catch (e) { return bin; }
            }
            if (typeof Buffer !== 'undefined') return Buffer.from(s, 'base64').toString('utf8');
        } catch (e) { return null; }
        return null;
    }

    // ---------- base64url / bytes ----------

    function bytesToBase64Url(bytes) {
        var bin = '';
        var step = 0x8000;
        for (var i = 0; i < bytes.length; i += step) {
            bin += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
        }
        return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }

    function base64UrlToBytes(value) {
        var s = String(value == null ? '' : value).replace(/-/g, '+').replace(/_/g, '/').replace(/ /g, '+');
        while (s.length % 4) s += '=';
        var bin = atob(s);
        var out = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i) & 0xff;
        return out;
    }

    function hasCompression() {
        return typeof CompressionStream === 'function' && typeof Response === 'function';
    }

    function hasDecompression() {
        return typeof DecompressionStream === 'function' && typeof Response === 'function';
    }

    async function pump(transform, bytes) {
        // Consome a saída ANTES de escrever para não travar por backpressure.
        var read = new Response(transform.readable).arrayBuffer();
        // Evita unhandledRejection se o stream quebrar antes do await final.
        read.catch(function () { });
        var writer = transform.writable.getWriter();
        await writer.write(bytes);
        await writer.close();
        return new Uint8Array(await read);
    }

    function gzipBytes(bytes) {
        return pump(new CompressionStream('gzip'), bytes);
    }

    function gunzipBytes(bytes) {
        return pump(new DecompressionStream('gzip'), bytes);
    }

    // ---------- link compartilhável ----------

    /**
     * encodeSharePayload(cardapio, {compress}):
     *  -> { codec:'gzip'|'utf8', payload:'gz.…'|'u.…', jsonBytes, bytes }
     * Nunca lança por falta de CompressionStream; cai para `u.`.
     */
    async function encodeSharePayload(cardapio, options) {
        var opts = options || {};
        var json = (typeof cardapio === 'string') ? cardapio : JSON.stringify(cardapio);
        if (json == null) throw new Error('cardápio vazio');
        var bytes = new TextEncoder().encode(json);

        if (opts.compress !== false && hasCompression()) {
            try {
                var gz = await gzipBytes(bytes);
                if (gz && gz.length) {
                    return {
                        codec: 'gzip',
                        payload: SHARE_GZIP + bytesToBase64Url(gz),
                        jsonBytes: bytes.length,
                        bytes: gz.length
                    };
                }
            } catch (e) { /* fallback abaixo */ }
        }

        return {
            codec: 'utf8',
            payload: SHARE_UTF8 + bytesToBase64Url(bytes),
            jsonBytes: bytes.length,
            bytes: bytes.length
        };
    }

    /**
     * decodeSharePayload(payload):
     *  -> { ok:true, value } | { ok:false, error }
     * Aceita `gz.`, `u.`, base64/base64url puro (com ou sem padding) e JSON puro.
     */
    async function decodeSharePayload(payload) {
        var raw = (payload == null) ? '' : String(payload).trim();
        if (!raw) return { ok: false, error: 'link vazio' };

        var direct = tryJson(raw);
        if (direct.ok) return direct;

        var compressed = false;
        if (raw.indexOf(SHARE_GZIP) === 0) { compressed = true; raw = raw.slice(SHARE_GZIP.length); }
        else if (raw.indexOf(SHARE_UTF8) === 0) { raw = raw.slice(SHARE_UTF8.length); }

        var bytes;
        try { bytes = base64UrlToBytes(raw); }
        catch (e) { return { ok: false, error: 'base64 inválido no link' }; }
        if (!bytes.length) return { ok: false, error: 'link vazio' };

        // Detecta gzip pela assinatura (1f 8b), mesmo sem o prefixo `gz.`.
        if (compressed || (bytes[0] === 0x1f && bytes[1] === 0x8b)) {
            if (!hasDecompression()) {
                return { ok: false, error: 'Este navegador não abre links compactados. Atualize o navegador ou abra o JSON salvo.' };
            }
            try { bytes = await gunzipBytes(bytes); }
            catch (e) { return { ok: false, error: 'link compactado inválido ou incompleto' }; }
        }

        try { return tryJson(new TextDecoder('utf-8').decode(bytes)); }
        catch (e) { return { ok: false, error: 'JSON inválido no link' }; }
    }

    /** Monta a URL absoluta do print.html com o cardápio no fragmento. */
    async function buildShareUrl(href, cardapio, options) {
        var encoded = await encodeSharePayload(cardapio, options);
        var base = href || (typeof location !== 'undefined' ? location.href : '');
        if (!base) throw new Error('href ausente');
        var url = new URL('print.html', base);
        url.hash = 'd=' + encoded.payload;
        return {
            url: url.href,
            codec: encoded.codec,
            payload: encoded.payload,
            length: url.href.length,
            jsonBytes: encoded.jsonBytes,
            bytes: encoded.bytes
        };
    }

    // ---------- parsing ----------

    function parseHash(hash) {
        var h = String(hash == null ? '' : hash);
        if (h.charAt(0) === '#') h = h.slice(1);
        if (h.charAt(0) === '?') h = h.slice(1);
        if (!h) return null;
        try { return new URLSearchParams(h); }
        catch (e) { return null; }
    }

    function getParam(params, names) {
        if (!params) return null;
        for (var i = 0; i < names.length; i++) {
            var v = params.get(names[i]);
            if (v != null && v !== '') return v;
        }
        return null;
    }

    /** decodifica JSON inline: JSON puro, URL-encoded, ou base64. */
    function decodeInline(raw) {
        if (raw == null) return { ok: false, error: 'vazio' };
        var s = String(raw);
        var r = tryJson(s); if (r.ok) return r;
        try { r = tryJson(decodeURIComponent(s)); if (r.ok) return r; } catch (e) { /* noop */ }
        var dec = b64decode(s); if (dec != null) { r = tryJson(dec); if (r.ok) return r; }
        return { ok: false, error: 'não foi possível decodificar JSON inline' };
    }

    function readLocal(key, storage) {
        try {
            var store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
            if (!store || typeof store.getItem !== 'function') return { ok: false, error: 'sem storage' };
            var raw = store.getItem(key || DEFAULT_LOCAL_KEY);
            if (raw == null && (key == null || key === DEFAULT_LOCAL_KEY)) raw = store.getItem(ALSO_LAST_KEY);
            return tryJson(raw);
        } catch (e) { return { ok: false, error: (e && e.message) ? e.message : 'erro de storage' }; }
    }

    /**
     * parsePrintRequest(search, storage, hash):
     *  -> { kind:'url', url } | { kind:'inline', cardapio, source } |
     *     { kind:'share', payload, source } |
     *     { kind:'local', key } | { kind:'invalid', error } | { kind:'none' }
     */
    function parsePrintRequest(search, storage, hash) {
        var p;
        try { p = new URLSearchParams(search || ''); } catch (e) { p = new URLSearchParams(''); }
        function get(/* names... */) { for (var i = 0; i < arguments.length; i++) { var v = p.get(arguments[i]); if (v != null && v !== '') return v; } return null; }

        // 1) fragmento autocontido tem prioridade (link compartilhável)
        var hp = parseHash(hash);
        var hashShare = getParam(hp, ['d', 'share', 'data', 'base64', 'b64', 'cardapio']);
        if (hashShare != null) return { kind: 'share', payload: hashShare, source: 'hash' };

        // 2) JSON inline na query
        var inlineRaw = get('data', 'json', 'cardapio');
        if (inlineRaw != null) {
            var r = decodeInline(inlineRaw);
            return r.ok ? { kind: 'inline', cardapio: r.value, source: 'inline' } : { kind: 'invalid', error: r.error, source: 'inline' };
        }

        // 3) link compartilhado na query (curto, mas mantém compatibilidade)
        var queryShare = get('d', 'share');
        if (queryShare != null) return { kind: 'share', payload: queryShare, source: 'query' };

        // 4) base64 inline na query
        var b64 = get('base64', 'b64', 'data64');
        if (b64 != null) {
            var r2 = decodeInline(b64);
            return r2.ok ? { kind: 'inline', cardapio: r2.value, source: 'base64' } : { kind: 'invalid', error: r2.error, source: 'base64' };
        }

        // 5) localStorage
        var src = (get('src', 'source', 'type') || '').toLowerCase();
        var key = get('key', 'storageKey', 'localKey');
        if (src === 'localstorage' || src === 'local' || src === 'last' || src === 'memory' || p.get('local') === '1' || p.get('local') === 'true' || key != null) {
            if (src === 'last' && key == null) key = DEFAULT_LOCAL_KEY;
            return { kind: 'local', key: key || DEFAULT_LOCAL_KEY };
        }

        // 6) URL fetchável
        var file = get('file', 'url', 'src');
        if (file != null) return { kind: 'url', url: file };

        return { kind: 'none' };
    }

    /** resolvePrintRequest: parse + decodificação assíncrona do link compartilhável. */
    async function resolvePrintRequest(search, storage, hash) {
        var req = parsePrintRequest(search, storage, hash);
        if (req.kind !== 'share') return req;
        var decoded = await decodeSharePayload(req.payload);
        if (!decoded.ok) return { kind: 'invalid', error: decoded.error, source: req.source };
        return { kind: 'inline', cardapio: decoded.value, source: req.source };
    }

    return {
        DEFAULT_LOCAL_KEY: DEFAULT_LOCAL_KEY, ALSO_LAST_KEY: ALSO_LAST_KEY,
        SHARE_GZIP: SHARE_GZIP, SHARE_UTF8: SHARE_UTF8,
        tryJson: tryJson, b64decode: b64decode, decodeInline: decodeInline, readLocal: readLocal,
        bytesToBase64Url: bytesToBase64Url, base64UrlToBytes: base64UrlToBytes,
        encodeSharePayload: encodeSharePayload, decodeSharePayload: decodeSharePayload,
        buildShareUrl: buildShareUrl, parsePrintRequest: parsePrintRequest, resolvePrintRequest: resolvePrintRequest
    };
});
