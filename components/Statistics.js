export class Statistics {
    constructor() {
        this.totalEl = document.getElementById('totalRequests');
        this.successEl = document.getElementById('successRequests');
        this.errorEl = document.getElementById('errorRequests');
        this.chartEl = document.getElementById('typeChart');
    }

    update(requests) {
        const stats = {
            total: requests.length,
            success: 0,
            error: 0,
            types: {}
        };

        requests.forEach(req => {
            // Count success/error
            if (req.status && req.status >= 200 && req.status < 400) {
                stats.success++;
            } else if (req.status && req.status >= 400) {
                stats.error++;
            }

            // Count types
            const type = req.type || 'unknown';
            stats.types[type] = (stats.types[type] || 0) + 1;
        });

        this.render(stats);
    }

    render(stats) {
        if (this.totalEl) this.totalEl.textContent = stats.total;
        if (this.successEl) this.successEl.textContent = stats.success;
        if (this.errorEl) this.errorEl.textContent = stats.error;

        this.renderChart(stats.types);
    }

    renderChart(types) {
        if (!this.chartEl) return;

        const total = Object.values(types).reduce((a, b) => a + b, 0);
        if (total === 0) {
            this.chartEl.innerHTML = '<div class="empty-chart">暂无数据</div>';
            return;
        }

        const bars = Object.entries(types).map(([type, count]) => {
            const percentage = (count / total) * 100;
            return `
                <div class="chart-bar-container">
                    <div class="chart-label">${type} (${count})</div>
                    <div class="chart-bar-bg">
                        <div class="chart-bar-fill" style="width: ${percentage}%"></div>
                    </div>
                </div>
            `;
        }).join('');

        this.chartEl.innerHTML = bars;
    }
}
