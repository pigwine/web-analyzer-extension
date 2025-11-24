// Content Script - 页面级API拦截

// 拦截Fetch API
(function () {
    const originalFetch = window.fetch;
    window.fetch = function (...args) {
        const url = args[0];
        const options = args[1] || {};

        // 记录fetch调用
        window.postMessage({
            type: 'WEB_ANALYZER_FETCH',
            data: {
                url: typeof url === 'string' ? url : url.url,
                method: options.method || 'GET',
                timestamp: new Date().toISOString()
            }
        }, '*');

        return originalFetch.apply(this, args);
    };
})();

// 拦截XMLHttpRequest
(function () {
    const originalOpen = XMLHttpRequest.prototype.open;
    const originalSend = XMLHttpRequest.prototype.send;

    XMLHttpRequest.prototype.open = function (method, url) {
        this._webAnalyzer = { method, url };
        return originalOpen.apply(this, arguments);
    };

    XMLHttpRequest.prototype.send = function () {
        if (this._webAnalyzer) {
            window.postMessage({
                type: 'WEB_ANALYZER_XHR',
                data: {
                    url: this._webAnalyzer.url,
                    method: this._webAnalyzer.method,
                    timestamp: new Date().toISOString()
                }
            }, '*');
        }
        return originalSend.apply(this, arguments);
    };
})();

console.log('✅ Web Analyzer - Content Script已加载');
