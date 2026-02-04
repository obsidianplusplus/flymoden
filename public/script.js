document.addEventListener('DOMContentLoaded', () => {
    const refreshBtn = document.getElementById('refreshBtn');
    const scoreValue = document.getElementById('scoreValue');
    const ringProgress = document.querySelector('.ring-progress');
    const gradeBadge = document.getElementById('gradeBadge');
    const connectionStatus = document.getElementById('connectionStatus');
    const statusDot = connectionStatus.querySelector('.dot');

    // 阈值定义
    const RCRP_THRESHOLDS = { excellent: -80, good: -95, fair: -105 }; // > -80, > -95, > -105
    const SINR_THRESHOLDS = { excellent: 20, good: 10, fair: 0 };    // > 20, > 10, > 0

    function getQualityClass(score) {
        if (score >= 90) return 'excellent';
        if (score >= 75) return 'good';
        if (score >= 50) return 'fair';
        return 'poor';
    }

    function getColorVar(quality) {
        if (quality === 'excellent') return 'var(--success)';
        if (quality === 'good') return 'var(--primary)';
        if (quality === 'fair') return 'var(--warning)';
        return 'var(--danger)';
    }

    // 辅助函数：将数值映射到0-100的比例，用于进度条
    function calculateMetricPercent(value, min, max) {
        let percent = (value - min) / (max - min) * 100;
        return Math.min(Math.max(percent, 0), 100);
    }

    function updateMetric(id, value, type) {
        const el = document.getElementById(id);
        const bar = document.getElementById(`${id}Bar`);
        el.innerText = value;

        let percent = 0;
        let quality = 'poor';

        // 每个指标的自定义逻辑
        if (type === 'rsrp') {
            // RSRP: -140 (最小值) 到 -40 (最大值)
            const val = parseFloat(value);
            percent = calculateMetricPercent(val, -120, -50);
            if (val > RCRP_THRESHOLDS.excellent) quality = 'excellent';
            else if (val > RCRP_THRESHOLDS.good) quality = 'good';
            else if (val > RCRP_THRESHOLDS.fair) quality = 'fair';
        } else if (type === 'sinr') {
            // SINR: -10 到 30
            const val = parseFloat(value);
            percent = calculateMetricPercent(val, -5, 30);
            if (val > SINR_THRESHOLDS.excellent) quality = 'excellent';
            else if (val > SINR_THRESHOLDS.good) quality = 'good';
            else if (val > SINR_THRESHOLDS.fair) quality = 'fair';
        } else if (type === 'rsrq') {
            // RSRQ: -20 到 -3
            const val = parseFloat(value);
            percent = calculateMetricPercent(val, -20, -3);
        } else if (type === 'rssi') {
            // RSSI: -90 到 -50
            const val = parseFloat(value);
            percent = calculateMetricPercent(val, -100, -50);
        }

        bar.style.width = `${percent}%`;

        // 移除旧的类
        bar.classList.remove('bg-excellent', 'bg-good', 'bg-fair', 'bg-poor');
        // 根据质量添加新类，否则使用默认渐变
        if (quality) bar.classList.add(`bg-${quality}`);
    }

    function calculateComprehensiveScore(data) {
        const rsrp = parseFloat(data.mnet_rsrp);
        const sinr = parseFloat(data.mnet_sinr);

        // 评分算法
        // RSRP 贡献 (0-60 分)
        // -50 -> 60分
        // -120 -> 0分
        let rsrpScore = Math.max(0, Math.min(60, (rsrp + 120) * (60 / 70)));

        // SINR 贡献 (0-40 分)
        // 30 -> 40分
        // -5 -> 0分
        let sinrScore = Math.max(0, Math.min(40, (sinr + 5) * (40 / 35)));

        return Math.round(rsrpScore + sinrScore);
    }

    // 转换常量
    const NR5G_SRV = "nr5g";

    function processSignalData(data) {
        let processed = { ...data };
        const mode = data.mnet_sysmode;

        // 确保数值为数字类型
        const rsrp = parseFloat(data.mnet_rsrp || 0);
        const rsrq = parseFloat(data.mnet_rsrq || 0);
        const rssi = parseFloat(data.mnet_rssi || 0);
        const snr = parseFloat(data.mnet_snr || 0); // 仅作记录，不用于显示
        // 根据路由器的代码，sinr 显示的是原始值，而 snr 有转换逻辑。
        // 我们遵循路由器的做法，显示 mnet_sinr。

        if (mode === NR5G_SRV) {
            // 5G 逻辑
            processed.mnet_rsrp = rsrp === 0 ? 0 : (rsrp - 157).toFixed(1);
            processed.mnet_rsrq = rsrq === 0 ? 0 : ((rsrq - 1) / 2 - 43).toFixed(1);
            // 路由器计算 'snr' 但显示 'sinr'。我们假设 sinr 是正确的原始值或已在其他地方处理。
        } else {
            // 4G/LTE 逻辑
            processed.mnet_rsrp = rsrp === 0 ? 0 : (rsrp - 141).toFixed(1);
            processed.mnet_rsrq = rsrq === 0 ? 0 : ((rsrq - 40) / 2).toFixed(1);
        }

        // 通用逻辑
        processed.mnet_rssi = rssi === 0 ? 0 : (rssi - 111).toFixed(1);

        return processed;
    }

    async function fetchData() {
        refreshBtn.disabled = true;
        refreshBtn.classList.add('loading');
        statusDot.style.backgroundColor = 'var(--warning)';

        try {
            const response = await fetch('/api/data');
            const result = await response.json();

            if (result.retcode === 0 && result.data) {
                // 应用数据转换
                const data = processSignalData(result.data);

                const score = calculateComprehensiveScore(data);

                // 更新评分 UI
                scoreValue.innerText = score;
                const fullDash = 565;
                const offset = fullDash - (score / 100) * fullDash;
                ringProgress.style.strokeDashoffset = offset;

                // 更新评级/颜色
                const quality = getQualityClass(score);
                const color = getColorVar(quality);

                ringProgress.style.stroke = color;
                document.documentElement.style.setProperty('--primary', color);

                gradeBadge.innerText = quality.toUpperCase();
                gradeBadge.style.color = color;
                gradeBadge.style.boxShadow = `0 0 10px ${color}40`;

                // 更新指标
                updateMetric('rsrp', data.mnet_rsrp, 'rsrp');
                updateMetric('sinr', data.mnet_sinr, 'sinr'); // 直接使用 sinr
                updateMetric('rsrq', data.mnet_rsrq, 'rsrq');
                updateMetric('rssi', data.mnet_rssi, 'rssi');
                document.getElementById('caCount').innerText = data.mnet_ca_count || 0;

                // 状态
                statusDot.classList.add('connected');
                statusDot.style.backgroundColor = 'var(--success)';
                connectionStatus.innerHTML = `<span class="dot connected"></span> ${data.mnet_sysmode ? data.mnet_sysmode.toUpperCase() : '已连接'}`;

            } else {
                throw new Error(result.error || `返回代码: ${result.retcode}`);
            }
        } catch (error) {
            console.error(error);
            statusDot.style.backgroundColor = 'var(--danger)';
            const errorMsg = error.message === 'Failed to fetch' ? '连接失败' : error.message;
            connectionStatus.innerHTML = `<span class="dot"></span> ${errorMsg}`;
            gradeBadge.innerText = "错误";
            scoreValue.innerText = "err";
        } finally {
            refreshBtn.disabled = false;
            refreshBtn.classList.remove('loading');
        }
    }

    refreshBtn.addEventListener('click', fetchData);

    // 初始获取
    fetchData();
});
