import { generateCurlCommand, generatePostmanCollection, downloadJson, formatJson } from '../utils/formatters.js';
import { copyToClipboard, showToast } from '../utils/clipboard.js';

export class RequestDetailModal {
    constructor(modalId) {
        this.modal = document.getElementById(modalId);
        this.currentRequest = null;
        this.debuggerEnabled = false;

        this.initElements();
        this.initListeners();
    }

    initElements() {
        // 模态框元素
        this.closeBtn = this.modal.querySelector('.close-btn');
        this.modalUrl = document.getElementById('modalUrl');
        this.modalTitle = document.getElementById('modalTitle');

        // Tab按钮
        this.tabBtns = this.modal.querySelectorAll('.modal-tab-btn');
        this.tabPanes = this.modal.querySelectorAll('.modal-tab-pane');

        // 内容区域
        this.requestHeaders = document.getElementById('requestHeaders');
        this.requestBody = document.getElementById('requestBody');
        this.responseStatus = document.getElementById('responseStatus');
        this.responseHeaders = document.getElementById('responseHeaders');
        this.responseBody = document.getElementById('responseBody');

        // 测试区域
        this.testUrl = document.getElementById('testUrl');
        this.testMethod = document.getElementById('testMethod');
        this.testHeaders = document.getElementById('testHeaders');
        this.testBody = document.getElementById('testBody');
        this.testResult = document.getElementById('testResult');
        this.testStatus = document.getElementById('testStatus');
        this.sendTestBtn = document.getElementById('sendTestBtn');

        // 底部按钮
        this.copyResponseBtn = document.getElementById('copyResponseBtn');
        this.copyCurlBtn = document.getElementById('copyCurlBtn');
        this.exportPostmanBtn = document.getElementById('exportPostmanBtn');
    }

    initListeners() {
        // 关闭按钮
        this.closeBtn.addEventListener('click', () => this.close());

        // 点击外部关闭
        window.addEventListener('click', (e) => {
            if (e.target === this.modal) {
                this.close();
            }
        });

        // Tab切换
        this.tabBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                const tabName = btn.dataset.tab;
                this.switchTab(tabName);
            });
        });

        // 复制响应
        if (this.copyResponseBtn) {
            this.copyResponseBtn.addEventListener('click', async () => {
                if (!this.currentRequest || !this.currentRequest.responseData || !this.currentRequest.responseData.body) {
                    showToast('没有可复制的响应数据', 'error');
                    return;
                }
                const success = await copyToClipboard(this.currentRequest.responseData.body);
                if (success) {
                    showToast('响应已复制到剪贴板');
                } else {
                    showToast('复制失败', 'error');
                }
            });
        }

        // 复制cURL
        if (this.copyCurlBtn) {
            this.copyCurlBtn.addEventListener('click', async () => {
                if (!this.currentRequest) return;
                const curl = generateCurlCommand(this.currentRequest);
                const success = await copyToClipboard(curl);
                if (success) {
                    showToast('cURL已复制到剪贴板');
                } else {
                    showToast('复制失败', 'error');
                }
            });
        }

        // 导出Postman
        if (this.exportPostmanBtn) {
            this.exportPostmanBtn.addEventListener('click', () => {
                if (!this.currentRequest) return;
                const collection = generatePostmanCollection(this.currentRequest);
                downloadJson(collection, `postman_collection_${this.currentRequest.id}.json`);
                showToast('Postman集合已导出');
            });
        }

        // 发送测试请求
        if (this.sendTestBtn) {
            this.sendTestBtn.addEventListener('click', () => this.sendTestRequest());
        }
    }

    setDebuggerEnabled(enabled) {
        this.debuggerEnabled = enabled;
    }

    open(request) {
        this.currentRequest = request;
        this.modal.style.display = 'block';
        this.render();
        this.switchTab('modal-request'); // 默认显示请求Tab
    }

    close() {
        this.modal.style.display = 'none';
        this.currentRequest = null;
    }

    switchTab(tabName) {
        this.tabBtns.forEach(btn => {
            if (btn.dataset.tab === tabName) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        });

        this.tabPanes.forEach(pane => {
            if (pane.id === tabName) {
                pane.classList.add('active');
            } else {
                pane.classList.remove('active');
            }
        });
    }

    render() {
        if (!this.currentRequest) return;

        const req = this.currentRequest;

        // 标题和URL
        this.modalTitle.textContent = `${req.method} API详情`;
        this.modalUrl.textContent = req.url;

        // 1. 请求信息
        this.renderRequestInfo(req);

        // 2. 响应信息
        this.renderResponseInfo(req);

        // 3. 测试信息
        this.renderTestInfo(req);
    }

    renderRequestInfo(req) {
        // Headers
        let headersHTML = '';
        if (req.requestHeaders) {
            headersHTML = Object.entries(req.requestHeaders)
                .map(([key, value]) => `${key}: ${value}`)
                .join('\n');
        }
        this.requestHeaders.textContent = headersHTML || 'No headers available';

        // Body
        let body = '';
        if (req.requestBody) {
            body = typeof req.requestBody === 'string' ?
                req.requestBody :
                JSON.stringify(req.requestBody, null, 2);
        }
        this.requestBody.textContent = body || 'No body';
    }

    renderResponseInfo(req) {
        const responseData = req.responseData || {};

        // Status
        this.responseStatus.textContent = responseData.status || req.status || 'N/A';

        // Headers
        if (responseData.headers && Object.keys(responseData.headers).length > 0) {
            this.responseHeaders.textContent = Object.entries(responseData.headers)
                .map(([k, v]) => `${k}: ${v}`)
                .join('\n');
        } else {
            this.responseHeaders.textContent = 'No headers';
        }

        // Body
        if (responseData.body) {
            this.responseBody.textContent = formatJson(responseData.body);
        } else if (!this.debuggerEnabled) {
            this.responseBody.textContent = '💡 需要启用详细模式才能查看响应体\n\n点击顶部"🔬 详细"按钮，然后刷新页面';
        } else {
            this.responseBody.textContent = 'No response body\n\n已启用详细模式，请刷新页面重新捕获';
        }
    }

    renderTestInfo(req) {
        this.testUrl.value = req.url;
        this.testMethod.value = req.method || 'GET';
        this.testHeaders.value = JSON.stringify(req.requestHeaders || {}, null, 2);

        let body = '';
        if (req.requestBody) {
            body = typeof req.requestBody === 'string' ?
                req.requestBody :
                JSON.stringify(req.requestBody, null, 2);
        }
        this.testBody.value = body;
        this.testResult.textContent = '等待发送请求...';
        if (this.testStatus) this.testStatus.style.display = 'none';
    }

    async sendTestRequest() {
        const url = this.testUrl.value;
        const method = this.testMethod.value;
        const headersText = this.testHeaders.value;
        const body = this.testBody.value;

        this.testResult.textContent = '⏳ 发送中...';
        this.testStatus.style.display = 'none';

        try {
            const headers = JSON.parse(headersText || '{}');
            const options = { method, headers };

            if (body && method !== 'GET') {
                options.body = body;
            }

            const response = await fetch(url, options);
            const data = await response.text();

            // 显示状态
            this.testStatus.textContent = `${response.status} ${response.statusText}`;
            this.testStatus.style.display = 'inline-block';
            this.testStatus.className = 'status-badge ' + (response.ok ? 'success' : 'error');

            // 显示结果
            this.testResult.textContent = formatJson(data);
        } catch (error) {
            this.testStatus.style.display = 'none';
            this.testResult.textContent = `Error: ${error.message}`;
        }
    }
}
