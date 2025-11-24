// 格式化工具函数

// 截断URL
export function truncateUrl(url, maxLength = 60) {
    if (!url) return '';
    if (url.length <= maxLength) return url;
    return url.substring(0, maxLength) + '...';
}

// 格式化时间
export function formatTime(isoString) {
    const date = new Date(isoString);
    return date.toLocaleTimeString();
}

// 格式化JSON
export function formatJson(jsonString) {
    try {
        const parsed = JSON.parse(jsonString);
        return JSON.stringify(parsed, null, 2);
    } catch (e) {
        return jsonString;
    }
}

// 生成cURL命令
export function generateCurlCommand(request) {
    let curl = `curl -X ${request.method} '${request.url}'`;

    if (request.requestHeaders) {
        Object.entries(request.requestHeaders).forEach(([key, value]) => {
            curl += ` \\\n  -H '${key}: ${value}'`;
        });
    }

    if (request.requestBody) {
        let body = request.requestBody;
        if (typeof body !== 'string') {
            body = JSON.stringify(body);
        }
        // 转义单引号
        body = body.replace(/'/g, "'\\''");
        curl += ` \\\n  -d '${body}'`;
    }

    return curl;
}

// 生成Postman集合
export function generatePostmanCollection(request) {
    const url = new URL(request.url);

    return {
        info: {
            name: "Web Analyzer Export",
            schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
        },
        item: [{
            name: url.pathname,
            request: {
                method: request.method,
                header: Object.entries(request.requestHeaders || {}).map(([key, value]) => ({
                    key,
                    value,
                    type: "text"
                })),
                url: {
                    raw: request.url,
                    protocol: url.protocol.replace(':', ''),
                    host: url.host.split('.'),
                    path: url.pathname.split('/').filter(p => p),
                    query: Array.from(url.searchParams).map(([key, value]) => ({
                        key,
                        value
                    }))
                },
                body: request.requestBody ? {
                    mode: "raw",
                    raw: typeof request.requestBody === 'string' ? request.requestBody : JSON.stringify(request.requestBody, null, 2)
                } : undefined
            },
            response: []
        }]
    };
}

// 下载JSON文件
export function downloadJson(data, filename) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}
