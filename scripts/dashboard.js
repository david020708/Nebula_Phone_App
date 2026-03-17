// Dashboard functionality for Nebula
// Import audio recorder (using dynamic import for browser compatibility)
let audioRecorder;
if (typeof require !== 'undefined') {
    // Node.js/Electron environment
    try {
        audioRecorder = require('../utils/audioRecorder');
    } catch (e) {
        console.warn('Audio recorder not available:', e);
    }
}

class DashboardManager {
    constructor() {
        this.isRecording = false;
        this.classStarted = false;
        this.currentMode = 'offline';
        this.currentUser = null;
        this.audioRecorder = null;
        
        this.fetchingStudentNamesPromise = null;
        
        // Timer recording properties
        this.recordingMode = 'timer'; // 'normal' or 'timer'
        this.timerDuration = 15; // minutes
        this.timerInterval = null;
        this.timerEndTime = null;
        this.countdownInterval = null;
        
        this.initializeElements();
        this.setupEventListeners();
        this.loadUserInfo();
        this.initializeStudentHistory();
        this.initializeWelcomeAnimation();
        this.initializeAudioRecorder();
        // Load saved bucket preference from main process
        this.loadBucketPreference();
    }
    
    initializeAudioRecorder() {
        // Initialize audio recorder in browser context
        if (typeof AudioRecorder !== 'undefined') {
            this.audioRecorder = new AudioRecorder();
        } else {
            // Create inline AudioRecorder class for browser
            this.audioRecorder = new (class {
                constructor() {
                    this.mediaRecorder = null;
                    this.audioChunks = [];
                    this.isRecording = false;
                    this.stream = null;
                }
                
                async requestMicrophonePermission() {
                    try {
                        const stream = await navigator.mediaDevices.getUserMedia({
                            audio: {
                                echoCancellation: true,
                                noiseSuppression: true,
                                autoGainControl: true,
                                sampleRate: 44100
                            }
                        });
                        return stream;
                    } catch (error) {
                        console.error('Microphone permission denied:', error);
                        throw new Error('无法访问麦克风。请检查权限设置。');
                    }
                }
                
                async startRecording() {
                    if (this.isRecording) return;
                    
                    try {
                        this.stream = await this.requestMicrophonePermission();
                        const options = {
                            mimeType: 'audio/webm;codecs=opus',
                            audioBitsPerSecond: 128000
                        };
                        
                        if (!MediaRecorder.isTypeSupported(options.mimeType)) {
                            options.mimeType = '';
                        }
                        
                        this.mediaRecorder = new MediaRecorder(this.stream, options);
                        this.audioChunks = [];
                        
                        this.mediaRecorder.ondataavailable = (event) => {
                            if (event.data.size > 0) {
                                this.audioChunks.push(event.data);
                            }
                        };
                        
                        this.mediaRecorder.onerror = (event) => {
                            console.error('MediaRecorder error:', event.error);
                            throw new Error('录制过程中发生错误');
                        };
                        
                        this.mediaRecorder.start(1000);
                        this.isRecording = true;
                        console.log('Audio recording started');
                    } catch (error) {
                        console.error('Failed to start recording:', error);
                        this.cleanup();
                        throw error;
                    }
                }
                
                async stopRecording() {
                    if (!this.isRecording || !this.mediaRecorder) {
                        return null;
                    }
                    
                    return new Promise((resolve, reject) => {
                        try {
                            this.mediaRecorder.onstop = () => {
                                const audioBlob = new Blob(this.audioChunks, { type: 'audio/webm' });
                                console.log('Recording stopped. Blob size:', audioBlob.size, 'bytes');
                                this.cleanup();
                                resolve(audioBlob);
                            };
                            
                            if (this.mediaRecorder.state !== 'inactive') {
                                this.mediaRecorder.stop();
                            }
                            this.isRecording = false;
                        } catch (error) {
                            console.error('Failed to stop recording:', error);
                            this.cleanup();
                            reject(error);
                        }
                    });
                }
                
                cleanup() {
                    if (this.stream) {
                        this.stream.getTracks().forEach(track => track.stop());
                        this.stream = null;
                    }
                    this.mediaRecorder = null;
                    this.audioChunks = [];
                    this.isRecording = false;
                }
                
                getRecordingState() {
                    return this.isRecording;
                }
            })();
        }
    }
    
    initializeElements() {
        // Get DOM elements
        this.recordBtn = document.getElementById('recordBtn');
        this.recordIndicator = document.getElementById('recordIndicator');
        this.recordLabel = document.getElementById('recordLabel');
        this.startClassBtn = document.getElementById('startClassBtn');
        this.logoutBtn = document.getElementById('logoutBtn');
        this.statusValue = document.getElementById('statusValue');
        this.modeValue = document.getElementById('modeValue');
        this.userValue = document.getElementById('userValue');
        this.welcomeOverlay = document.getElementById('welcomeOverlay');
        this.dashboardContent = document.getElementById('dashboardContent');
        
        // Student ID input
        this.studentIdInput = document.getElementById('studentId');
        this.studentIdValidation = document.getElementById('studentIdValidation');
        this.studentDropdownBtn = document.getElementById('studentDropdownBtn');
        this.studentDropdownMenu = document.getElementById('studentDropdownMenu');
        this.studentDropdownList = document.getElementById('studentDropdownList');
        this.clearHistoryBtn = document.getElementById('clearHistoryBtn');
        this.addHistoryBtn = document.getElementById('addHistoryBtn');
        
        // Recording mode elements
        this.normalModeBtn = document.getElementById('normalModeBtn');
        this.timerModeBtn = document.getElementById('timerModeBtn');
        this.timerDurationSection = document.getElementById('timerDurationSection');
        this.durationSelect = document.getElementById('durationSelect');
        this.customDurationInput = document.getElementById('customDurationInput');
        this.timerCountdown = document.getElementById('timerCountdown');
        this.countdownTime = document.getElementById('countdownTime');
        
        // Student ID history storage key
        this.STUDENT_HISTORY_KEY = 'nebulaStudentHistory';

        // Location selector element (dropdown matching duration style)
        this.locationSelect = document.getElementById('locationSelect');
        // Help icon for location
        this.locationHelp = document.getElementById('locationHelp');
    }
    
