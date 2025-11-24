// Background Service Worker - 监控网络请求
let isMonitoring = true; // 监控状态
let debuggerEnabled = false; // Debugger状态
let capturedRequests = [];
let apiResponses = new Map(); // 存储响应体数据
let requestStats = {
    total: 0,
    success: 0,
    error: 0,
    byType: {}
};

// 初始化监控状态
chrome.storage.local.get(['isMonitoring', 'debuggerEnabled'], (data) => {
    if (data.isMonitoring !== undefined) {
        isMonitoring = data.isMonitoring;
    }
    if (data.debuggerEnabled !== undefined) {
        debuggerEnabled = data.debuggerEnabled;
    }
});

// 监听网络请求
chrome.webRequest.onBeforeRequest.addListener(
    (details) => {
        // 只在监控开启时捕获请求
        if (!isMonitoring) return;

        // 过滤掉扩展自己的请求和Chrome内部请求
        if (details.url.startsWith('chrome-extension://')) return;
        if (details.url.startsWith('chrome://')) return;
        if (details.url.startsWith('chrome-search://')) return;

        // 只捕获API相关的请求类型
        const apiTypes = ['xmlhttprequest', 'fetch', 'websocket'];
        if (!apiTypes.includes(details.type)) return;

        const request = {
            id: details.requestId,
            url: details.url,
            method: details.method,
            type: details.type,
            timestamp: new Date(details.timeStamp).toISOString(),
            tabId: details.tabId,
            requestBody: details.requestBody ? sanitizeRequestBody(details.requestBody) : null, // 捕获并净化请求体
            requestHeaders: {}, // 将在onSendHeaders中填充
            responseData: {
                status: null,
                headers: {},
                body: null
            }
        };

        capturedRequests.push(request);
        updateStats(request);

        // 保持最近1000条请求
        if (capturedRequests.length > 1000) {
            capturedRequests.shift();
        }

        // 保存到storage
        chrome.storage.local.set({ requests: capturedRequests, stats: requestStats });
    },
    { urls: ["<all_urls>"] },
    ['requestBody']
);

// 监听请求头
chrome.webRequest.onSendHeaders.addListener(
    (details) => {
        if (!isMonitoring) return;

        const request = capturedRequests.find(r => r.id === details.requestId);
        if (request && details.requestHeaders) {
            // 转换headers数组为对象
            request.requestHeaders = {};
            details.requestHeaders.forEach(header => {
                request.requestHeaders[header.name] = header.value;
            });

            chrome.storage.local.set({ requests: capturedRequests });
        }
    },
    { urls: ["<all_urls>"] },
    ['requestHeaders']
);

// 监听请求完成
chrome.webRequest.onCompleted.addListener(
    (details) => {
        const request = capturedRequests.find(r => String(r.id) === String(details.requestId));
        if (request) {
            request.status = details.statusCode;
            request.statusText = details.statusCode >= 200 && details.statusCode < 300 ? 'success' : 'error';

            // 如果没有responseData，创建一个
            if (!request.responseData) {
                request.responseData = {};
            }
            request.responseData.status = details.statusCode;
            request.responseData.statusText = request.statusText;

            if (request.statusText === 'success') {
                requestStats.success++;
            } else {
                requestStats.error++;
            }

            chrome.storage.local.set({ requests: capturedRequests, stats: requestStats });
        }
    },
    { urls: ["<all_urls>"] }
);

// 监听请求错误
chrome.webRequest.onErrorOccurred.addListener(
    (details) => {
        const request = capturedRequests.find(r => r.id === details.requestId);
        if (request) {
            request.status = 'failed';
            request.statusText = 'error';
            request.error = details.error;
            requestStats.error++;

            chrome.storage.local.set({ requests: capturedRequests, stats: requestStats });
        }
    },
    { urls: ["<all_urls>"] }
);

// 更新统计信息
function updateStats(request) {
    requestStats.total++;

    if (!requestStats.byType[request.type]) {
        requestStats.byType[request.type] = 0;
    }
    requestStats.byType[request.type]++;
}

