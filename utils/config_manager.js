// Configuration Manager for Nebula Star-System
// Handles COS credentials and other app settings
// Works in both development and packaged environments

const fs = require('fs');
const path = require('path');
const { app } = require('electron');

class ConfigManager {
    constructor() {
        this.configDir = null;
        this.configFile = null;
        this.config = null;
        this.initializePaths();
    }

    initializePaths() {
        // Get user data directory
        // macOS: ~/Library/Application Support/Nebula Star-System
        // Windows: %APPDATA%\Nebula Star-System
        // Linux: ~/.config/Nebula Star-System
        if (app && app.isPackaged) {
            // Get product name from package.json
            const packageJson = require('../../package.json');
            const productName = packageJson.build?.productName || packageJson.name || 'Nebula Star-System';
            
            console.log('📱 ConfigManager: Initializing paths');
            console.log('   Platform:', process.platform);
            console.log('   Product name:', productName);
            console.log('   App name (from app.getName()):', app.getName());
            
            // On Windows, ALWAYS directly construct the correct path
            // app.getPath('userData') is unreliable on Windows even after app.setName()
            let userDataPath;
            if (process.platform === 'win32') {
                // Windows: ALWAYS use appData + productName directly
                // Use hardcoded correct name as fallback to ensure path is always correct
                const appDataPath = app.getPath('appData');
                // CRITICAL: Use hardcoded correct name to avoid any issues with productName
                const correctAppName = 'Nebula Star-System';
                userDataPath = path.join(appDataPath, correctAppName);
                console.log('📁 Windows: ALWAYS constructing path directly (not using app.getPath("userData"))');
                console.log('   appData:', appDataPath);
                console.log('   productName from package.json:', productName);
                console.log('   Using hardcoded correct name:', correctAppName);
                console.log('   Constructed path:', userDataPath);
                
                // Verify the constructed path doesn't contain wrong name
                if (userDataPath.includes('nebula-star-system')) {
                    console.error('❌ ERROR: Constructed path still contains "nebula-star-system"!');
                    console.error('   This should NEVER happen. Path:', userDataPath);
                    // Force correct path even if something went wrong
                    userDataPath = path.join(appDataPath, correctAppName);
                    console.error('   Forced correct path:', userDataPath);
                } else {
                    console.log('✅ Constructed path is correct (does not contain "nebula-star-system")');
                }
                
                // For reference only - we don't use this on Windows
                const userDataFromApp = app.getPath('userData');
                console.log('   app.getPath("userData") (for reference only):', userDataFromApp);
                if (userDataFromApp.includes('nebula-star-system')) {
                    console.log('   ⚠️  app.getPath("userData") returned wrong path (expected, we ignore it)');
                }
            } else {
                // macOS/Linux: Use app.getPath('userData')
                userDataPath = app.getPath('userData');
                console.log('📁 Config directory (userData):', userDataPath);
            }
            
            this.configDir = userDataPath;
            
            // Check for legacy path (nebula-star-system) for backward compatibility
            const appSupportPath = app.getPath('appData');
            const legacyPath = path.join(appSupportPath, 'nebula-star-system');
            const currentPath = this.configDir;
            const legacyConfigFile = path.join(legacyPath, 'cos-config.json');
            const currentConfigFile = path.join(currentPath, 'cos-config.json');
            
            console.log('📁 Legacy config path:', legacyConfigFile);
            console.log('📁 Current config path:', currentConfigFile);
            console.log('📁 Legacy config exists:', fs.existsSync(legacyConfigFile));
            console.log('📁 Current config exists:', fs.existsSync(currentConfigFile));
            
            // ALWAYS ensure current directory exists
            if (!fs.existsSync(currentPath)) {
                try {
                    fs.mkdirSync(currentPath, { recursive: true });
                    console.log('✅ Created config directory:', currentPath);
                } catch (error) {
                    console.error('❌ Failed to create config directory:', error);
                }
            }
            
            // If legacy config exists but current doesn't, migrate it
            if (fs.existsSync(legacyConfigFile) && !fs.existsSync(currentConfigFile)) {
                console.log('📦 Found legacy config, migrating from:', legacyPath);
                try {
                    // Copy legacy config to current location
                    const legacyConfig = fs.readFileSync(legacyConfigFile, 'utf8');
                    fs.writeFileSync(currentConfigFile, legacyConfig, 'utf8');
                    console.log('✅ Migrated config from legacy path to:', currentConfigFile);
                    console.log('   Config content length:', legacyConfig.length);
                } catch (error) {
                    console.error('⚠️  Failed to migrate config:', error.message);
                    console.error('   Will continue with current path');
                }
            } else if (fs.existsSync(legacyConfigFile) && fs.existsSync(currentConfigFile)) {
                console.log('ℹ️  Both legacy and current config exist');
                console.log('   Using current config:', currentConfigFile);
            } else if (!fs.existsSync(legacyConfigFile) && !fs.existsSync(currentConfigFile)) {
                console.log('ℹ️  No config file exists yet (will be created on first save)');
            }
        } else {
            // For development, use project root
            this.configDir = path.join(__dirname, '../../');
        }
        
        this.configFile = path.join(this.configDir, 'cos-config.json');
        console.log('📄 Final config file path:', this.configFile);
    }

