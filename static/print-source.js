/**
 * print-source.js — resolução PURA da origem do cardápio para impressão (sem DOM).
 *
 * print.html precisa abrir um cardápio SALVO (v1/v2/v3) sem exigir que ele esteja
 * numa URL fetchável commitada no GitHub em produção. Fontes suportadas:
 *   ?file= / ?url=            -> URL fetchável (http(s), raw.githubusercontent, relativa)
 *   ?data= / ?json=           -> JSON inline (string; URL-encoded aceito)
 *   ?base64=                  -> JSON inline em base64 (URL-safe aceito)
 *   ?src=localstorage&key=    -> JSON salvo no localStorage (ou ?local=1&key=)
 *   ?src=last  (= last-print) -> usa chave padrão do último gerado
 *
 * UMD. Reusa só JSON + base64 nativos.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.PrintSource = factory();
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    var DEFAULT_LOCAL_KEY = 'food-menu:last-print';
    var ALSO_LAST_KEY = 'food-menu:last-cardapio';

    function tryJson(s) {
        if (s == null) return { ok: false, error: 'vazio' };
        try { return { ok: true, value: JSON.parse(String(s)) }; }
        catch (e) { return { ok: false, error: (e && e.message) ? e.message : 'JSON inválido' }; }
    }

    function b64decode(s) {
        s = String(s).replace(/-/g, '+').replace(/_/g, '/');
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
     * parsePrintRequest(search, storage):
     *  -> { kind:'url', url } | { kind:'inline', cardapio, source } |
     *     { kind:'local', key } | { kind:'invalid', error } | { kind:'none' }
     */
    function parsePrintRequest(search, storage) {
        var p;
        try { p = new URLSearchParams(search || ''); } catch (e) { p = new URLSearchParams(''); }
        function get(/* names... */) { for (var i = 0; i < arguments.length; i++) { var v = p.get(arguments[i]); if (v != null && v !== '') return v; } return null; }

        var src = (get('src', 'source', 'type') || '').toLowerCase();
        var key = get('key', 'storageKey', 'localKey');

        // 1) inline JSON
        var inlineRaw = get('data', 'json', 'cardapio');
        if (inlineRaw != null) {
            var r = decodeInline(inlineRaw);
            return r.ok ? { kind: 'inline', cardapio: r.value, source: 'inline' } : { kind: 'invalid', error: r.error, source: 'inline' };
        }
        var b64 = get('base64', 'b64', 'data64');
        if (b64 != null) {
            var r2 = decodeInline(b64);
            return r2.ok ? { kind: 'inline', cardapio: r2.value, source: 'base64' } : { kind: 'invalid', error: r2.error, source: 'base64' };
        }

        // 2) localStorage
        if (src === 'localstorage' || src === 'local' || src === 'last' || src === 'memory' || p.get('local') === '1' || p.get('local') === 'true' || key != null) {
            if (src === 'last' && key == null) key = DEFAULT_LOCAL_KEY;
            return { kind: 'local', key: key || DEFAULT_LOCAL_KEY };
        }

        // 3) URL fetchável
        var file = get('file', 'url', 'src');
        if (file != null) return { kind: 'url', url: file };

        return { kind: 'none' };
    }

    return {
        DEFAULT_LOCAL_KEY: DEFAULT_LOCAL_KEY, ALSO_LAST_KEY: ALSO_LAST_KEY,
        tryJson: tryJson, b64decode: b64decode, decodeInline: decodeInline, readLocal: readLocal, parsePrintRequest: parsePrintRequest
    };
});