// API类型检测
function detectApiType(request) {
    const url = request.url.toLowerCase();
    const method = request.method;

    // GraphQL
    if (url.includes('/graphql') || url.includes('graphql')) {
        return 'GraphQL';
    }

    // WebSocket
    if (url.startsWith('ws://') || url.startsWith('wss://')) {
        return 'WebSocket';
    }

    // RESTful API (常见模式)
    if (url.includes('/api/') || url.includes('/v1/') || url.includes('/v2/')) {
        return 'RESTful';
    }

    // JSON数据接口
    if (request.type === 'xmlhttprequest' || request.type === 'fetch') {
        return 'JSON API';
    }

    return 'Other';
}

// 解析请求参数
function parseRequestParams(request) {
    const params = {};

    try {
        const url = new URL(request.url);
        // Query参数
        url.searchParams.forEach((value, key) => {
            params[key] = value;
        });

        // POST请求体
        if (request.requestBody) {
            if (request.requestBody.formData) {
                // FormData对象不能直接序列化，需要转换
                params.formData = {};
                Object.keys(request.requestBody.formData).forEach(key => {
                    params.formData[key] = request.requestBody.formData[key];
                });
            }
            if (request.requestBody.raw) {
                try {
                    if (request.requestBody.raw[0] && request.requestBody.raw[0].bytes) {
                        const decoder = new TextDecoder('utf-8');
                        const bodyText = decoder.decode(request.requestBody.raw[0].bytes);
                        try {
                            params.body = JSON.parse(bodyText);
                        } catch (e) {
                            params.body = bodyText;
                        }
                    }
                } catch (e) {
                    params.body = '[Binary Data]';
                }
            }
        }
    } catch (e) {
        // 忽略解析错误
    }

    return params;
}

// 监听来自popup的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'getRequests') {
        // 按时间戳排序（最新的在前）
        const sortedRequests = [...capturedRequests].sort((a, b) => {
            const timeA = new Date(a.timestamp).getTime();
            const timeB = new Date(b.timestamp).getTime();
            return timeB - timeA; // 降序
        });

        // 增强请求数据
        const enhancedRequests = sortedRequests.map(req => {
            const apiType = detectApiType(req);
            const params = parseRequestParams(req);

            return {
                ...req,
                apiType,
                params
            };
        });

        chrome.storage.local.get(['requests', 'stats'], (data) => {
            sendResponse({
                requests: enhancedRequests,
                stats: data.stats || requestStats,
                isMonitoring: isMonitoring
            });
        });
        return true;
    }

    if (request.action === 'clearData' || request.action === 'clearRequests') {
        capturedRequests = [];
        apiResponses.clear();
        requestStats = {
            total: 0,
            success: 0,
            error: 0,
            byType: {},
            types: {}
        };
        chrome.storage.local.set({ requests: [], stats: requestStats });
        sendResponse({ success: true });
    }

    // 切换监控
    if (request.action === 'toggleMonitoring') {
        isMonitoring = request.enabled;
        chrome.storage.local.set({ isMonitoring });
        sendResponse({ success: true, isMonitoring });
    }

    // 开始监控
    if (request.action === 'startMonitoring') {
        isMonitoring = true;
        chrome.storage.local.set({ isMonitoring: true });
        sendResponse({ success: true, isMonitoring: true });
    }

    // 停止监控
    if (request.action === 'stopMonitoring') {
        isMonitoring = false;
        chrome.storage.local.set({ isMonitoring: false });
        sendResponse({ success: true, isMonitoring: false });
    }

    // 获取监控状态
    if (request.action === 'getMonitoringStatus') {
        sendResponse({ isMonitoring: isMonitoring });
    }

    // 切换Debugger
    if (request.action === 'toggleDebugger') {
        debuggerEnabled = request.enabled;
        chrome.storage.local.set({ debuggerEnabled });

        if (debuggerEnabled) {
            // 获取当前活动标签页
            chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
                if (tabs[0]) {
                    const tabId = tabs[0].id;

                    chrome.debugger.attach({ tabId }, "1.3", () => {
                        if (chrome.runtime.lastError) {
                            console.error('Debugger attach failed:', chrome.runtime.lastError);
                            sendResponse({ success: false, error: chrome.runtime.lastError.message });
                            return;
                        }

                        // 启用Network domain
                        chrome.debugger.sendCommand({ tabId }, "Network.enable", {}, () => {
                            if (chrome.runtime.lastError) {
                                console.error('Network.enable failed:', chrome.runtime.lastError);
                                sendResponse({ success: false, error: chrome.runtime.lastError.message });
                            } else {
                                console.log('Debugger attached and Network enabled');
                                sendResponse({ success: true });
                            }
                        });
                    });
                } else {
                    sendResponse({ success: false, error: 'No active tab found' });
                }
            });
        } else {
            // 分离所有debugger
            chrome.tabs.query({}, (tabs) => {
                tabs.forEach(tab => {
                    chrome.debugger.detach({ tabId: tab.id }).catch(() => { });
                });
            });
            sendResponse({ success: true });
        }
        return true;
    }

    // 获取API响应数据
    if (request.action === 'getApiResponse') {
        const requestId = request.requestId;
        const responseData = apiResponses.get(requestId);
        sendResponse({ responseData });
    }
});

