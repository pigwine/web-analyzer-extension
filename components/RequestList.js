import { truncateUrl, formatTime } from '../utils/formatters.js';

export class RequestList {
    constructor(containerId, onViewDetails) {
        this.container = document.getElementById(containerId);
        this.onViewDetails = onViewDetails;
    }

    render(requests) {
        if (!this.container) return;

        if (requests.length === 0) {
            this.container.innerHTML = `
                <div class="empty-state">
                    <div class="empty-icon">📡</div>
                    <p>等待API请求...</p>
                    <small>请刷新页面或进行操作以捕获请求</small>
                </div>
            `;
            return;
        }

        this.container.innerHTML = requests.map(req => {
            const status = req.status || '...';
            const method = req.method || 'GET';
            const type = req.type || 'xhr';

            let statusClass = 'pending';
            if (req.status) {
                statusClass = req.status >= 200 && req.status < 300 ? 'success' : 'error';
            }

            let apiType = 'XHR';
            let apiTypeClass = 'xhr';

            if (type === 'fetch') {
                apiType = 'Fetch';
                apiTypeClass = 'fetch';
            } else if (type === 'websocket') {
                apiType = 'WS';
                apiTypeClass = 'ws';
            }

            const hasResponse = req.hasResponse ? '✓' : '';

            return `
                <div class="request-item ${statusClass}" data-request-id="${req.id}">
                    <div class="request-header">
                        <span class="request-method ${method}">${method}</span>
                        <span class="request-status">${status} ${hasResponse}</span>
                    </div>
                    <div class="request-url" title="${req.url}">${truncateUrl(req.url)}</div>
                    <div class="request-meta">
                        <span>📦 ${type}</span>
                        <span class="api-type-badge ${apiTypeClass}">${apiType}</span>
                        <span>🕐 ${formatTime(req.timestamp)}</span>
                    </div>
                    <div class="request-actions">
                        <button class="btn-detail" data-request-id="${req.id}">📋 查看详情</button>
                    </div>
                </div>
            `;
        }).join('');

        // 添加事件监听
        this.container.querySelectorAll('.btn-detail').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const requestId = btn.dataset.requestId;
                if (this.onViewDetails) {
                    this.onViewDetails(requestId);
                }
            });
        });

        // 点击整行也可以查看详情
        this.container.querySelectorAll('.request-item').forEach(item => {
            item.addEventListener('click', (e) => {
                // 如果点击的是按钮，已经在上面处理了
                if (e.target.classList.contains('btn-detail')) return;

                const requestId = item.dataset.requestId;
                if (this.onViewDetails) {
                    this.onViewDetails(requestId);
                }
            });
        });
    }
}
