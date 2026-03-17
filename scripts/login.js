// Login page JavaScript functionality
class LoginManager {
    constructor() {
        this.form = document.getElementById('loginForm');
        this.usernameInput = document.getElementById('username');
        this.passwordInput = document.getElementById('password');
        this.loginButton = this.form.querySelector('.login-button');
        
        this.init();
    }
    
    init() {
        this.form.addEventListener('submit', this.handleLogin.bind(this));
        this.addInputValidation();
        this.addKeyboardShortcuts();
    }
    
    async handleLogin(event) {
        event.preventDefault();
        
        console.log('🔐 ========== LOGIN START ==========');
        console.log('🔐 Login form submitted');
        console.log('   Timestamp:', new Date().toISOString());
        
        const username = this.usernameInput.value.trim();
        const password = this.passwordInput.value.trim();
        
        console.log('   Username:', username);
        console.log('   Password length:', password.length);
        console.log('   window.electronAPI exists:', !!window.electronAPI);
        console.log('   window.electronAPI.setCOSCredentials exists:', !!(window.electronAPI && window.electronAPI.setCOSCredentials));
        
        // Basic validation
        if (!username || !password) {
            this.showError('请输入用户名和密码');
            return;
        }
        
        this.setLoading(true);
        
        try {
            
            console.log('📡 Calling authenticateUser...');
            
            // Authenticate user against database
            const authResult = await this.authenticateUser(username, password);
            
            
            console.log('📡 authenticateUser returned:', {
                success: authResult.success,
                hasCosCredentials: !!authResult.cosCredentials,
                hasTeacher: !!authResult.teacher
            });
            
            if (authResult.success) {
                this.showSuccess('登陆成功！正在跳转...');
                
                // Store user session with token
                const token = authResult && authResult.teacher ? authResult.teacher.sessionToken : null;
                this.storeUserSession(username, token);
                
                // Save COS credentials if provided by API
                console.log('🔍 Checking for COS credentials in login response...');
                console.log('   authResult.cosCredentials:', authResult.cosCredentials);
                console.log('   window.electronAPI exists:', !!window.electronAPI);
                console.log('   window.electronAPI.setCOSCredentials exists:', !!(window.electronAPI && window.electronAPI.setCOSCredentials));
                
                if (authResult.cosCredentials && window.electronAPI && window.electronAPI.setCOSCredentials) {
                    try {
                        console.log('💾 Saving COS credentials from API response...');
                        console.log('   secretId length:', authResult.cosCredentials.secretId ? authResult.cosCredentials.secretId.length : 0);
                        console.log('   secretKey length:', authResult.cosCredentials.secretKey ? authResult.cosCredentials.secretKey.length : 0);
                        
                        // Use IPC to save credentials in main process
                        const saveResult = await window.electronAPI.setCOSCredentials(
                            authResult.cosCredentials.secretId,
                            authResult.cosCredentials.secretKey
                        );
                        
                        console.log('   Save result:', saveResult);
                        
                        if (saveResult && saveResult.success) {
                            console.log('✅ COS credentials saved successfully');
                        } else {
                            console.warn('⚠️  Failed to save COS credentials:', saveResult?.error || 'Unknown error');
                        }
                    } catch (error) {
                        console.error('❌ Error saving COS credentials:', error);
                        console.error('   Error message:', error.message);
                        console.error('   Error stack:', error.stack);
                        // Don't block login flow if credential save fails
                    }
                } else {
                    if (!authResult.cosCredentials) {
                        console.warn('⚠️  No COS credentials found in login response');
                        console.warn('   This is normal if API does not return credentials');
                    }
                    if (!window.electronAPI) {
                        console.warn('⚠️  window.electronAPI not available');
                    }
                    if (window.electronAPI && !window.electronAPI.setCOSCredentials) {
                        console.warn('⚠️  window.electronAPI.setCOSCredentials not available');
                    }
                }
                
                // Redirect to main application after short delay
                console.log('🔐 ========== LOGIN SUCCESS, REDIRECTING ==========');
                setTimeout(() => {
                    this.redirectToMainApp();
                }, 1500);
            } else {
                this.showError(authResult.message || '用户名或密码错误');
            }
        } catch (error) {
            console.error('Login error:', error);
            this.showError('登陆失败，请稍后重试');
        } finally {
            this.setLoading(false);
        }
    }
    
