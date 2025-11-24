// API Discovery Module - 自动发现页面中的API端点

class APIDiscovery {
    constructor() {
        this.discoveredAPIs = new Map();
        this.apiPatterns = this.initPatterns();
    }

    // 初始化API匹配模式
    initPatterns() {
        return {
            // AJAX URL模式
            ajaxUrl: [
                /url:\s*['"]([^'"]+\.do[^'"]*)['"]/g,
                /url:\s*['"]([^'"]*\/api\/[^'"]+)['"]/g,
                /url:\s*['"]([^'"]*\/rest\/[^'"]+)['"]/g,
                /url:\s*getFreecms\(\)\s*\+\s*['"]([^'"]+)['"]/g,
            ],

            // Fetch调用
            fetch: [
                /fetch\(['"]([^'"]+)['"]/g,
                /fetch\(`([^`]+)`/g,
            ],

            // Axios调用
            axios: [
                /axios\.(get|post|put|delete|patch)\(['"]([^'"]+)['"]/g,
            ],

            // XMLHttpRequest
            xhr: [
                /\.open\(['"](\w+)['"],\s*['"]([^'"]+)['"]/g,
            ],

            // 完整URL
            fullUrl: [
                /(https?:\/\/[^'">\s]+\.(do|json|api)[^'">\s]*)/g,
            ],
        };
    }

    // 扫描页面发现API
    scan() {
        console.log('🔍 开始扫描API端点...');

        // 扫描所有script标签
        this.scanScripts();

        // 扫描内联事件处理器
        this.scanInlineHandlers();

        const apis = Array.from(this.discoveredAPIs.values());
        console.log(`✅ 发现 ${apis.length} 个API端点`);

        return apis;
    }

    // 扫描script标签
    scanScripts() {
        const scripts = document.querySelectorAll('script');

        scripts.forEach((script, index) => {
            const code = script.textContent;
            if (!code) return;

            // 提取API端点
            this.extractAPIs(code, `script-${index}`);
        });
    }

    // 扫描内联事件
    scanInlineHandlers() {
        const elements = document.querySelectorAll('[onclick], [onload], [onchange]');

        elements.forEach((el, index) => {
            const handlers = [
                el.getAttribute('onclick'),
                el.getAttribute('onload'),
                el.getAttribute('onchange'),
            ].filter(Boolean);

            handlers.forEach(code => {
                this.extractAPIs(code, `inline-${index}`);
            });
        });
    }

    // 从代码中提取API
    extractAPIs(code, source) {
        // 遍历所有模式
        for (let [type, patterns] of Object.entries(this.apiPatterns)) {
            patterns.forEach(pattern => {
                const matches = code.matchAll(pattern);

                for (let match of matches) {
                    const api = this.parseAPIMatch(match, type, code);
                    if (api) {
                        const key = api.url;
                        if (!this.discoveredAPIs.has(key)) {
                            api.source = source;
                            this.discoveredAPIs.set(key, api);
                        }
                    }
                }
            });
        }
    }

    // 解析匹配到的API
    parseAPIMatch(match, type, code) {
        let url, method = 'GET';

        switch (type) {
            case 'ajaxUrl':
                url = match[1];
                break;
            case 'fetch':
                url = match[1];
                break;
            case 'axios':
                method = match[1].toUpperCase();
                url = match[2];
                break;
            case 'xhr':
                method = match[1];
                url = match[2];
                break;
            case 'fullUrl':
                url = match[1];
                break;
            default:
                return null;
        }

        if (!url) return null;

        // 补全相对路径
        url = this.normalizeUrl(url);

        // 提取参数
        const params = this.extractParams(url, code, match.index);

        // API分类
        const apiType = this.classifyAPI(url);

        return {
            url,
            method,
            type: apiType,
            params,
            context: this.getContext(code, match.index),
            discovered: new Date().toISOString(),
            tested: false,
        };
    }

    // 标准化URL
    normalizeUrl(url) {
        // 如果是完整URL，直接返回
        if (url.startsWith('http')) {
            return url;
        }

        // 如果是相对路径，补全
        if (url.startsWith('/')) {
            return window.location.origin + url;
        }

        // 其他情况，基于当前路径
        return new URL(url, window.location.href).href;
    }

    // 提取API参数
    extractParams(url, code, matchIndex) {
        const params = {};

        // 从URL中提取query参数
        try {
            const urlObj = new URL(url, window.location.href);
            urlObj.searchParams.forEach((value, key) => {
                params[key] = {
                    value,
                    type: this.inferParamType(key, value),
                    source: 'url'
                };
            });
        } catch (e) {
            // URL解析失败，忽略
        }

        // 从代码上下文中提取参数
        const context = this.getContext(code, matchIndex, 500);
        const contextParams = this.extractContextParams(context);

        // 合并参数
        Object.assign(params, contextParams);

        return params;
    }

    // 从上下文提取参数
    extractContextParams(context) {
        const params = {};

        // 提取变量定义
        const varPatterns = [
            /(?:var|let|const)\s+(\w+)\s*=\s*['"]([^'"]+)['"]/g,
            /(\w+)\s*:\s*['"]([^'"]+)['"]/g,
        ];

        varPatterns.forEach(pattern => {
            const matches = context.matchAll(pattern);
            for (let match of matches) {
                const name = match[1];
                const value = match[2];

                // 只保留可能是API参数的变量
                if (this.isLikelyParam(name)) {
                    params[name] = {
                        value,
                        type: this.inferParamType(name, value),
                        source: 'context'
                    };
                }
            }
        });

        return params;
    }

    // 判断是否像API参数
    isLikelyParam(name) {
        const paramKeywords = [
            'id', 'code', 'type', 'page', 'size', 'limit',
            'channel', 'site', 'curr', 'notice', 'filter',
            'sort', 'order', 'start', 'end', 'date', 'time'
        ];

        const lowerName = name.toLowerCase();
        return paramKeywords.some(keyword => lowerName.includes(keyword));
    }

    // 推断参数类型
    inferParamType(name, value) {
        const lowerName = name.toLowerCase();

        // 分页参数
        if (/page|curr|offset/.test(lowerName)) {
            return 'pagination';
        }

        // 大小参数
        if (/size|limit|count/.test(lowerName)) {
            return 'size';
        }

        // ID参数
        if (/id|code/.test(lowerName)) {
            return 'id';
        }

        // 时间参数
        if (/time|date/.test(lowerName)) {
            return 'time';
        }

        // 类型参数
        if (/type|category/.test(lowerName)) {
            return 'type';
        }

        // 根据值判断
        if (/^\d+$/.test(value)) {
            return 'number';
        }

        return 'string';
    }

    // 获取代码上下文
    getContext(code, index, length = 200) {
        const start = Math.max(0, index - length);
        const end = Math.min(code.length, index + length);
        return code.substring(start, end);
    }

    // API分类
    classifyAPI(url) {
        if (/\/rest\//i.test(url)) return 'REST';
        if (/\/api\//i.test(url)) return 'API';
        if (/\/graphql/i.test(url)) return 'GraphQL';
        if (/\.do$/i.test(url)) return 'Legacy';
        if (/^wss?:/i.test(url)) return 'WebSocket';
        return 'Unknown';
    }

    // 导出发现的API
    export() {
        return {
            discoveredAt: new Date().toISOString(),
            pageUrl: window.location.href,
            totalAPIs: this.discoveredAPIs.size,
            apis: Array.from(this.discoveredAPIs.values())
        };
    }
}

// 初始化API发现器
const apiDiscovery = new APIDiscovery();

// 监听来自popup的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'discoverAPIs') {
        const apis = apiDiscovery.scan();
        sendResponse({ success: true, apis });
    }

    if (request.action === 'exportAPIs') {
        const data = apiDiscovery.export();
        sendResponse({ success: true, data });
    }

    return true;
});

console.log('✅ API Discovery模块已加载');
