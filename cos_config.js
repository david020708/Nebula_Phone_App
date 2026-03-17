/**
 * Universal COS Bucket Configuration for Nebula Project (Node.js version)
 * Controls ALL COS operations (upload/download) between China and EU regions
 */

// ==================================================================
// UNIVERSAL BUCKET SWITCH - CHANGE THIS ONE LINE TO SWITCH EVERYTHING
// ==================================================================
// true  = Use EU/Frankfurt buckets (nebulaeu-1352755232, eu-frankfurt)
// false = Use China buckets (nebula-1352755232, ap-guangzhou)
// NOTE: For offline mode, Asia bucket may have better connectivity
const USE_EUROPE_BUCKET = true; // ← SWITCHING TO EU BUCKET TO MATCH JS CONFIG

// ==================================================================
// AUTOMATIC BUCKET CONFIGURATION (DO NOT MODIFY)
// ==================================================================
let COS_BUCKET, COS_REGION, COS_BUCKET_URL, REGION_NAME;

if (USE_EUROPE_BUCKET) {
    // EU/Frankfurt Configuration
    COS_BUCKET = "nebulaeu-1352755232";
    COS_REGION = "eu-frankfurt";
    COS_BUCKET_URL = "nebulaeu-1352755232.cos.eu-frankfurt.myqcloud.com";
    REGION_NAME = "EU/Frankfurt";
} else {
    // China/Guangzhou Configuration  
    COS_BUCKET = "nebula-1352755232";
    COS_REGION = "ap-guangzhou";
    COS_BUCKET_URL = "nebula-1352755232.cos.ap-guangzhou.myqcloud.com";
    REGION_NAME = "China/Guangzhou";
}

// ==================================================================
// CREDENTIAL DOWNLOAD URLS (AUTO-CONFIGURED)
// ==================================================================
const ENV_FILE_URL = `https://${COS_BUCKET_URL}/.env`;
const PRIVATE_KEY_URL = `https://${COS_BUCKET_URL}/privatekey.pem`;

// ==================================================================
// EXPORT CONFIGURATION
// ==================================================================
export default {
    USE_EUROPE_BUCKET,
    COS_BUCKET,
    COS_REGION,
    COS_BUCKET_URL,
    REGION_NAME,
    ENV_FILE_URL,
    PRIVATE_KEY_URL
};

// ==================================================================
// CONFIGURATION SUMMARY
// ==================================================================
console.log(`🌍 COS Configuration: ${REGION_NAME}`);
console.log(`📦 Bucket: ${COS_BUCKET}`);
console.log(`🗺️  Region: ${COS_REGION}`);
console.log(`📄 .env URL: ${ENV_FILE_URL}`);
console.log(`🔑 Private Key URL: ${PRIVATE_KEY_URL}`);
