document.addEventListener('DOMContentLoaded', () => {
    // --- Global API Backend URL Selection ---
    // Swaps endpoint target dynamically based on the current hostname.
    // Targets localhost in development and the live Render service in production.
    const BACKEND_URL = ['localhost', '127.0.0.1'].includes(window.location.hostname)
        ? 'http://127.0.0.1:8000'
        : 'https://ai-resume-analyser-18w7.onrender.com';

    // DOM Elements
    const dropzone = document.getElementById('dropzone');
    const fileInput = document.getElementById('file-input');
    const fileDetails = document.getElementById('file-details');
    const fileNameElement = document.getElementById('file-name');
    const removeFileBtn = document.getElementById('remove-file-btn');
    const jobDescriptionInput = document.getElementById('job-description');
    const analyzeBtn = document.getElementById('analyze-btn');
    
    const setupSection = document.getElementById('setup-section');
    const loadingOverlay = document.getElementById('loading-overlay');
    const resultsSection = document.getElementById('results-section');
    
    const stepExtract = document.getElementById('step-extract');
    const stepAI = document.getElementById('step-ai');
    const stepParse = document.getElementById('step-parse');
    
    const errorMessage = document.getElementById('error-message');
    const errorText = document.getElementById('error-text');
    const errorCloseBtn = document.getElementById('error-close-btn');
    
    const scoreRing = document.getElementById('score-ring');
    const scoreValue = document.getElementById('score-value');
    const scoreStatus = document.getElementById('score-status');
    const strengthsList = document.getElementById('strengths-list');
    const keywordsContainer = document.getElementById('keywords-container');
    const suggestionsList = document.getElementById('suggestions-list');
    const resetBtn = document.getElementById('reset-btn');

    // History DOM Elements
    const historyToggleBtn = document.getElementById('history-toggle-btn');
    const closeHistoryBtn = document.getElementById('close-history-btn');
    const historySidebar = document.getElementById('history-sidebar');
    const sidebarOverlay = document.getElementById('sidebar-overlay');
    const historyList = document.getElementById('history-list');

    // Theme DOM Elements
    const themeToggleBtn = document.getElementById('theme-toggle-btn');
    const themeToggleIcon = document.getElementById('theme-toggle-icon');

    let selectedFile = null;

    // --- LocalStorage Theme State Management ---
    // Manages the user's light/dark mode preference globally.
    // Reads from localStorage on init and toggles the .light-theme class on the document root
    // which swaps custom HSL variable colors in style.css.
    function initTheme() {
        const savedTheme = localStorage.getItem('theme');
        if (savedTheme === 'light') {
            document.documentElement.classList.add('light-theme');
            themeToggleIcon.textContent = '🌙';
        } else {
            document.documentElement.classList.remove('light-theme');
            themeToggleIcon.textContent = '☀️';
        }
    }

    themeToggleBtn.addEventListener('click', () => {
        const isLight = document.documentElement.classList.toggle('light-theme');
        if (isLight) {
            localStorage.setItem('theme', 'light');
            themeToggleIcon.textContent = '🌙';
        } else {
            localStorage.setItem('theme', 'dark');
            themeToggleIcon.textContent = '☀️';
        }
    });

    initTheme();

    // --- History Sidebar Drawer Logic ---
    function toggleHistorySidebar() {
        historySidebar.classList.toggle('open');
        sidebarOverlay.classList.toggle('hidden');
    }

    historyToggleBtn.addEventListener('click', toggleHistorySidebar);
    closeHistoryBtn.addEventListener('click', toggleHistorySidebar);
    sidebarOverlay.addEventListener('click', toggleHistorySidebar);

    function getHistory() {
        try {
            const data = localStorage.getItem('resume_analyser_history');
            return data ? JSON.parse(data) : [];
        } catch (e) {
            console.error("Failed to parse history from localStorage", e);
            return [];
        }
    }

    function saveHistory(historyArray) {
        try {
            localStorage.setItem('resume_analyser_history', JSON.stringify(historyArray));
        } catch (e) {
            console.error("Failed to write history to localStorage", e);
        }
    }

    function inferTargetRole(jobDescription) {
        const firstLine = jobDescription.split('\n')[0].trim();
        if (firstLine.length > 0 && firstLine.length <= 40) {
            return firstLine;
        }
        if (firstLine.length > 40) {
            return firstLine.substring(0, 37) + "...";
        }
        return "General Role";
    }

    function saveToHistory(filename, jobDescription, result) {
        const history = getHistory();
        
        let targetRole = result.target_role;
        if (!targetRole) {
            targetRole = inferTargetRole(jobDescription);
        }

        const newEntry = {
            id: Date.now().toString(),
            timestamp: new Date().toISOString(),
            filename: filename,
            target_role: targetRole,
            job_description: jobDescription,
            result: result
        };
        history.unshift(newEntry);
        if (history.length > 20) {
            history.pop();
        }
        saveHistory(history);
        loadHistoryList();
    }

    function loadHistoryList() {
        const history = getHistory();
        historyList.innerHTML = '';
        
        if (history.length === 0) {
            historyList.innerHTML = '<p class="history-empty">No past analyses saved yet.</p>';
            return;
        }
        
        history.forEach(item => {
            const div = document.createElement('div');
            div.className = 'history-item';
            div.dataset.id = item.id;
            
            const date = new Date(item.timestamp);
            const formattedDate = date.toLocaleDateString(undefined, { 
                month: 'short', 
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
            });
            
            const score = item.result.match_percentage || 0;
            let badgeClass = 'score-badge-low';
            if (score >= 80) badgeClass = 'score-badge-high';
            else if (score >= 55) badgeClass = 'score-badge-medium';
            
            div.innerHTML = `
                <div class="history-item-details">
                    <span class="history-item-name" title="${escapeHtml(item.filename)}">${escapeHtml(item.filename)}</span>
                    <div class="history-item-sub">
                        <span class="history-item-role" title="Role: ${escapeHtml(item.target_role || 'General')}">Role: ${escapeHtml(item.target_role || 'General')}</span>
                        <span class="history-item-separator">•</span>
                        <span class="history-item-date">${formattedDate}</span>
                    </div>
                </div>
                <div class="history-item-actions">
                    <span class="history-item-score-badge ${badgeClass}">${score}%</span>
                    <button type="button" class="history-delete-btn" aria-label="Delete entry">🗑️</button>
                </div>
            `;
            
            div.addEventListener('click', (e) => {
                if (e.target.closest('.history-delete-btn')) {
                    return;
                }
                loadHistoryItem(item.id);
                toggleHistorySidebar();
            });
            
            const deleteBtn = div.querySelector('.history-delete-btn');
            deleteBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                deleteHistoryItem(item.id);
            });
            
            historyList.appendChild(div);
        });
    }

    function escapeHtml(str) {
        return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
    }

    function deleteHistoryItem(id) {
        let history = getHistory();
        history = history.filter(item => item.id !== id);
        saveHistory(history);
        loadHistoryList();
    }

    function loadHistoryItem(id) {
        const history = getHistory();
        const item = history.find(item => item.id === id);
        if (!item) return;
        
        // Mock selectedFile to load the saved details
        selectedFile = { name: item.filename };
        fileNameElement.textContent = item.filename;
        dropzone.querySelector('.dropzone-content').classList.add('hidden');
        fileDetails.classList.remove('hidden');
        
        jobDescriptionInput.value = item.job_description;
        validateForm();
        
        errorMessage.classList.add('hidden');
        setupSection.classList.add('hidden');
        loadingOverlay.classList.add('hidden');
        
        renderResults(item.result);
    }

    // Initialize list load
    loadHistoryList();

    // --- File Uploader Lifecycle & Logic ---
    // Manages uploader dropzone event states (dragover highlight snapshots), Browse file clicks,
    // validation (ensuring files are PDFs), name rendering on attachment, and clear inputs resets.
    
    // Drag & Drop event handlers
    ['dragenter', 'dragover'].forEach(eventName => {
        dropzone.addEventListener(eventName, (e) => {
            e.preventDefault();
            dropzone.classList.add('dragover');
        }, false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
        dropzone.addEventListener(eventName, (e) => {
            e.preventDefault();
            dropzone.classList.remove('dragover');
        }, false);
    });

    dropzone.addEventListener('drop', (e) => {
        const dt = e.dataTransfer;
        const files = dt.files;
        if (files.length > 0) {
            handleFile(files[0]);
        }
    });

    // Browse click handler
    dropzone.addEventListener('click', (e) => {
        // Prevent trigger loop when clicking inner interactive buttons
        if (e.target.closest('#remove-file-btn') || e.target.closest('#file-details')) {
            return;
        }
        fileInput.click();
    });

    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            handleFile(e.target.files[0]);
        }
    });

    function handleFile(file) {
        if (!file.name.toLowerCase().endsWith('.pdf')) {
            showError("Only PDF files are supported.");
            return;
        }
        
        selectedFile = file;
        fileNameElement.textContent = file.name;
        
        // Show file details, hide prompt
        dropzone.querySelector('.dropzone-content').classList.add('hidden');
        fileDetails.classList.remove('hidden');
        
        validateForm();
    }

    // Remove file handler
    removeFileBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        clearFile();
    });

    function clearFile() {
        selectedFile = null;
        fileInput.value = '';
        dropzone.querySelector('.dropzone-content').classList.remove('hidden');
        fileDetails.classList.add('hidden');
        validateForm();
    }

    // --- Form Validation ---
    function validateForm() {
        const jdFilled = jobDescriptionInput.value.trim().length > 0;
        const fileSelected = selectedFile !== null;
        
        analyzeBtn.disabled = !(jdFilled && fileSelected);
    }

    jobDescriptionInput.addEventListener('input', validateForm);

    // --- Error UI handler ---
    function showError(message) {
        errorText.textContent = message;
        errorMessage.classList.remove('hidden');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    errorCloseBtn.addEventListener('click', () => {
        errorMessage.classList.add('hidden');
    });

    // --- Loading Step Transitions ---
    let stepTimers = [];
    
    function startLoadingTransitions() {
        // Clear past timers
        stepTimers.forEach(clearTimeout);
        stepTimers = [];
        
        // Reset steps UI
        [stepExtract, stepAI, stepParse].forEach(el => {
            el.classList.remove('active', 'completed');
        });
        
        stepExtract.classList.add('active');
        
        // Timer for Step 2
        stepTimers.push(setTimeout(() => {
            stepExtract.classList.remove('active');
            stepExtract.classList.add('completed');
            stepAI.classList.add('active');
        }, 1500));
        
        // Timer for Step 3
        stepTimers.push(setTimeout(() => {
            stepAI.classList.remove('active');
            stepAI.classList.add('completed');
            stepParse.classList.add('active');
        }, 3500));
    }
    
    function stopLoadingTransitions() {
        stepTimers.forEach(clearTimeout);
        stepTimers = [];
    }

    // --- API Request Submit ---
    analyzeBtn.addEventListener('click', async () => {
        if (!selectedFile || !jobDescriptionInput.value.trim()) return;

        // Reset UI view
        errorMessage.classList.add('hidden');
        setupSection.classList.add('hidden');
        loadingOverlay.classList.remove('hidden');
        
        startLoadingTransitions();
        
        const formData = new FormData();
        formData.append('file', selectedFile);
        formData.append('job_description', jobDescriptionInput.value.trim());
        
        try {
            const response = await fetch(`${BACKEND_URL}/api/analyze`, {
                method: 'POST',
                body: formData
            });
            
            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                throw new Error(errorData.detail || `Server responded with ${response.status}`);
            }
            
            const result = await response.json();
            
            // Save to local storage history
            saveToHistory(selectedFile.name, jobDescriptionInput.value.trim(), result);
            
            // Allow last loading step animation to settle for UI aesthetics
            setTimeout(() => {
                loadingOverlay.classList.add('hidden');
                stopLoadingTransitions();
                renderResults(result);
            }, 800);
            
        } catch (error) {
            console.error(error);
            loadingOverlay.classList.add('hidden');
            stopLoadingTransitions();
            showError(error.message || "An unexpected error occurred during resume analysis.");
            setupSection.classList.remove('hidden');
        }
    });

    // --- Render Results & JSON UI Mappings ---
    // Parses and maps Gemini structured output keys into dashboard components:
    // - match_percentage: animates the SVG stroke dashoffset ring and values counter.
    // - key_strengths / improvement_suggestions: iterates data arrays to generate bullet elements.
    // - missing_keywords: maps skills lists to custom wrapping badge tags.
    // - target_role: outputs title labels directly into the sidebar history list subrows.
    function renderResults(data) {
        // 1. Render score progress circle and status text
        const percent = data.match_percentage || 0;
        const circumference = 439.8; // 2 * PI * 70
        const offset = circumference - (percent / 100) * circumference;
        
        scoreRing.style.strokeDashoffset = offset;
        
        // Animate counting up value
        let count = 0;
        const duration = 1500;
        const intervalTime = Math.max(Math.floor(duration / percent), 15);
        const timer = setInterval(() => {
            if (count >= percent) {
                scoreValue.textContent = `${percent}%`;
                clearInterval(timer);
            } else {
                count++;
                scoreValue.textContent = `${count}%`;
            }
        }, intervalTime);
        
        // Score descriptive text
        if (percent >= 80) {
            scoreStatus.textContent = "Excellent Match";
            scoreStatus.style.color = "var(--success)";
        } else if (percent >= 55) {
            scoreStatus.textContent = "Good Match";
            scoreStatus.style.color = "var(--warning)";
        } else {
            scoreStatus.textContent = "Needs Improvement";
            scoreStatus.style.color = "var(--danger)";
        }
        
        // 2. Render strengths list
        strengthsList.innerHTML = '';
        if (data.key_strengths && data.key_strengths.length > 0) {
            data.key_strengths.forEach(str => {
                const li = document.createElement('li');
                li.textContent = str;
                strengthsList.appendChild(li);
            });
        } else {
            const li = document.createElement('li');
            li.textContent = "No specific match strengths identified.";
            li.style.color = "var(--text-muted)";
            strengthsList.appendChild(li);
        }
        
        // 3. Render tags for missing keywords
        keywordsContainer.innerHTML = '';
        if (data.missing_keywords && data.missing_keywords.length > 0) {
            data.missing_keywords.forEach(kw => {
                const span = document.createElement('span');
                span.className = 'tag';
                span.textContent = kw;
                keywordsContainer.appendChild(span);
            });
        } else {
            const emptyEl = document.createElement('div');
            emptyEl.className = 'tags-empty';
            emptyEl.innerHTML = '<span>✦</span> Perfect Match! No major keywords are missing.';
            keywordsContainer.appendChild(emptyEl);
        }
        
        // 4. Render improvement suggestions list
        suggestionsList.innerHTML = '';
        if (data.improvement_suggestions && data.improvement_suggestions.length > 0) {
            data.improvement_suggestions.forEach(sug => {
                const li = document.createElement('li');
                li.textContent = sug;
                suggestionsList.appendChild(li);
            });
        } else {
            const li = document.createElement('li');
            li.textContent = "Your resume is fully optimized for this job description.";
            li.style.color = "var(--text-muted)";
            suggestionsList.appendChild(li);
        }
        
        resultsSection.classList.remove('hidden');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    // --- Reset Action ---
    resetBtn.addEventListener('click', () => {
        resultsSection.classList.add('hidden');
        clearFile();
        jobDescriptionInput.value = '';
        validateForm();
        setupSection.classList.remove('hidden');
    });
});