    async authenticateUser(username, password) {
        try {
            // Basic validation
            if (!username || username.length < 3) {
                return {
                    success: false,
                    message: '用户名至少需要3个字符'
                };
            }
            
            if (!password || password.length < 6) {
                return {
                    success: false,
                    message: '密码至少需要6个字符'
                };
            }
            
            // Call backend API for real authentication
            if (typeof request === 'undefined') {
                throw new Error('Request API not available');
            }
            
            console.log('Authenticating user with backend API:', username);
            
            const response = await request.post('/nodejs/api/auth/login', {
                username: username,
                password: password
            });
            
            
            
            console.log('📡 ========== API RESPONSE RECEIVED ==========');
            console.log('📡 API response received');
            console.log('   Response type:', typeof response);
            console.log('   Response is null/undefined:', response === null || response === undefined);
            if (response) {
                console.log('   Response keys:', Object.keys(response));
                console.log('   Response success:', response.success);
                console.log('   Response has teacher:', !!response.teacher);
                console.log('   Response has env_content:', !!response.env_content);
                console.log('   Response has TENCENT_SECRET_ID:', !!response.TENCENT_SECRET_ID);
                console.log('   Response has TENCENT_SECRET_KEY:', !!response.TENCENT_SECRET_KEY);
                try {
                    const responseStr = JSON.stringify(response, null, 2);
                    console.log('   Full response (first 2000 chars):', responseStr.substring(0, 2000));
                    if (responseStr.length > 2000) {
                        console.log('   ... (truncated, total length:', responseStr.length, 'chars)');
                    }
                } catch (e) {
                    console.error('   Failed to stringify response:', e);
                }
            } else {
                console.error('   ❌ Response is null or undefined!');
            }
            
            // Check if authentication was successful
            if (response && response.success) {
                console.log('🔍 Login successful, checking for COS credentials in response...');
                console.log('   Response keys:', Object.keys(response));
                console.log('   response.env_content exists:', !!response.env_content);
                console.log('   response.TENCENT_SECRET_ID exists:', !!response.TENCENT_SECRET_ID);
                console.log('   response.TENCENT_SECRET_KEY exists:', !!response.TENCENT_SECRET_KEY);
                
                // Extract COS credentials from response if available
                // API may return credentials in env_content or directly in response
                let cosCredentials = null;
                if (response.env_content) {
                    try {
                        console.log('   Found env_content, parsing...');
                        // env_content might be a string that needs parsing
                        const envData = typeof response.env_content === 'string' 
                            ? JSON.parse(response.env_content) 
                            : response.env_content;
                        console.log('   Parsed env_content keys:', Object.keys(envData));
                        if (envData.TENCENT_SECRET_ID && envData.TENCENT_SECRET_KEY) {
                            cosCredentials = {
                                secretId: envData.TENCENT_SECRET_ID,
                                secretKey: envData.TENCENT_SECRET_KEY
                            };
                            console.log('✅ Found COS credentials in env_content');
                        } else {
                            console.log('⚠️  env_content does not contain TENCENT_SECRET_ID or TENCENT_SECRET_KEY');
                        }
                    } catch (e) {
                        console.warn('❌ Failed to parse env_content:', e);
                    }
                }
                // Also check direct response fields
                if (!cosCredentials && response.TENCENT_SECRET_ID && response.TENCENT_SECRET_KEY) {
                    cosCredentials = {
                        secretId: response.TENCENT_SECRET_ID,
                        secretKey: response.TENCENT_SECRET_KEY
                    };
                    console.log('✅ Found COS credentials in direct response fields');
                }
                
                if (!cosCredentials) {
                    console.log('⚠️  No COS credentials found in login response');
                }
                
                return {
                    success: true,
                    message: response.message || '登录成功',
                    teacher: response.teacher || {
                        username: username,
                        name: username,
                        sessionToken: response.teacher?.sessionToken || 'token-' + Date.now()
                    },
                    cosCredentials: cosCredentials // Include COS credentials if available
                };
            } else {
                return {
                    success: false,
                    message: response?.message || '用户名或密码错误'
                };
            }
            
        } catch (error) {
            console.error('Authentication error details:', error);
            const errorMessage = error?.message || error?.data?.message || '网络错误，请稍后重试';
            return {
                success: false,
                message: errorMessage
            };
        }
    }
    
    storeUserSession(username, token) {
        const sessionData = {
            username: username,
            loginTime: new Date().toISOString(),
            isAuthenticated: true,
            token: token || null
        };
        
        localStorage.setItem('nebulaSession', JSON.stringify(sessionData));
        if (token) {
            localStorage.setItem('authToken', token);
        }
    }
    