// Debugger事件监听
chrome.debugger.onEvent.addListener((source, method, params) => {
    if (!debuggerEnabled) return;

    // 响应接收完成
    if (method === 'Network.responseReceived') {
        const requestId = params.requestId;
        const response = params.response;

        // 使用URL匹配请求（因为requestId可能不一致）
        const request = capturedRequests.find(r => {
            // 精确匹配URL
            if (r.url === response.url) return true;

            // 如果URL有查询参数，尝试匹配基础URL
            try {
                const reqUrl = new URL(r.url);
                const resUrl = new URL(response.url);
                return reqUrl.origin + reqUrl.pathname === resUrl.origin + resUrl.pathname;
            } catch (e) {
                return false;
            }
        });

        if (request) {
            request.responseData = request.responseData || {}; // 确保 responseData 存在
            request.responseData.status = response.status;
            request.responseData.statusText = response.statusText;
            request.responseData.headers = response.headers;
            request.responseData.mimeType = response.mimeType;
            request.status = response.status;

            chrome.storage.local.set({ requests: capturedRequests });
        }
    }

    // 加载完成，获取响应体
    if (method === 'Network.loadingFinished') {
        const requestId = params.requestId;

        // 获取响应体
        chrome.debugger.sendCommand(
            source,
            'Network.getResponseBody',
            { requestId },
            (result) => {
                if (chrome.runtime.lastError) {
                    return;
                }

                if (result && result.body) {
                    // 再次查找请求（使用最近的匹配）
                    // 查找最近的、有status但没有body的请求
                    const recentRequests = capturedRequests.slice(-20); // 限制搜索范围，提高效率
                    const request = recentRequests.reverse().find(r =>
                        r.responseData && r.responseData.status && !r.responseData.body
                    );

                    if (request) {
                        request.responseData.body = result.body;
                        request.hasResponse = true;

                        chrome.storage.local.set({ requests: capturedRequests });
                    }
                }
            }
        );
    }
});

// Debugger分离事件
chrome.debugger.onDetach.addListener((source, reason) => {
    debuggerEnabled = false;
    chrome.storage.local.set({ debuggerEnabled: false });
    console.log('Debugger detached:', reason);
});

// 初始化
chrome.runtime.onInstalled.addListener(() => {
    console.log('Web Analyzer Extension installed');
    chrome.storage.local.set({ requests: [], stats: requestStats });
});

// 点击扩展图标时打开侧边栏
chrome.action.onClicked.addListener((tab) => {
    chrome.sidePanel.open({ tabId: tab.id });
});
