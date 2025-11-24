import { RequestList } from './components/RequestList.js';
import { RequestDetailModal } from './components/RequestDetailModal.js';
import { Statistics } from './components/Statistics.js';
import { downloadJson } from './utils/formatters.js';

// 全局状态
let allRequests = [];
let isMonitoring = true;
let debuggerEnabled = false;

// 组件实例
let requestList;
let requestDetailModal;
let statistics;

// 初始化
document.addEventListener('DOMContentLoaded', () => {
    // 初始化组件
    requestDetailModal = new RequestDetailModal('apiModal');

    requestList = new RequestList('requestsList', (requestId) => {
        const request = allRequests.find(r => r.id === requestId);
        if (request) {
            requestDetailModal.open(request);
        }
    });

    statistics = new Statistics();

    // 加载初始数据
    loadMonitoringStatus();
    loadDebuggerStatus();
    loadRequests();

    // 设置全局事件监听
    setupGlobalListeners();

    // 定期刷新
    setInterval(loadRequests, 2000);
});

// 加载请求数据
async function loadRequests() {
    const result = await chrome.storage.local.get(['requests']);
    const newRequests = result.requests || [];

    // 检查是否有更新
    if (JSON.stringify(newRequests) !== JSON.stringify(allRequests)) {
        allRequests = newRequests;
        filterAndRender();
    }
}

// 过滤并渲染
function filterAndRender() {
    const searchTerm = document.getElementById('searchInput').value.toLowerCase();
    const typeFilter = document.getElementById('typeFilter').value;

    const filtered = allRequests.filter(req => {
        const matchesSearch = !searchTerm ||
            (req.url && req.url.toLowerCase().includes(searchTerm)) ||
            (req.method && req.method.toLowerCase().includes(searchTerm));

        const matchesType = !typeFilter || req.type === typeFilter;

        return matchesSearch && matchesType;
    });

    // 按时间倒序
    filtered.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    requestList.render(filtered);
    statistics.update(allRequests);
}

// 加载监控状态
async function loadMonitoringStatus() {
    const result = await chrome.storage.local.get(['isMonitoring']);
    isMonitoring = result.isMonitoring !== false; // 默认为true
    updateMonitorUI();
}

// 加载Debugger状态
async function loadDebuggerStatus() {
    const result = await chrome.storage.local.get(['debuggerEnabled']);
    debuggerEnabled = result.debuggerEnabled || false;
    requestDetailModal.setDebuggerEnabled(debuggerEnabled);
    updateDebuggerUI();
}

// 更新监控UI
function updateMonitorUI() {
    const btn = document.getElementById('monitorToggle');
    const icon = document.getElementById('monitorIcon');
    const text = document.getElementById('monitorText');

    if (isMonitoring) {
        btn.classList.remove('stopped');
        icon.textContent = '⏸️';
        text.textContent = '停止';
    } else {
        btn.classList.add('stopped');
        icon.textContent = '▶️';
        text.textContent = '开始';
    }
}

// 更新Debugger UI
function updateDebuggerUI() {
    const btn = document.getElementById('debuggerToggle');

    if (debuggerEnabled) {
        btn.classList.add('active');
    } else {
        btn.classList.remove('active');
    }
}

// 切换监控
async function toggleMonitoring() {
    isMonitoring = !isMonitoring;
    updateMonitorUI();

    chrome.runtime.sendMessage({
        action: 'toggleMonitoring',
        enabled: isMonitoring
    });
}

// 切换Debugger
async function toggleDebugger() {
    // 立即更新UI状态提供反馈
    const newStatus = !debuggerEnabled;
    debuggerEnabled = newStatus;
    updateDebuggerUI();

    try {
        const response = await chrome.runtime.sendMessage({
            action: 'toggleDebugger',
            enabled: newStatus
        });

        if (!response || !response.success) {
            // 失败回滚
            debuggerEnabled = !newStatus;
            updateDebuggerUI();
            alert('切换详细模式失败: ' + (response?.error || '未知错误'));
        } else {
            requestDetailModal.setDebuggerEnabled(debuggerEnabled);
            if (debuggerEnabled) {
                alert('✅ 详细模式已启用，请刷新页面以捕获完整响应');
            }
        }
    } catch (e) {
        // 异常回滚
        debuggerEnabled = !newStatus;
        updateDebuggerUI();
        alert('操作失败: ' + e.message);
    }
}

// 清除数据
async function clearData() {
    if (confirm('确定要清除所有捕获的数据吗？')) {
        await chrome.runtime.sendMessage({ action: 'clearData' });
        allRequests = [];
        filterAndRender();
    }
}

// 导出数据
function exportData() {
    const data = {
        exportTime: new Date().toISOString(),
        requests: allRequests
    };
    downloadJson(data, `web-analyzer-export-${Date.now()}.json`);
}

// 设置全局监听器
function setupGlobalListeners() {
    // 搜索和过滤
    document.getElementById('searchInput').addEventListener('input', filterAndRender);
    document.getElementById('typeFilter').addEventListener('change', filterAndRender);

    // 顶部按钮
    document.getElementById('monitorToggle').addEventListener('click', toggleMonitoring);
    document.getElementById('debuggerToggle').addEventListener('click', toggleDebugger);
    document.getElementById('clearBtn').addEventListener('click', clearData);
    document.getElementById('exportBtn').addEventListener('click', exportData);

    // Tab切换
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabPanes = document.querySelectorAll('.tab-pane');

    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            // 移除所有active
            tabBtns.forEach(b => b.classList.remove('active'));
            tabPanes.forEach(p => p.classList.remove('active'));

            // 激活当前
            btn.classList.add('active');
            const tabName = btn.dataset.tab;
            document.getElementById(tabName).classList.add('active');
        });
    });
}
