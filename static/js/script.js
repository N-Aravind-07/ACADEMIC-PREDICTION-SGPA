document.addEventListener('DOMContentLoaded', () => {
    // Tab Navigation Switcher
    const navLinks = document.querySelectorAll('.nav-links li');
    const tabPanes = document.querySelectorAll('.tab-pane');

    navLinks.forEach(link => {
        link.addEventListener('click', () => {
            navLinks.forEach(l => l.classList.remove('active'));
            tabPanes.forEach(t => t.classList.remove('active'));

            link.classList.add('active');
            const target = link.getAttribute('data-target');
            document.getElementById(target).classList.add('active');

            // Lazy load contents based on tab
            if (target === 'insights') fetchHistory();
            if (target === 'dataset') fetchDataset();
            if (target === 'algorithm') {
                fetchMetrics();
                renderCharts();
            }
            if (target === 'comparison') {
                renderComparison();
            }
        });
    });

    // Prediction Form Submission
    const form = document.getElementById('prediction-form');
    let lastFeatures = null;
    let modelCoefficients = null;
    let baseIntercept = 4.0; // Fallback

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const features = {
            screen_time: document.getElementById('screen_time').value,
            study_hours: document.getElementById('study_hours').value,
            sleep_hours: document.getElementById('sleep_hours').value,
            social_media: document.getElementById('social_media').value,
            gaming: document.getElementById('gaming').value,
            attendance: document.getElementById('attendance').value
        };

        lastFeatures = features;

        // Sync what-if slider
        const whatIfSlider = document.getElementById('what-if-slider');
        whatIfSlider.value = features.screen_time;
        document.getElementById('what-if-val').innerText = features.screen_time;

        try {
            const response = await fetch('/api/predict', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(features)
            });

            const data = await response.json();
            if (response.ok) {
                updateOutput(data.sgpa, data.category, data.recommendation, data.goal_prediction);
                document.getElementById('what-if-sgpa').innerText = data.sgpa;
            } else {
                alert('Error: ' + data.error);
            }
        } catch (err) {
            console.error(err);
        }
    });

    // Ring Animation and Data Updates
    function updateOutput(sgpa, category, recommendation, goal_prediction) {
        const valueElement = document.getElementById('sgpa-value');
        const circle = document.querySelector('.progress-ring__circle');
        const radius = circle.r.baseVal.value;
        const circumference = radius * 2 * Math.PI;

        circle.style.strokeDasharray = `${circumference} ${circumference}`;

        // Value mapping (SGPA 0 to 10 mapped to percentage)
        const percent = (sgpa / 10) * 100;
        const offset = circumference - (percent / 100) * circumference;

        // Animate count and circle
        circle.style.strokeDashoffset = offset;
        valueElement.innerText = sgpa;

        let color = '#ff3366'; // Needs Improvement
        if (sgpa >= 8.5) color = '#00ffcc'; // Excellent
        else if (sgpa >= 7.0) color = '#6c5ce7'; // Good
        else if (sgpa >= 6.0) color = '#feca57'; // Average

        circle.style.stroke = color;
        document.getElementById('sgpa-category').innerText = category;
        document.getElementById('sgpa-category').style.color = color;
        document.getElementById('sgpa-recommendation').innerText = recommendation;

        const goalEl = document.getElementById('goal-prediction');
        if (goal_prediction) {
            goalEl.style.display = 'block';
            goalEl.innerText = goal_prediction;
        } else {
            goalEl.style.display = 'none';
        }
    }

    // What-If Slider Logic
    const whatIfSlider = document.getElementById('what-if-slider');
    whatIfSlider.addEventListener('input', async (e) => {
        const val = e.target.value;
        document.getElementById('what-if-val').innerText = val;

        if (!lastFeatures) return; // Predict first

        // Update client side dynamically by copying features
        const tempFeatures = { ...lastFeatures, screen_time: val };

        // Could call API or calculate locally. Calling API for consistency since it is lightweight.
        try {
            const response = await fetch('/api/predict', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(tempFeatures)
            });
            const data = await response.json();
            if (response.ok) {
                document.getElementById('what-if-sgpa').innerText = data.sgpa;
            }
        } catch (e) {
            console.error('Error during what-if analysis');
        }
    });

    // Fetch Insights
    async function fetchHistory() {
        const tableBody = document.querySelector('#history-table tbody');
        try {
            const response = await fetch('/api/history');
            const data = await response.json();
            tableBody.innerHTML = '';
            data.forEach(row => {
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td>${new Date(row.timestamp).toLocaleString()}</td>
                    <td>${row.screen_time}</td>
                    <td>${row.study_hours}</td>
                    <td>${row.attendance}%</td>
                    <td style="font-weight: bold; color: var(--accent)">${row.predicted_sgpa}</td>
                    <td>${row.category}</td>
                `;
                tableBody.appendChild(tr);
            });
        } catch (e) { console.error('Error fetching history'); }
    }

    // Fetch Dataset
    async function fetchDataset() {
        const tableBody = document.querySelector('#dataset-table tbody');
        try {
            const response = await fetch('/api/dataset');
            const data = await response.json();
            tableBody.innerHTML = '';
            data.forEach(row => {
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td>${row.Screen_Time}</td>
                    <td>${row.Study_Hours}</td>
                    <td>${row.Sleep_Hours}</td>
                    <td>${row.Social_Media}</td>
                    <td>${row.Gaming_Hours}</td>
                    <td>${row.Attendance}</td>
                    <td>${row.SGPA}</td>
                `;
                tableBody.appendChild(tr);
            });
        } catch (e) { console.error('Error fetching dataset'); }
    }

    // CSV Upload
    document.getElementById('upload-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fileInput = document.getElementById('csv-file');
        const formData = new FormData();
        formData.append('file', fileInput.files[0]);

        try {
            const response = await fetch('/api/upload', {
                method: 'POST',
                body: formData
            });
            const result = await response.json();
            document.getElementById('upload-status').innerText = result.message || result.error;
            if (response.ok) fetchDataset();
        } catch (err) {
            console.error(err);
        }
    });

    // Fetch Metrics for DB
    let metricsData = null;
    async function fetchMetrics() {
        if (metricsData) return; // Cache locally
        try {
            const response = await fetch('/api/metrics');
            metricsData = await response.json();

            document.getElementById('r2-score').innerText = metricsData.metrics['Linear Regression'].r2.toFixed(3);
            document.getElementById('mse-score').innerText = metricsData.metrics['Linear Regression'].mse.toFixed(3);
            document.getElementById('acc-score').innerText = metricsData.metrics['Linear Regression'].accuracy.toFixed(1) + '%';
        } catch (e) { console.error('Error metric'); }
    }

    // Charting Configurations
    let featureChartMap = null;
    let trendChartMap = null;
    let comparisonChartMap = null;

    function renderCharts() {
        if (featureChartMap) return; // Avoid recreating

        // Fetch real coefficients from trained model
        const cf = metricsData.coefficients || {};
        const featLabels = ['Study', 'Sleep', 'Attendance', 'Screen Time', 'Social', 'Gaming'];
        const featData = [
            cf['Study_Hours'] || 0.35,
            cf['Sleep_Hours'] || 0.1,
            cf['Attendance'] || 0.02,
            cf['Screen_Time'] || -0.1,
            cf['Social_Media'] || -0.1,
            cf['Gaming_Hours'] || -0.1
        ];

        // Assign colors based on positive/negative impact
        const bgColors = featData.map(v => v >= 0 ? 'rgba(0, 229, 255, 0.8)' : 'rgba(255, 46, 147, 0.8)');

        const ctxF = document.getElementById('featureChart').getContext('2d');
        featureChartMap = new Chart(ctxF, {
            type: 'bar',
            data: {
                labels: featLabels,
                datasets: [{
                    label: 'Impact Weight (Coefficient)',
                    data: featData,
                    backgroundColor: bgColors
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: {
                        beginAtZero: true,
                        grid: { color: 'rgba(255,255,255,0.05)' },
                        ticks: { color: '#94A3B8' }
                    },
                    x: {
                        grid: { display: false },
                        ticks: { color: '#94A3B8' }
                    }
                },
                color: '#F8FAFC'
            }
        });

        // Trend graph (Screen time vs sgpa trend mapping)
        const ctxT = document.getElementById('trendChart').getContext('2d');
        trendChartMap = new Chart(ctxT, {
            type: 'line',
            data: {
                labels: [0, 2, 4, 6, 8, 10, 12, 14],
                datasets: [{
                    label: 'Avg SGPA Trend vs Screen Time',
                    data: [9.5, 9.2, 8.8, 8.3, 7.5, 6.8, 5.9, 5.0],
                    borderColor: '#00E5FF',
                    backgroundColor: 'rgba(0, 229, 255, 0.2)',
                    fill: true,
                    tension: 0.4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: {
                        beginAtZero: false,
                        min: 4, max: 10,
                        grid: { color: 'rgba(255,255,255,0.05)' },
                        ticks: { color: '#94A3B8' }
                    },
                    x: {
                        ticks: { color: '#94A3B8' }
                    }
                },
                color: '#F8FAFC'
            }
        });
    }

    async function renderComparison() {
        if (comparisonChartMap) return;
        if (!metricsData) await fetchMetrics();

        const ctxC = document.getElementById('comparisonChart').getContext('2d');
        const labels = ['Linear Regression', 'Decision Tree', 'Random Forest'];
        const r2s = [
            metricsData.metrics['Linear Regression'].r2,
            metricsData.metrics['Decision Tree'].r2,
            metricsData.metrics['Random Forest'].r2
        ];
        const accs = [
            metricsData.metrics['Linear Regression'].accuracy,
            metricsData.metrics['Decision Tree'].accuracy,
            metricsData.metrics['Random Forest'].accuracy
        ];

        comparisonChartMap = new Chart(ctxC, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [
                    {
                        label: 'Accuracy %',
                        data: accs,
                        backgroundColor: 'rgba(0, 229, 255, 0.8)'
                    },
                    {
                        label: 'R² Score (x100)',
                        data: r2s.map(v => v * 100),
                        backgroundColor: 'rgba(255, 46, 147, 0.8)'
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: {
                        beginAtZero: true,
                        max: 100,
                        grid: { color: 'rgba(255,255,255,0.05)' },
                        ticks: { color: '#94A3B8' }
                    },
                    x: {
                        ticks: { color: '#94A3B8' }
                    }
                },
                color: '#F8FAFC'
            }
        });
    }
});