    setupEventListeners() {
        // Record button
        this.recordBtn.addEventListener('click', () => this.toggleRecording());
        
        // Start/Stop class button
        this.startClassBtn.addEventListener('click', () => this.toggleClass());
        
        // Logout button
        this.logoutBtn.addEventListener('click', () => this.handleLogout());
        
        // Student ID validation
        this.studentIdInput.addEventListener('input', () => this.validateStudentId());
        this.studentIdInput.addEventListener('blur', () => this.validateStudentId());
        
        // Dropdown menu
        this.studentDropdownBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.toggleDropdown();
        });
        
        this.clearHistoryBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.clearStudentHistory();
        });

        this.addHistoryBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.showAddStudentDialog();
        });
        
        // Location selector dropdown (matches recording duration UI)
        if (this.locationSelect) {
            this.locationSelect.addEventListener('change', async (e) => {
                const regionCode = e.target.value;
                await this.setLocationPreference(regionCode);
            });
        }
        // Location help icon click -> show explanatory notification
        if (this.locationHelp) {
            this.locationHelp.addEventListener('click', (e) => {
                e.preventDefault();
                this.showNotification('选择离您位置更近的区域可以加快上传速度。', 'info');
            });
        }
        
        // Recording mode toggle
        this.normalModeBtn.addEventListener('click', () => this.setRecordingMode('normal'));
        this.timerModeBtn.addEventListener('click', () => this.setRecordingMode('timer'));
        
        // Duration selection dropdown
        this.durationSelect.addEventListener('change', (e) => {
            const value = e.target.value;
            if (value === 'custom') {
                // Show custom input
                this.customDurationInput.style.display = 'block';
                this.customDurationInput.focus();
            } else {
                // Hide custom input and set duration
                this.customDurationInput.style.display = 'none';
                const minutes = parseInt(value);
                this.setTimerDuration(minutes);
            }
        });
        
        // Custom duration input
        this.customDurationInput.addEventListener('input', (e) => {
            const value = parseInt(e.target.value);
            if (value && value > 0 && value <= 120) {
                this.setTimerDuration(value, true);
            }
        });
        
        this.customDurationInput.addEventListener('blur', (e) => {
            const value = parseInt(e.target.value);
            if (!value || value < 1 || value > 120) {
                // Reset to default if invalid
                this.durationSelect.value = '15';
                this.customDurationInput.style.display = 'none';
                this.setTimerDuration(15);
            }
        });
        
        // Close dropdown when clicking outside
        document.addEventListener('click', (e) => {
            if (!this.studentDropdownMenu.contains(e.target) && 
                !this.studentDropdownBtn.contains(e.target)) {
                this.hideDropdown();
            }
        });
        
        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => this.handleKeyboardShortcuts(e));
        
        // Prevent accidental page refresh
        window.addEventListener('beforeunload', (e) => {
            if (this.isRecording || this.classStarted) {
                e.preventDefault();
                e.returnValue = '正在录制中，确定要离开吗？';
                return '正在录制中，确定要离开吗？';
            }
        });
    }
    
    initializeWelcomeAnimation() {
        // Show welcome overlay briefly, then fade to dashboard
        setTimeout(() => {
            this.welcomeOverlay.style.animation = 'fadeOut 1s ease forwards';
            setTimeout(() => {
                this.welcomeOverlay.style.display = 'none';
            }, 1000);
        }, 2000);
    }
    
    loadUserInfo() {
        // Load user session data
        const sessionData = localStorage.getItem('nebulaSession');
        console.log('DEBUG: Raw session data from localStorage:', sessionData);
        if (sessionData) {
            try {
                const session = JSON.parse(sessionData);
                console.log('DEBUG: Parsed session object:', session);
                console.log('DEBUG: session.username value:', session.username);
                this.currentUser = session.username;
                console.log('DEBUG: this.currentUser set to:', this.currentUser);
                this.userValue.textContent = session.username;
                
                // Set offline mode display
                this.modeValue.textContent = '线下模式';
                
                // Check and load COS credentials
                this.checkAndLoadCOSCredentials();
            } catch (error) {
                console.error('Failed to load user session:', error);
                this.handleLogout();
            }
        } else {
            // No session found, redirect to login
            this.handleLogout();
        }
    }
    
    async checkAndLoadCOSCredentials() {
        console.log('🔍 Checking COS credentials...');
        
        // First check if credentials already exist
        if (window.electronAPI && window.electronAPI.getCOSCredentials) {
            try {
                const credentials = await window.electronAPI.getCOSCredentials();
                console.log('   Current credentials status:', credentials);
                
                if (credentials.hasCredentials) {
                    console.log('✅ COS credentials already configured');
                    return;
                }
            } catch (error) {
                console.error('❌ Error checking credentials:', error);
            }
        }
        
        // If no credentials, try to get them from API
        console.log('⚠️  No COS credentials found, attempting to fetch from API...');
        await this.fetchCOSCredentialsFromAPI();
    }
    
    async fetchCOSCredentialsFromAPI() {
        try {
            // Get auth token for API requests
            const getAuthToken = () => {
                try {
                    const token = localStorage.getItem('authToken');
                    if (token) return token;
                    const session = localStorage.getItem('nebulaSession');
                    if (session) {
                        const parsed = JSON.parse(session);
                        if (parsed && parsed.token) return parsed.token;
                    }
                } catch (e) {
                    console.warn('   Failed to get auth token:', e);
                }
                return null;
            };
            
            const authToken = getAuthToken();
            const baseURL = 'https://jsbgwdooqbgq.sealosbja.site';
            
            // Try to get credentials from a user info or config API endpoint
            // Common endpoints: /api/user/info, /api/user/config, /api/config/cos
            const possibleEndpoints = [
                '/nodejs/api/user/info',
                '/nodejs/api/user/config',
                '/nodejs/api/config/cos',
                '/api/user/info',
                '/api/user/config',
                '/api/config/cos'
            ];
            
            for (const endpoint of possibleEndpoints) {
                try {
                    console.log(`   Trying endpoint: ${endpoint}`);
                    const url = `${baseURL}${endpoint}`;
                    
                    const headers = {
                        'Content-Type': 'application/json'
                    };
                    
                    if (authToken) {
                        headers['Authorization'] = `Bearer ${authToken}`;
                    }
                    
                    const response = await fetch(url, {
                        method: 'GET',
                        headers: headers
                    });
                    
                    if (!response.ok) {
                        console.log(`   Endpoint ${endpoint} returned status ${response.status}`);
                        continue;
                    }
                    
                    const data = await response.json();
                    console.log(`   Response from ${endpoint}:`, data);
                    
                    // Check for credentials in response
                    let cosCredentials = null;
                    
                    // Check env_content
                    if (data.env_content) {
                        try {
                            const envData = typeof data.env_content === 'string' 
                                ? JSON.parse(data.env_content) 
                                : data.env_content;
                            if (envData.TENCENT_SECRET_ID && envData.TENCENT_SECRET_KEY) {
                                cosCredentials = {
                                    secretId: envData.TENCENT_SECRET_ID,
                                    secretKey: envData.TENCENT_SECRET_KEY
                                };
                            }
                        } catch (e) {
                            console.warn('   Failed to parse env_content:', e);
                        }
                    }
                    
                    // Check direct fields
                    if (!cosCredentials && data.TENCENT_SECRET_ID && data.TENCENT_SECRET_KEY) {
                        cosCredentials = {
                            secretId: data.TENCENT_SECRET_ID,
                            secretKey: data.TENCENT_SECRET_KEY
                        };
                    }
                    
                    // Check nested in user or config object
                    if (!cosCredentials && data.user) {
                        if (data.user.TENCENT_SECRET_ID && data.user.TENCENT_SECRET_KEY) {
                            cosCredentials = {
                                secretId: data.user.TENCENT_SECRET_ID,
                                secretKey: data.user.TENCENT_SECRET_KEY
                            };
                        }
                    }
                    
                    if (!cosCredentials && data.config) {
                        if (data.config.TENCENT_SECRET_ID && data.config.TENCENT_SECRET_KEY) {
                            cosCredentials = {
                                secretId: data.config.TENCENT_SECRET_ID,
                                secretKey: data.config.TENCENT_SECRET_KEY
                            };
                        }
                    }
                    
                    if (cosCredentials) {
                        console.log('✅ Found COS credentials from API, saving...');
                        await this.saveCOSCredentials(cosCredentials.secretId, cosCredentials.secretKey);
                        return;
                    }
                } catch (error) {
                    // Endpoint doesn't exist or failed, try next one
                    console.log(`   Endpoint ${endpoint} failed or not available:`, error.message);
                    continue;
                }
            }
            
            console.warn('⚠️  Could not fetch COS credentials from any API endpoint');
            console.warn('   Please configure credentials manually or ensure API returns them during login');
        } catch (error) {
            console.error('❌ Error fetching COS credentials from API:', error);
        }
    }
    
    /**
     * Load bucket preference from main process and set UI control
     */
    async loadBucketPreference() {
        if (!window.electronAPI || !window.electronAPI.getBucketPreference) {
            return;
        }

        try {
            const pref = await window.electronAPI.getBucketPreference();
            const regionCode = pref && pref.regionCode ? pref.regionCode : 'cn';
            if (this.locationSelect) {
                this.locationSelect.value = regionCode;
                // Ensure the browser displays the selected option (force selectedIndex)
                const idx = Array.from(this.locationSelect.options).findIndex(o => o.value === regionCode);
                if (idx >= 0) this.locationSelect.selectedIndex = idx;
            }
        } catch (error) {
            console.error('Failed to load bucket preference:', error);
        }
    }
    
    /**
     * Save location preference via main process and update UI
     * @param {boolean} useEurope
     */
    async setLocationPreference(regionCode) {
        if (!window.electronAPI || !window.electronAPI.setBucketPreference) {
            this.showNotification('无法访问应用接口，设置失败', 'error');
            return;
        }

        try {
            // Accept regionCode: 'eu'|'cn'|'na'
            const result = await window.electronAPI.setBucketPreference(regionCode);
            if (result && result.success) {
                // Update UI select value and force selection display
                if (this.locationSelect) {
                    this.locationSelect.value = regionCode;
                    const idx = Array.from(this.locationSelect.options).findIndex(o => o.value === regionCode);
                    if (idx >= 0) this.locationSelect.selectedIndex = idx;
                    // No synthetic dispatch here to avoid triggering the change handler again (would cause recursion)
                }
                this.showNotification('位置已更新', 'success');
            } else {
                this.showNotification('更新位置失败: ' + (result?.error || ''), 'error');
            }
        } catch (error) {
            console.error('Failed to set location preference:', error);
            this.showNotification('设置位置时出错', 'error');
        }
    }
    
    async saveCOSCredentials(secretId, secretKey) {
        if (!window.electronAPI || !window.electronAPI.setCOSCredentials) {
            console.error('❌ setCOSCredentials not available');
            return false;
        }
        
        try {
            console.log('💾 Saving COS credentials...');
            const result = await window.electronAPI.setCOSCredentials(secretId, secretKey);
            
            if (result && result.success) {
                console.log('✅ COS credentials saved successfully');
                return true;
            } else {
                console.warn('⚠️  Failed to save COS credentials:', result?.error);
                return false;
            }
        } catch (error) {
            console.error('❌ Error saving COS credentials:', error);
            return false;
        }
    }
    
    // Student ID History Management
    async initializeStudentHistory() {
        this.loadStudentHistory();
        // Fetch student names for all history items
        await this.fetchAllStudentNames();
        this.renderStudentHistory();
    }
    
    getStudentHistory() {
        try {
            const historyJson = localStorage.getItem(this.STUDENT_HISTORY_KEY);
            if (historyJson) {
                return JSON.parse(historyJson);
            }
        } catch (error) {
            console.error('Failed to load student history:', error);
        }
        return [];
    }
    
    saveStudentHistory(history) {
        try {
            localStorage.setItem(this.STUDENT_HISTORY_KEY, JSON.stringify(history));
        } catch (error) {
            console.error('Failed to save student history:', error);
        }
    }
    
    async addStudentToHistory(studentId, options = {}) {
        const {
            presetName = null,
            customName = null,
            skipFetch = false,
            manualEntry = false
        } = options;
        // Save student ID to history regardless of validation
        // Only check if studentId exists and is not empty
        if (!studentId || studentId.trim().length === 0) {
            console.log('addStudentToHistory: studentId is empty, skipping');
            return;
        }
        const history = this.getStudentHistory();
        const trimmedId = studentId.trim();
        const existingEntry = history.find(item => item.id === trimmedId);
        
        console.log('addStudentToHistory: Adding student ID:', trimmedId);
        console.log('addStudentToHistory: Current history before add:', history);
        
        // Remove if already exists
        const filteredHistory = history.filter(item => item.id !== trimmedId);
        
        // Try to fetch name for the new student ID unless instructed otherwise
        let studentName = presetName ? presetName.trim() || null : (existingEntry?.name ?? null);
        if (!skipFetch) {
            try {
                const fetchedName = await this.getStudentName(trimmedId);
                if (fetchedName) {
                    studentName = fetchedName;
                }
            } catch (error) {
                console.warn('Failed to fetch student name for new ID:', error);
                if (!studentName && existingEntry?.name) {
                    studentName = existingEntry.name;
                }
            }
        }
        
        const normalizedCustomName = typeof customName === 'string' ? customName.trim() : null;
        const resolvedCustomName = normalizedCustomName && normalizedCustomName.length > 0
            ? normalizedCustomName
            : (existingEntry?.customName ?? null);
        const resolvedManualEntry = typeof manualEntry === 'boolean'
            ? (manualEntry || (existingEntry?.manualEntry ?? false))
            : (existingEntry?.manualEntry ?? false);
        
        // Add to the beginning
        filteredHistory.unshift({
            id: trimmedId,
            name: studentName,
            customName: resolvedCustomName,
            manualEntry: resolvedManualEntry,
            lastUsed: new Date().toISOString()
        });
        
        // Keep only last 20 entries
        const limitedHistory = filteredHistory.slice(0, 20);
        
        console.log('addStudentToHistory: History after add:', limitedHistory);
        
        this.saveStudentHistory(limitedHistory);
        this.renderStudentHistory();
        
        // Verify it was saved
        const verifyHistory = this.getStudentHistory();
        console.log('addStudentToHistory: Verified saved history:', verifyHistory);
    }
    
    removeStudentFromHistory(studentId) {
        const history = this.getStudentHistory();
        const filteredHistory = history.filter(item => item.id !== studentId);
        this.saveStudentHistory(filteredHistory);
        this.renderStudentHistory();
    }

    editStudentName(studentId) {
        const history = this.getStudentHistory();
        const targetIndex = history.findIndex(item => item.id === studentId);
        
        if (targetIndex === -1) {
            this.showNotification('未找到对应的学生ID，无法编辑姓名', 'error');
            return;
        }
        
        // Remove any existing editor to avoid duplicates
        const existingEditor = document.querySelector('.name-editor-overlay');
        if (existingEditor) {
            existingEditor.remove();
        }
        
        const currentName = history[targetIndex].customName ?? history[targetIndex].name ?? '';
        const overlay = document.createElement('div');
        overlay.className = 'name-editor-overlay';
        overlay.innerHTML = `
            <div class="name-editor-dialog" role="dialog" aria-modal="true">
                <div class="name-editor-header">
                    <div>
                        <h3>编辑学生显示姓名</h3>
                        <p>为历史学生ID设置一个更易识别的名字</p>
                    </div>
                    <button class="name-editor-close" type="button" aria-label="关闭">
                        <span>&times;</span>
                    </button>
                </div>
                <div class="name-editor-body">
                    <label>学生ID</label>
                    <div class="name-editor-id">${this.escapeHtml(studentId)}</div>
                    <label for="nameEditorInput">显示姓名</label>
                    <input id="nameEditorInput" class="name-editor-input" type="text" maxlength="40" placeholder="输入要显示的姓名" value="${this.escapeHtml(currentName)}" />
                    <small>留空将恢复为自动获取的名字</small>
                </div>
                <div class="name-editor-actions">
                    <button class="name-editor-btn ghost" type="button" data-action="cancel">取消</button>
                    <button class="name-editor-btn danger" type="button" data-action="reset">恢复自动</button>
                    <button class="name-editor-btn primary" type="button" data-action="save">保存</button>
                </div>
            </div>
        `;
        
        document.body.appendChild(overlay);
        const input = overlay.querySelector('#nameEditorInput');
        const closeBtn = overlay.querySelector('.name-editor-close');
        const actionButtons = overlay.querySelectorAll('.name-editor-btn');
        
        const closeEditor = (refocus = false) => {
            overlay.classList.add('closing');
            setTimeout(() => overlay.remove(), 200);
            document.removeEventListener('keydown', handleEscape);
            if (refocus) {
                this.studentIdInput?.focus();
            }
        };
        
        const saveName = (customName) => {
            const trimmedName = customName.trim();
            history[targetIndex].customName = trimmedName.length > 0 ? trimmedName : null;
            this.saveStudentHistory(history);
            this.renderStudentHistory();
            
            if (trimmedName.length > 0) {
                this.showNotification('学生姓名已更新', 'success');
            } else {
                this.showNotification('已移除自定义姓名，将尝试自动获取', 'info');
            }
            
            closeEditor(true);
        };
        
        const handleEscape = (event) => {
            if (event.key === 'Escape') {
                closeEditor(true);
            }
        };
        
        document.addEventListener('keydown', handleEscape);
        
        overlay.addEventListener('click', (event) => {
            if (event.target === overlay) {
                closeEditor(true);
            }
        });
        
        closeBtn.addEventListener('click', () => closeEditor(true));
        
        actionButtons.forEach((button) => {
            button.addEventListener('click', () => {
                const action = button.getAttribute('data-action');
                if (action === 'cancel') {
                    closeEditor(true);
                } else if (action === 'reset') {
                    saveName('');
                } else if (action === 'save') {
                    saveName(input.value);
                }
            });
        });
        
        input.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') {
                event.preventDefault();
                saveName(input.value);
            }
        });
        
        setTimeout(() => input.focus(), 30);
    }

    showAddStudentDialog() {
        const overlay = document.createElement('div');
        overlay.className = 'name-editor-overlay';
        overlay.innerHTML = `
            <div class="name-editor-dialog add-student-dialog" role="dialog" aria-modal="true">
                <div class="name-editor-header">
                    <div>
                        <h3>手动添加学生</h3>
                        <p>提前创建学生记录，方便下次快速选择</p>
                    </div>
                    <button class="name-editor-close" type="button" aria-label="关闭">
                        <span>&times;</span>
                    </button>
                </div>
                <div class="name-editor-body">
                    <div class="form-group">
                        <label for="manualStudentIdInput">学生ID</label>
                        <input id="manualStudentIdInput" class="name-editor-input" type="text" maxlength="1000" placeholder="请输入学生ID（仅字母/数字/_/-）" />
                    </div>
                    <div class="form-group">
                        <label for="manualStudentNameInput">学生姓名</label>
                        <input id="manualStudentNameInput" class="name-editor-input" type="text" maxlength="40" placeholder="请输入要显示的姓名" />
                        <small class="add-student-hint">姓名仅用于历史列表显示，可随时修改</small>
                    </div>
                    <div class="add-student-error" role="alert"></div>
                </div>
                <div class="name-editor-actions">
                    <button class="name-editor-btn ghost" type="button" data-action="cancel">取消</button>
                    <button class="name-editor-btn primary" type="button" data-action="save">保存到历史</button>
                </div>
            </div>
        `;
        
        document.body.appendChild(overlay);
        const idInput = overlay.querySelector('#manualStudentIdInput');
        const nameInput = overlay.querySelector('#manualStudentNameInput');
        const closeBtn = overlay.querySelector('.name-editor-close');
        const errorBox = overlay.querySelector('.add-student-error');
        const actionButtons = overlay.querySelectorAll('.name-editor-btn');
        const saveBtn = overlay.querySelector('[data-action="save"]');
        
        const showError = (message) => {
            errorBox.textContent = message || '';
        };
        
        const validateInputs = () => {
            const idValue = idInput.value.trim();
            const nameValue = nameInput.value.trim();
            
            if (idValue.length === 0) {
                return '学生ID不能为空';
            }
            if (idValue.length > 1000) {
                return '学生ID长度不能超过1000个字符';
            }
            if (!/^[a-zA-Z0-9_-]+$/.test(idValue)) {
                return '学生ID只能包含字母、数字、下划线和连字符';
            }
            if (nameValue.length === 0) {
                return '学生姓名不能为空';
            }
            if (nameValue.length > 40) {
                return '学生姓名长度不能超过40个字符';
            }
            return '';
        };
        
        const closeDialog = () => {
            overlay.classList.add('closing');
            setTimeout(() => overlay.remove(), 200);
            document.removeEventListener('keydown', handleEscape);
        };
        
        const setSavingState = (saving) => {
            if (saving) {
                saveBtn.disabled = true;
                saveBtn.dataset.loading = 'true';
                saveBtn.textContent = '保存中...';
            } else {
                saveBtn.disabled = false;
                saveBtn.dataset.loading = 'false';
                saveBtn.textContent = '保存到历史';
            }
        };
        
        const handleSave = async () => {
            if (saveBtn.dataset.loading === 'true') {
                return;
            }
            
            const errorMessage = validateInputs();
            if (errorMessage) {
                showError(errorMessage);
                return;
            }
            
            const studentId = idInput.value.trim();
            const studentName = nameInput.value.trim();
            
            try {
                setSavingState(true);
                await this.addStudentToHistory(studentId, {
                    presetName: studentName,
                    customName: studentName,
                    skipFetch: true,
                    manualEntry: true
                });
                this.showNotification('学生已添加到历史记录', 'success');
                closeDialog();
            } catch (error) {
                console.error('Failed to manually add student:', error);
                showError('添加失败，请稍后重试');
            } finally {
                setSavingState(false);
            }
        };
        
        const handleEscape = (event) => {
            if (event.key === 'Escape') {
                closeDialog();
            }
        };
        
        document.addEventListener('keydown', handleEscape);
        
        overlay.addEventListener('click', (event) => {
            if (event.target === overlay) {
                closeDialog();
            }
        });
        
        closeBtn.addEventListener('click', () => closeDialog());
        
        actionButtons.forEach((button) => {
            button.addEventListener('click', () => {
                const action = button.getAttribute('data-action');
                if (action === 'cancel') {
                    closeDialog();
                } else if (action === 'save') {
                    handleSave();
                }
            });
        });
        
        idInput.addEventListener('input', () => showError(''));
        nameInput.addEventListener('input', () => showError(''));
        
        idInput.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') {
                event.preventDefault();
                handleSave();
            }
        });
        
        nameInput.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') {
                event.preventDefault();
                handleSave();
            }
        });
        
        setTimeout(() => idInput.focus(), 30);
    }
    
    clearStudentHistory() {
        if (confirm('确定要清空所有历史记录吗？')) {
            this.saveStudentHistory([]);
            this.renderStudentHistory();
            this.showNotification('历史记录已清空', 'info');
        }
    }
    
    loadStudentHistory() {
        // This method is called during initialization
        // History is loaded when needed via getStudentHistory()
    }
    
    /**
     * Get student name from API
     * @param {string} studentId - Student ID
     * @returns {Promise<string|null>} Student name, or null if not found or error
     */
    async getStudentName(studentId) {
        if (!studentId || studentId.trim().length === 0) {
            console.log(`getStudentName: Empty student ID, returning null`);
            return null;
        }
        
        try {
            // Encode student ID for URL
            const encodedId = encodeURIComponent(studentId.trim());
            // Use the same base URL as other API calls
            const apiUrl = `https://jsbgwdooqbgq.sealosbja.site/api/student/${encodedId}/name`;
            
            console.log(`getStudentName: Fetching student name for ID: ${studentId}`);
            console.log(`getStudentName: API URL: ${apiUrl}`);
            
            const response = await fetch(apiUrl, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json'
                }
            });
            
            console.log(`getStudentName: Response status: ${response.status} for student ID: ${studentId}`);
            
            if (!response.ok) {
                console.warn(`getStudentName: HTTP error! status: ${response.status} for student ID: ${studentId}`);
                return null;
            }
            
            const data = await response.json();
            console.log(`getStudentName: Response data for ID ${studentId}:`, data);
            
            if (data.success && data.name) {
                console.log(`getStudentName: Found student name: ${data.name} for ID: ${studentId}`);
                return data.name;
            }
            
            // Not found or name is null
            console.log(`getStudentName: Student name not found for ID: ${studentId}, success: ${data.success}, message: ${data.message || 'Unknown'}`);
            return null;
            
        } catch (error) {
            console.error(`getStudentName: Failed to fetch student name for ID ${studentId}:`, error);
            return null;
        }
    }
    
    /**
     * Fetch names for all student IDs in history
     * Updates the history with fetched names
     * Always fetches names for ALL IDs, regardless of whether they already have names
     */
    async fetchAllStudentNames() {
        const history = this.getStudentHistory();
        
        if (history.length === 0) {
            console.log('fetchAllStudentNames: No student history to fetch names for');
            return;
        }
        
        console.log(`fetchAllStudentNames: Fetching names for ALL ${history.length} student IDs...`);
        console.log('fetchAllStudentNames: Student IDs:', history.map(item => item.id));
        
        // Fetch all names concurrently - always fetch for ALL IDs
        // Each promise handles its own errors, so all will resolve (never reject)
        const namePromises = history.map(async (item) => {
            if (item.manualEntry) {
                console.log(`fetchAllStudentNames: Skipping manual entry ${item.id}`);
                return { id: item.id, name: item.name };
            }
            try {
                console.log(`fetchAllStudentNames: Fetching name for ID: ${item.id}`);
                const name = await this.getStudentName(item.id);
                console.log(`fetchAllStudentNames: Got name for ID ${item.id}:`, name);
                return { id: item.id, name };
            } catch (error) {
                console.error(`fetchAllStudentNames: Error fetching name for ID ${item.id}:`, error);
                return { id: item.id, name: null };
            }
        });
        
        try {
            const results = await Promise.all(namePromises);
            console.log('fetchAllStudentNames: All API requests completed. Results:', results);
            
            // Update history with fetched names
            const updatedHistory = history.map(item => {
                const result = results.find(r => r.id === item.id);
                if (result) {
                    // Always update with the fetched name (even if null)
                    const updatedItem = { ...item, name: result.name };
                    console.log(`fetchAllStudentNames: Updated item for ID ${item.id}:`, updatedItem);
                    return updatedItem;
                }
                console.log(`fetchAllStudentNames: No result found for ID ${item.id}, keeping original item`);
                return item;
            });
            
            console.log('fetchAllStudentNames: Updated history:', updatedHistory);
            console.log('fetchAllStudentNames: Items with names:', updatedHistory.filter(item => item.name));
            
            // Save updated history
            this.saveStudentHistory(updatedHistory);
            console.log('fetchAllStudentNames: Student names fetched and saved to history');
            
            // Re-render to show updated names
            this.renderStudentHistory();
            
        } catch (error) {
            console.error('fetchAllStudentNames: Error fetching student names:', error);
        }
    }
    
    renderStudentHistory() {
        const history = this.getStudentHistory();
        const listElement = this.studentDropdownList;
        
        console.log('Rendering student history, count:', history.length);
        console.log('History data:', history);
        
        // Clear existing items
        listElement.innerHTML = '';
        
        if (history.length === 0) {
            listElement.innerHTML = `
                <div class="dropdown-empty">
                    <svg class="empty-icon" width="48" height="48" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <circle cx="24" cy="24" r="20" stroke="currentColor" stroke-width="2" stroke-opacity="0.2"/>
                        <path d="M24 16V24M24 32H24.01" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-opacity="0.3"/>
                    </svg>
                    <span>暂无历史记录</span>
                </div>
            `;
            return;
        }
        
        // Render each history item
        history.forEach((item) => {
            const itemElement = document.createElement('div');
            itemElement.className = 'dropdown-item';
            
            // Prefer custom name, fallback to fetched name, then ID
            const displayName = item.customName || item.name || item.id;
            const displayId = displayName !== item.id ? item.id : null;
            
            console.log(`renderStudentHistory: Rendering item - ID: ${item.id}, name: ${item.name}, displayName: ${displayName}, displayId: ${displayId}`);
            
            itemElement.innerHTML = `
                <div class="student-info">
                    <span class="student-name">${this.escapeHtml(displayName)}</span>
                    ${displayId ? `<span class="student-id">${this.escapeHtml(displayId)}</span>` : ''}
                </div>
                <div class="history-actions">
                    <button class="edit-btn" data-id="${this.escapeHtml(item.id)}" type="button" title="编辑显示姓名">
                        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M3.5 8.75V10.5H5.25L9.5 6.25L7.75 4.5L3.5 8.75Z" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>
                            <path d="M8.625 3.625L9.875 4.875" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>
                        </svg>
                    </button>
                    <button class="remove-btn" data-id="${this.escapeHtml(item.id)}" type="button" title="删除">
                        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M10.5 3.5L3.5 10.5M3.5 3.5L10.5 10.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
                        </svg>
                    </button>
                </div>
            `;
            
            // Add click handler to select student ID
            itemElement.addEventListener('click', (e) => {
                // Don't trigger if clicking the remove button or its children
                if (e.target.classList.contains('remove-btn') || e.target.closest('.remove-btn')) {
                    return;
                }
                this.selectStudentId(item.id);
            });
            
            const editBtn = itemElement.querySelector('.edit-btn');
            editBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.editStudentName(item.id);
            });

            // Add click handler to remove button
            const removeBtn = itemElement.querySelector('.remove-btn');
            removeBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.removeStudentFromHistory(item.id);
            });
            
            listElement.appendChild(itemElement);
        });
    }
    
    selectStudentId(studentId) {
        this.studentIdInput.value = studentId;
        this.validateStudentId();
        this.hideDropdown();
        this.studentIdInput.focus();
        this.showNotification(`已选择学生ID: ${studentId}`, 'success');
    }
    
    async toggleDropdown() {
        console.log('toggleDropdown called');
        console.log('Dropdown menu element:', this.studentDropdownMenu);
        console.log('Has show class:', this.studentDropdownMenu.classList.contains('show'));
        
        if (this.studentDropdownMenu.classList.contains('show')) {
            this.hideDropdown();
        } else {
            await this.showDropdown();
        }
    }
    
    async showDropdown() {
        console.log('showDropdown called');
        
        // Render immediately with current data for instant responsiveness
        this.renderStudentHistory();
        
        this.studentDropdownMenu.classList.add('show');
        this.studentDropdownBtn.classList.add('active');
        
        console.log('showDropdown: Menu shown immediately, evaluating if name fetch is needed');
        
        if (!this.fetchingStudentNamesPromise) {
            console.log('showDropdown: Starting background name fetch');
            this.fetchingStudentNamesPromise = this.fetchAllStudentNames()
                .catch(error => {
                    console.error('showDropdown: fetchAllStudentNames failed:', error);
                })
                .finally(() => {
                    console.log('showDropdown: Background name fetch finished');
                    this.fetchingStudentNamesPromise = null;
                });
        } else {
            console.log('showDropdown: Name fetch already running, skipping duplicate request');
        }
    }
    
    hideDropdown() {
        console.log('hideDropdown called');
        this.studentDropdownMenu.classList.remove('show');
        this.studentDropdownBtn.classList.remove('active');
    }
    
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
    
    async toggleRecording() {
        // Recording is now handled automatically by the Python backend
        // This button provides visual feedback only
        if (this.classStarted) {
            // If class is running, stop it (which will stop recording)
            await this.stopClass();
        } else {
            // If class is not running, start it (which will start recording)
            await this.startClass();
        }
    }
    
    async startRecording() {
        // This method is kept for compatibility but recording is handled by Python backend
        // The actual recording starts when the class starts
        this.showNotification('录制由系统自动管理', 'info');
    }
    
    async stopRecording() {
        // This method is kept for compatibility but recording is handled by Python backend
        // The actual recording stops when the class stops
        this.showNotification('录制由系统自动管理', 'info');
    }
    
    async toggleClass() {
        if (!this.classStarted) {
            await this.startClass();
        } else {
            await this.stopClass();
        }
    }
    
    validateStudentId() {
        const studentId = this.studentIdInput.value.trim();
        
        // Clear previous styling
        this.studentIdInput.classList.remove('error', 'success');
        this.studentIdValidation.classList.remove('error', 'success');
        
        if (studentId.length === 0) {
            this.studentIdInput.classList.add('error');
            this.studentIdValidation.textContent = '学生ID为必填项';
            this.studentIdValidation.classList.add('error');
            return false;
        } else if (studentId.length < 1 || studentId.length > 1000) {
            this.studentIdInput.classList.add('error');
            this.studentIdValidation.textContent = '学生ID长度必须在1-1000个字符之间';
            this.studentIdValidation.classList.add('error');
            return false;
        } else if (!/^[a-zA-Z0-9_-]+$/.test(studentId)) {
            this.studentIdInput.classList.add('error');
            this.studentIdValidation.textContent = '学生ID只能包含字母、数字、下划线和连字符';
            this.studentIdValidation.classList.add('error');
            return false;
        } else {
            this.studentIdInput.classList.add('success');
            this.studentIdValidation.textContent = '学生ID有效';
            this.studentIdValidation.classList.add('success');
            return true;
        }
    }
    
    /**
     * Set recording mode (normal or timer)
     */
    setRecordingMode(mode) {
        if (this.classStarted) {
            this.showNotification('课程进行中，无法切换模式', 'warning');
            return;
        }
        
        this.recordingMode = mode;
        
        // Update UI
        if (mode === 'normal') {
            this.normalModeBtn.classList.add('active');
            this.timerModeBtn.classList.remove('active');
            this.timerDurationSection.style.display = 'none';
            this.timerCountdown.style.display = 'none';
        } else {
            this.normalModeBtn.classList.remove('active');
            this.timerModeBtn.classList.add('active');
            this.timerDurationSection.style.display = 'block';
        }
        
        console.log(`Recording mode set to: ${mode}`);
    }
    
    /**
     * Set timer duration
     */
    setTimerDuration(minutes, isCustom = false) {
        if (this.classStarted) {
            return; // Don't allow changes during recording
        }
        
        this.timerDuration = minutes;
        
        // Update UI
        if (!isCustom) {
            // Update dropdown to match the duration
            this.durationSelect.value = minutes.toString();
            this.customDurationInput.style.display = 'none';
        } else {
            // Set dropdown to custom
            this.durationSelect.value = 'custom';
            this.customDurationInput.style.display = 'block';
        }
        
        console.log(`Timer duration set to: ${minutes} minutes`);
    }
    
    /**
     * Start timer countdown
     */
    startTimer() {
        if (this.recordingMode !== 'timer') {
            console.warn('⏰ startTimer called but not in timer mode');
            return;
        }
        
        // Clear any existing timers first
        this.clearTimer();
        
        const durationMs = this.timerDuration * 60 * 1000; // Convert to milliseconds
        this.timerEndTime = Date.now() + durationMs;
        
        console.log(`⏰ Starting timer: ${this.timerDuration} minutes (${durationMs}ms)`);
        console.log(`⏰ Timer will expire at: ${new Date(this.timerEndTime).toLocaleTimeString()}`);
        
        // Show countdown display
        this.timerCountdown.style.display = 'flex';
        
        // Update countdown every second
        this.countdownInterval = setInterval(() => {
            this.updateCountdown();
        }, 1000);
        
        // Set timer to auto-stop
        this.timerInterval = setTimeout(() => {
            console.log('⏰ Timer timeout triggered, calling autoStopRecording...');
            this.autoStopRecording();
        }, durationMs);
        
        // Initial countdown update
        this.updateCountdown();
        
        console.log('⏰ Timer started successfully');
    }
    
    /**
     * Update countdown display
     */
    updateCountdown() {
        if (!this.timerEndTime) {
            return;
        }
        
        const remaining = Math.max(0, this.timerEndTime - Date.now());
        const minutes = Math.floor(remaining / 60000);
        const seconds = Math.floor((remaining % 60000) / 1000);
        
        const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
        this.countdownTime.textContent = formattedTime;
        
        // Don't clear timer here - let autoStopRecording handle it
        // The setTimeout in startTimer will trigger autoStopRecording when time is up
    }
    
    /**
     * Clear timer and countdown
     */
    clearTimer() {
        if (this.timerInterval) {
            clearTimeout(this.timerInterval);
            this.timerInterval = null;
        }
        if (this.countdownInterval) {
            clearInterval(this.countdownInterval);
            this.countdownInterval = null;
        }
        this.timerEndTime = null;
        this.timerCountdown.style.display = 'none';
    }
    
    /**
     * Auto-stop recording when timer expires
     */
    async autoStopRecording() {
        console.log('⏰ Timer expired, auto-stopping recording...');
        console.log('⏰ Current state:', {
            classStarted: this.classStarted,
            isRecording: this.isRecording,
            recordingMode: this.recordingMode
        });
        
        if (!this.classStarted) {
            console.warn('⏰ Class not started, skipping auto-stop');
            this.clearTimer();
            return;
        }
        
        // Clear timer first to prevent multiple calls
        this.clearTimer();
        
        // Show notification
        this.showNotification(`定时录制已结束（${this.timerDuration}分钟），正在停止...`, 'info');
        
        try {
            // Stop the class (which will handle upload and API call)
            console.log('⏰ Calling stopClass...');
            await this.stopClass();
            console.log('⏰ stopClass completed successfully');
        } catch (error) {
            console.error('⏰ Error in autoStopRecording:', error);
            this.showNotification('自动停止时出错: ' + error.message, 'error');
            // Try to reset UI even if there's an error
            this.resetClassUI();
        }
    }
    
    async startClass() {
        try {
            // Validate Student ID before starting
            if (!this.validateStudentId()) {
                this.showNotification('请输入有效的学生ID', 'error');
                this.studentIdInput.focus();
                return;
            }
            
            const studentId = this.studentIdInput.value.trim();
            
            // Show loading state
            this.startClassBtn.querySelector('.btn-text').style.display = 'none';
            this.startClassBtn.querySelector('.btn-loader').style.display = 'block';
            this.startClassBtn.disabled = true;
            
            // Start audio recording
            try {
                await this.audioRecorder.startRecording();
                console.log('Audio recording started successfully');
            } catch (recordingError) {
                console.error('Failed to start audio recording:', recordingError);
                this.showNotification('无法启动录音，请检查麦克风权限', 'error');
                throw recordingError;
            }
            
            // Call Python backend to start Star-System with Student ID
            console.log('DEBUG: About to call Python with teacher_id:', this.currentUser);
            console.log('DEBUG: Current user state before API call:', {
                currentUser: this.currentUser,
                studentId: studentId,
                mode: this.currentMode
            });
            const result = await this.callMainPython(this.currentMode, 'start', studentId, this.currentUser);
            
            if (result.success) {
                this.classStarted = true;
                this.isRecording = true;
                this.startClassBtn.classList.add('active');
                this.startClassBtn.querySelector('.btn-text').textContent = '停止上课';
                this.statusValue.textContent = '上课中';
                
                // Disable Student ID input during class
                this.studentIdInput.disabled = true;
                this.studentDropdownBtn.disabled = true;
                this.hideDropdown(); // Hide dropdown if open
                
                // Disable mode switching during class
                this.normalModeBtn.disabled = true;
                this.timerModeBtn.disabled = true;
                this.durationSelect.disabled = true;
                this.customDurationInput.disabled = true;
                
                // Update recording indicator
                this.recordBtn.classList.add('recording');
                this.recordLabel.textContent = '录制中...';
                this.recordIndicator.style.animation = 'pulse 1.5s infinite';
                
                // Prevent screen sleep during recording
                if (window.electronAPI && window.electronAPI.preventScreenSleep) {
                    try {
                        const result = await window.electronAPI.preventScreenSleep();
                        if (result && result.success) {
                            console.log('💤 Screen sleep prevention enabled');
                        } else {
                            console.warn('💤 Failed to prevent screen sleep:', result?.error);
                        }
                    } catch (error) {
                        console.error('💤 Error preventing screen sleep:', error);
                    }
                }
                
                // Start timer if in timer mode
                if (this.recordingMode === 'timer') {
                    this.startTimer();
                    this.showNotification(`课程已开始 (定时模式: ${this.timerDuration}分钟, 学生: ${studentId})`, 'success');
                } else {
                    this.showNotification(`课程已开始 (普通模式, 学生: ${studentId})`, 'success');
                }
                
                // Save student ID to history (async, but don't wait)
                this.addStudentToHistory(studentId).catch(error => {
                    console.error('Failed to add student to history:', error);
                });
                
                console.log(`Star-System started in ${this.currentMode} mode for student ${studentId}:`, result);
                
            } else {
                // Stop recording if class start failed
                try {
                    await this.audioRecorder.stopRecording();
                } catch (e) {
                    console.error('Error stopping recording after failed start:', e);
                }
                throw new Error(result.error || 'Failed to start Star-System');
            }
            
        } catch (error) {
            console.error('Failed to start class:', error);
            this.showNotification(error.message || '启动课程失败', 'error');
        } finally {
            // Reset button state
            this.startClassBtn.querySelector('.btn-text').style.display = 'block';
            this.startClassBtn.querySelector('.btn-loader').style.display = 'none';
            this.startClassBtn.disabled = false;
        }
    }
    
    async stopClass() {
        try {
            console.log('🛑 stopClass called');
            const studentId = this.studentIdInput.value.trim();
            const teacherId = this.currentUser;

            // Clear timer if active
            this.clearTimer();

            // Allow screen sleep after recording stops
            if (window.electronAPI && window.electronAPI.allowScreenSleep) {
                try {
                    const result = await window.electronAPI.allowScreenSleep();
                    if (result && result.success) {
                        console.log('💤 Screen sleep prevention disabled');
                    } else {
                        console.warn('💤 Failed to allow screen sleep:', result?.error);
                    }
                } catch (error) {
                    console.error('💤 Error allowing screen sleep:', error);
                }
            }

            // Show processing overlay immediately (before stopping recording)
            console.log('🛑 Showing processing overlay...');
            this.showProcessingOverlay();
            this.updateProcessingStep('upload', 'active');

            // Stop audio recording first
            let audioBlob = null;
            if (this.isRecording && this.audioRecorder) {
                try {
                    console.log('🛑 Stopping audio recording...');
                    audioBlob = await this.audioRecorder.stopRecording();
                    console.log('🛑 Audio recording stopped, blob size:', audioBlob ? audioBlob.size : 0);
                } catch (recordingError) {
                    console.error('🛑 Error stopping recording:', recordingError);
                    this.showNotification('停止录音时出错', 'warning');
                }
            } else {
                console.warn('🛑 No active recording to stop');
            }
            
            // Upload audio to COS if recording was successful
            let audioUrl = null;
            if (audioBlob && audioBlob.size > 0) {
                try {
                    console.log('Uploading audio to COS...');
                    this.updateProcessingStep('upload', 'active');
                    
                    // Convert blob to base64 for IPC
                    const reader = new FileReader();
                    const base64Audio = await new Promise((resolve, reject) => {
                        reader.onloadend = () => {
                            const base64 = reader.result.split(',')[1]; // Remove data:audio/webm;base64, prefix
                            resolve(base64);
                        };
                        reader.onerror = reject;
                        reader.readAsDataURL(audioBlob);
                    });
                    
                    // Generate filename with timestamp and student ID
                    const timestamp = Date.now();
                    const fileName = `${timestamp}_${studentId || 'unknown'}.webm`;
                    
                    // Upload via IPC
                    if (window.electronAPI && window.electronAPI.uploadAudioToCOS) {
                        const uploadResult = await window.electronAPI.uploadAudioToCOS(base64Audio, fileName);
                        if (uploadResult && uploadResult.success) {
                            audioUrl = uploadResult.url;
                            console.log('Audio uploaded successfully:', audioUrl);
                            this.updateProcessingStep('upload', 'completed');
                        } else {
                            throw new Error('Upload failed: ' + (uploadResult?.error || 'Unknown error'));
                        }
                    } else {
                        throw new Error('Electron API not available');
                    }
                } catch (uploadError) {
                    console.error('Failed to upload audio:', uploadError);
                    this.showNotification('音频上传失败: ' + uploadError.message, 'error');
                    // Continue even if upload fails
                }
            } else {
                console.warn('No audio blob to upload');
                this.updateProcessingStep('upload', 'completed');
            }
            
            // Wait 1.5 seconds before returning to dashboard
            setTimeout(() => {
                this.hideProcessingOverlay();
                this.resetClassUI();
            }, 1500);
            
        } catch (error) {
            console.error('Failed to stop class:', error);
            this.hideProcessingOverlay();
            this.showNotification(error.message || '停止课程失败', 'error');
        }
    }

    async triggerAnalysisRequest(audioUrl, studentId, teacherId) {
        // This method runs in background - no UI updates needed
        if (!audioUrl) {
            return;
        }

        if (!teacherId || !studentId) {
            console.warn('Missing teacher or student information for analysis request.', {
                teacherId,
                studentId
            });
            return;
        }

        const fetchFn = (typeof window !== 'undefined' && window.fetch)
            ? window.fetch.bind(window)
            : (typeof fetch !== 'undefined' ? fetch.bind(globalThis) : null);

        if (!fetchFn) {
            console.warn('Fetch API is not available. Skipping analysis request.');
            return;
        }

        try {
            // Send request without waiting for response
            const response = await fetchFn('https://jsbgwdooqbgq.sealosbja.site/api/transcribe-and-analyze', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    recording_mode: 'offline',
                    teacher_id: teacherId,
                    student_id: studentId,
                    MIC: {
                        url:audioUrl
                    }
                })
            });

            if (!response.ok) {
                throw new Error(`分析请求失败，HTTP 状态码: ${response.status}`);
            }

            // Read response in background (don't block)
            response.json().catch(() => null).then(() => {
                console.log('Analysis API request completed successfully.');
            });
        } catch (error) {
            console.error('Analysis API request failed:', error);
            // Don't show notification - this runs in background
        }
    }

    showProcessingOverlay() {
        const overlay = document.getElementById('processingOverlay');
        overlay.style.display = 'flex';
        
        // Reset all steps to initial state
        const steps = ['step-transcription', 'step-analysis', 'step-upload'];
        steps.forEach(stepId => {
            const step = document.getElementById(stepId);
            if (step) {
                step.classList.remove('active', 'completed');
            }
        });
        
        // Start with upload step (since we're uploading audio)
        const uploadStep = document.getElementById('step-upload');
        if (uploadStep) {
            uploadStep.classList.add('active');
        }
    }

    updateProcessingStep(stepName, status = 'active') {
        const stepMap = {
            'transcription': 'step-transcription',
            'analysis': 'step-analysis', 
            'upload': 'step-upload'
        };
        
        const stepId = stepMap[stepName];
        if (!stepId) return;
        
        const step = document.getElementById(stepId);
        
        if (status === 'completed') {
            step.classList.remove('active');
            step.classList.add('completed');
        } else if (status === 'active') {
            step.classList.add('active');
        }
    }

    async monitorAnalysisPipeline() {
        try {
            // This is a pure frontend project - no server to poll
            // Simulate processing steps with time-based updates
            console.log('Frontend mode: Simulating analysis pipeline');
            
            // Start with transcription step
            this.updateProcessingStep('transcription', 'active');
            await this.delay(2000); // 2 seconds
            
            // Move to analysis step
            this.updateProcessingStep('transcription', 'completed');
            this.updateProcessingStep('analysis', 'active');
            await this.delay(3000); // 3 seconds
            
            // Complete all steps
            this.updateProcessingStep('analysis', 'completed');
            this.updateProcessingStep('upload', 'completed');
            
            // Show success
            this.showProcessingSuccess(true);
            
        } catch (error) {
            console.error('Analysis pipeline monitoring failed:', error);
            this.hideProcessingOverlay();
            this.showNotification('分析处理失败', 'error');
        }
    }

    async waitForUploadCompletion() {
        // Poll the server to check if upload is complete
        // This simulates checking the actual analysis results
        return new Promise((resolve) => {
            // Simulate random chance of having data or no data
            setTimeout(() => {
                // In reality, this would check server logs or status endpoint
                // For now, we'll assume upload attempt was made regardless of data
                resolve(true); // Always resolve as attempt was made
            }, 2000);
        });
    }

    showProcessingSuccess(hasData = true) {
        const overlay = document.getElementById('processingOverlay');
        const title = document.getElementById('processingTitle');
        const message = document.getElementById('processingMessage');
        const warning = overlay.querySelector('.processing-warning span:last-child');
        
        if (hasData) {
            overlay.classList.add('success');
            title.textContent = '上传完成！';
            message.textContent = '音频已成功上传到云端';
        } else {
            overlay.classList.add('no-data');
            title.textContent = '上传完成！';
            message.textContent = '音频上传完成';
        }
        
        if (warning) {
            warning.textContent = '您现在可以关闭笔记本电脑或开始新的课程';
        }
        
        // Immediately return to dashboard state
        this.hideProcessingOverlay();
        this.resetClassUI();
    }

    resetClassUI() {
        // Update UI state to ready for next class
        this.classStarted = false;
        this.isRecording = false;
        
        // Clear timer
        this.clearTimer();
        
        // Ensure screen sleep is allowed (safety measure)
        if (window.electronAPI && window.electronAPI.allowScreenSleep) {
            window.electronAPI.allowScreenSleep().catch(error => {
                console.error('💤 Error allowing screen sleep in resetClassUI:', error);
            });
        }
        
        this.startClassBtn.classList.remove('active');
        this.startClassBtn.querySelector('.btn-text').textContent = '准备开始';
        this.statusValue.textContent = '待机中';
        
        // Stop recording indicators
        this.recordBtn.classList.remove('recording');
        this.recordLabel.textContent = '点击开始';
        this.recordIndicator.style.animation = 'none';
        
        // Re-enable Student ID input
        this.studentIdInput.disabled = false;
        this.studentDropdownBtn.disabled = false;
        
        // Re-enable mode switching
        this.normalModeBtn.disabled = false;
        this.timerModeBtn.disabled = false;
        this.durationSelect.disabled = false;
        this.customDurationInput.disabled = false;
        
        this.showNotification('分析完成，可以开始新课程', 'success');
    }

    hideProcessingOverlay() {
        const overlay = document.getElementById('processingOverlay');
        overlay.style.display = 'none';
        overlay.classList.remove('success', 'no-data');
        
        // Reset overlay content
        document.getElementById('processingTitle').textContent = '正在上传音频...';
        document.getElementById('processingMessage').textContent = '请保持设备开启，不要关闭笔记本电脑';
        const warning = overlay.querySelector('.processing-warning span:last-child');
        if (warning) {
            warning.textContent = '上传过程可能需要几秒钟，请耐心等待';
        }
    }

    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
    
    handleLogout() {
        // Clear session data and environment variables
        localStorage.removeItem('nebulaSession');
        delete window.nebula_env;
        
        // Show logout message
        this.showNotification('已退出登录', 'success');
        
        // Navigate back to login
        setTimeout(() => {
            if (window.electronAPI) {
                window.electronAPI.navigateToLogin();
            } else {
                window.location.href = 'login.html';
            }
        }, 1000);
    }
    
    handleKeyboardShortcuts(event) {
        // Space bar: toggle recording
        if (event.code === 'Space' && !event.target.matches('input, textarea, button')) {
            event.preventDefault();
            this.toggleRecording();
        }
        
        // Enter: toggle class
        if (event.code === 'Enter' && !event.target.matches('input, textarea')) {
            event.preventDefault();
            this.toggleClass();
        }
        
        // Escape: stop everything
        if (event.code === 'Escape') {
            event.preventDefault();
            if (this.isRecording) this.stopRecording();
            if (this.classStarted) this.stopClass();
        }
        
        // Ctrl/Cmd + L: logout
        if ((event.ctrlKey || event.metaKey) && event.code === 'KeyL') {
            event.preventDefault();
            this.handleLogout();
        }
    }
    
    showNotification(message, type = 'info') {
        // Create notification element
        const notification = document.createElement('div');
        notification.className = `notification notification-${type}`;
        notification.textContent = message;
        
        // Style the notification
        Object.assign(notification.style, {
            position: 'fixed',
            top: '20px',
            right: '20px',
            padding: '15px 20px',
            borderRadius: '10px',
            color: 'white',
            fontWeight: '500',
            fontSize: '14px',
            zIndex: '10000',
            opacity: '0',
            transform: 'translateX(100%)',
            transition: 'all 0.3s ease',
            maxWidth: '300px',
            wordWrap: 'break-word'
        });
        
        // Set background color based on type
        const colors = {
            success: 'linear-gradient(135deg, #27ae60, #2ecc71)',
            error: 'linear-gradient(135deg, #e74c3c, #c0392b)',
            warning: 'linear-gradient(135deg, #f39c12, #e67e22)',
            info: 'linear-gradient(135deg, #3498db, #2980b9)'
        };
        notification.style.background = colors[type] || colors.info;
        notification.style.boxShadow = '0 4px 15px rgba(0, 0, 0, 0.2)';
        
        document.body.appendChild(notification);
        
        // Animate in
        setTimeout(() => {
            notification.style.opacity = '1';
            notification.style.transform = 'translateX(0)';
        }, 100);
        
        // Auto-remove after 3 seconds
        setTimeout(() => {
            notification.style.opacity = '0';
            notification.style.transform = 'translateX(100%)';
            setTimeout(() => {
                document.body.removeChild(notification);
            }, 300);
        }, 3000);
    }
    
    // Method to integrate with main.py via HTTP API
    async callMainPython(mode, action, studentId = null, teacherId = null) {
        try {
            console.log(`DEBUG: callMainPython called with parameters:`);
            console.log(`  mode: ${mode}`);
            console.log(`  action: ${action}`);
            console.log(`  studentId: ${studentId}`);
            console.log(`  teacherId: ${teacherId}`);
            console.log(`  teacherId type: ${typeof teacherId}`);
            
            // This is a pure frontend project - no server needed
            // Return success response directly for start/stop actions
            if (action === 'start') {
                console.log('DEBUG: Starting class in frontend mode (no server required)');
                return {
                    success: true,
                    message: '课程已启动',
                    mode: mode,
                    studentId: studentId,
                    teacherId: teacherId
                };
                
            } else if (action === 'stop') {
                console.log('DEBUG: Stopping class in frontend mode (no server required)');
                return {
                    success: true,
                    message: '课程已停止'
                };
                
            } else if (action === 'status') {
                // Return status indicating no server process
                return {
                    success: true,
                    isRunning: false,
                    hasProcess: false,
                    message: '前端模式 - 无服务器进程'
                };
            }
            
            throw new Error(`Unknown action: ${action}`);
            
        } catch (error) {
            console.error('Failed to call Star-System:', error);
            throw error;
        }
    }
}

