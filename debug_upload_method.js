// 诊断脚本：检测前端会使用哪种上传方式
// 在你的 App 中运行这个脚本来确认

console.log('=== 🔍 上传方式诊断 ===');

// 检查1：uni对象是否存在
if (typeof uni !== 'undefined') {
    console.log('✅ uni对象存在');

    // 检查2：uni.uploadFile是否可用
    if (typeof uni.uploadFile === 'function') {
        console.log('✅ uni.uploadFile 可用');

        // 检查3：uni.writeFile是否可用
        if (typeof uni.writeFile === 'function') {
            console.log('✅ uni.writeFile 可用');
            console.log('');
            console.log('📊 结论：将使用【方式1】');
            console.log('   - 方法：uni.uploadFile');
            console.log('   - Content-Type: multipart/form-data');
            console.log('   - 文件字段名: chunk');
            console.log('   - 表单参数: chunkNumber, sampleRate, channels, bitsPerSample');
        } else {
            console.log('❌ uni.writeFile 不可用');
            console.log('');
            console.log('📊 结论：将使用【方式2】');
            console.log('   - 方法：request.put');
            console.log('   - Content-Type: application/json');
            console.log('   - 数据格式: JSON');
            console.log('   - chunk数据: Base64编码');
        }
    } else {
        console.log('❌ uni.uploadFile 不可用');
        console.log('');
        console.log('⚠️ 错误：无法上传音频数据');
    }
} else {
    console.log('❌ uni对象不存在');
    console.log('');
    console.log('⚠️ 错误：不在uni-app环境中');
}

console.log('');
console.log('=== 🔍 环境信息 ===');
try {
    const systemInfo = uni.getSystemInfoSync();
    console.log('平台:', systemInfo.platform);
    console.log('系统:', systemInfo.system);
    console.log('版本:', systemInfo.version);
    console.log('uni-app版本:', systemInfo.uniRuntimeVersion);
} catch (e) {
    console.log('无法获取系统信息:', e);
}