    // Load configuration from file
    loadConfig() {
        try {
            console.log('📂 loadConfig() called');
            console.log('   Config file path:', this.configFile);
            console.log('   Config directory:', this.configDir);
            console.log('   Config directory exists:', fs.existsSync(this.configDir));
            console.log('   Config file exists:', fs.existsSync(this.configFile));
            
            if (fs.existsSync(this.configFile)) {
                const configData = fs.readFileSync(this.configFile, 'utf8');
                console.log('   Config file size:', configData.length, 'bytes');
                console.log('   Config file content (first 200 chars):', configData.substring(0, 200));
                this.config = JSON.parse(configData);
                console.log('✅ Loaded COS config from:', this.configFile);
                console.log('   Config keys:', Object.keys(this.config));
                return this.config;
            } else {
                console.log('ℹ️  COS config file not found:', this.configFile);
                console.log('   Will try to create directory if needed');
                // Try to create directory if it doesn't exist
                if (!fs.existsSync(this.configDir)) {
                    try {
                        fs.mkdirSync(this.configDir, { recursive: true });
                        console.log('✅ Created config directory:', this.configDir);
                    } catch (mkdirError) {
                        console.error('❌ Failed to create config directory:', mkdirError);
                    }
                }
                this.config = {};
                return this.config;
            }
        } catch (error) {
            console.error('❌ Error loading config:', error);
            console.error('   Error message:', error.message);
            console.error('   Error stack:', error.stack);
            this.config = {};
            return this.config;
        }
    }

    // Save configuration to file
    saveConfig(config) {
        try {
            // Ensure config directory exists
            if (!fs.existsSync(this.configDir)) {
                console.log('📁 Creating config directory:', this.configDir);
                fs.mkdirSync(this.configDir, { recursive: true });
            }

            // Merge with existing config
            this.config = { ...this.config, ...config };
            
            // Write to file
            fs.writeFileSync(this.configFile, JSON.stringify(this.config, null, 2), 'utf8');
            console.log('✅ Saved COS config to:', this.configFile);
            return true;
        } catch (error) {
            console.error('❌ Error saving config:', error);
            console.error('   Config directory:', this.configDir);
            console.error('   Config file:', this.configFile);
            return false;
        }
    }

    // Get COS credentials
    getCOSCredentials() {
        // First try to load from file
        if (!this.config) {
            this.loadConfig();
        }

        // Priority order:
        // 1. Config file (for packaged apps)
        // 2. Environment variables (for development)
        const secretId = this.config?.TENCENT_SECRET_ID || process.env.TENCENT_SECRET_ID;
        const secretKey = this.config?.TENCENT_SECRET_KEY || process.env.TENCENT_SECRET_KEY;

        // Enhanced debugging
        console.log('🔍 getCOSCredentials() called');
        console.log('   Config file path:', this.configFile);
        console.log('   Config file exists:', fs.existsSync(this.configFile));
        console.log('   Config loaded:', !!this.config);
        console.log('   Config keys:', this.config ? Object.keys(this.config) : 'none');
        console.log('   secretId from config:', !!this.config?.TENCENT_SECRET_ID);
        console.log('   secretKey from config:', !!this.config?.TENCENT_SECRET_KEY);
        console.log('   secretId from env:', !!process.env.TENCENT_SECRET_ID);
        console.log('   secretKey from env:', !!process.env.TENCENT_SECRET_KEY);
        console.log('   Final secretId:', !!secretId);
        console.log('   Final secretKey:', !!secretKey);
        console.log('   hasCredentials:', !!(secretId && secretKey));

        return {
            secretId,
            secretKey,
            hasCredentials: !!(secretId && secretKey),
            configPath: this.configFile,
            configExists: fs.existsSync(this.configFile)
        };
    }

    // Set COS credentials
    setCOSCredentials(secretId, secretKey) {
        return this.saveConfig({
            TENCENT_SECRET_ID: secretId,
            TENCENT_SECRET_KEY: secretKey
        });
    }

    // Get config file path (for user reference)
    getConfigFilePath() {
        return this.configFile;
    }
}

// Create singleton instance
let configManagerInstance = null;

function getConfigManager() {
    if (!configManagerInstance) {
        configManagerInstance = new ConfigManager();
    }
    return configManagerInstance;
}

module.exports = {
    ConfigManager,
    getConfigManager
};