    // In the LoginManager class, modify the redirectToMainApp method:
    async redirectToMainApp() {
        // Request microphone permission before navigating to dashboard
        await this.requestMicrophonePermission();
        
        // Check if running in Electron
        if (window.electronAPI) {
            // Use Electron navigation
            window.electronAPI.navigateToDashboard();
        } else {
            // Fallback to web navigation
            window.location.href = 'dashboard.html';
        }
    }
    
    async requestMicrophonePermission() {
        try {
            console.log('🎤 Requesting microphone permission...');
            // In a pure frontend project, we request permission directly from the browser
            // This will be handled when the user starts recording in the dashboard
            console.log('🎤 Microphone permission will be requested when recording starts');
        } catch (error) {
            console.log('⚠️ Permission request failed:', error);
            // Don't block login flow if permission request fails
        }
    }
    
    setLoading(isLoading) {
        if (isLoading) {
            this.loginButton.classList.add('loading');
            this.loginButton.textContent = '';
            this.loginButton.disabled = true;
        } else {
            this.loginButton.classList.remove('loading');
            this.loginButton.textContent = '登陆';
            this.loginButton.disabled = false;
        }
    }
    
    showError(message) {
        this.showMessage(message, 'error');
    }
    
    showSuccess(message) {
        this.showMessage(message, 'success');
    }
    
    showMessage(message, type) {
        // Remove existing messages
        const existingMessages = this.form.querySelectorAll('.error-message, .success-message');
        existingMessages.forEach(msg => msg.remove());
        
        // Create new message element
        const messageElement = document.createElement('div');
        messageElement.className = `${type}-message`;
        messageElement.textContent = message;
        messageElement.style.display = 'block';
        
        // Insert message before the first input group
        const firstInputGroup = this.form.querySelector('.input-group');
        this.form.insertBefore(messageElement, firstInputGroup);
        
        // Auto-hide error messages after 5 seconds
        if (type === 'error') {
            setTimeout(() => {
                if (messageElement.parentNode) {
                    messageElement.remove();
                }
            }, 5000);
        }
    }
    
    addInputValidation() {
        // Real-time validation feedback
        this.usernameInput.addEventListener('blur', () => {
            if (this.usernameInput.value.trim().length < 3) {
                this.usernameInput.style.borderColor = '#e74c3c';
            } else {
                this.usernameInput.style.borderColor = '';
            }
        });
        
        this.passwordInput.addEventListener('blur', () => {
            if (this.passwordInput.value.trim().length < 6) {
                this.passwordInput.style.borderColor = '#e74c3c';
            } else {
                this.passwordInput.style.borderColor = '';
            }
        });
        
        // Clear error styling on input
        [this.usernameInput, this.passwordInput].forEach(input => {
            input.addEventListener('input', () => {
                input.style.borderColor = '';
                // Clear any error messages when user starts typing
                const errorMessages = this.form.querySelectorAll('.error-message');
                errorMessages.forEach(msg => msg.remove());
            });
        });
    }
    
    addKeyboardShortcuts() {
        // Enter key to submit form
        document.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' && !this.loginButton.disabled) {
                this.form.dispatchEvent(new Event('submit'));
            }
        });
    }
}

// Always clear any existing session on login page load to force fresh authentication
function clearExistingSession() {
    localStorage.removeItem('nebulaSession');
    console.log('Previous session cleared - forcing fresh login');
}

// Initialize the application

console.log('🚀 Login script loaded');
console.log('   DOM ready:', document.readyState);
console.log('   window.electronAPI exists:', typeof window !== 'undefined' && !!window.electronAPI);

document.addEventListener('DOMContentLoaded', () => {
    clearExistingSession();
    new LoginManager();
});

// Add some visual enhancements
document.addEventListener('DOMContentLoaded', () => {
    // Add floating animation to the form
    const loginForm = document.querySelector('.login-form');
    let animationId;
    
    function floatAnimation() {
        const time = Date.now() * 0.001;
        const yOffset = Math.sin(time) * 3;
        loginForm.style.transform = `translateY(${yOffset}px)`;
        animationId = requestAnimationFrame(floatAnimation);
    }
    
    // Start floating animation
    floatAnimation();
    
    // Pause animation when user interacts with form
    const inputs = document.querySelectorAll('input');
    inputs.forEach(input => {
        input.addEventListener('focus', () => {
            if (animationId) {
                cancelAnimationFrame(animationId);
                loginForm.style.transform = 'translateY(0px)';
            }
        });
        
        input.addEventListener('blur', () => {
            if (!document.querySelector('input:focus')) {
                floatAnimation();
            }
        });
    });
});