// Session validation
function validateSession() {
    const sessionData = localStorage.getItem('nebulaSession');
    if (!sessionData) {
        window.location.href = 'login.html';
        return false;
    }
    
    try {
        const session = JSON.parse(sessionData);
        if (!session.isAuthenticated) {
            window.location.href = 'login.html';
            return false;
        }
        
        // Check if session expired (24 hours)
        const loginTime = new Date(session.loginTime);
        const now = new Date();
        const hoursDiff = (now - loginTime) / (1000 * 60 * 60);
        
        if (hoursDiff > 24) {
            localStorage.removeItem('nebulaSession');
            window.location.href = 'login.html';
            return false;
        }
        
        return true;
    } catch (error) {
        console.error('Invalid session data:', error);
        localStorage.removeItem('nebulaSession');
        window.location.href = 'login.html';
        return false;
    }
}

// Initialize dashboard when page loads
document.addEventListener('DOMContentLoaded', () => {
    if (validateSession()) {
        new DashboardManager();
    }
});

// Add CSS animations for page transitions
const style = document.createElement('style');
style.textContent = `
    @keyframes slideOutLeft {
        from { transform: translateX(0); opacity: 1; }
        to { transform: translateX(-100%); opacity: 0; }
    }
    
    @keyframes slideInRight {
        from { transform: translateX(100%); opacity: 0; }
        to { transform: translateX(0); opacity: 1; }
    }
    
    /* Location label (increase font size to match design) */
    #locationLabel {
        font-size: 16px;
        font-weight: 600;
        color: #222;
    }
    /* Small help icon next to select */
    #locationHelp {
        background: transparent;
        border: none;
        cursor: pointer;
        padding: 4px;
        vertical-align: middle;
        color: #666;
    }
    #locationHelp:hover {
        color: #111;
    }
`;
document.head.appendChild(style);

