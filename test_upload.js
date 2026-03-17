/**
 * 音频上传功能测试脚本
 * 用于测试1MB分片上传是否正常工作
 */

import cosAudioUploadMb from './api/cosAudioUploadMb.js';

// 测试配置
const TEST_CONFIG = {
    teacherId: 'test_teacher_001',
    studentId: 'test_student_001',
    region: 'eu-frankfurt', // 根据你的实际区域修改
    bucket: 'your-bucket-name' // 根据你的实际bucket修改
};

/**
 * 生成测试音频数据（模拟1MB的PCM音频数据）
 */
function generateTestAudioData(sizeInMB = 1) {
    const size = sizeInMB * 1024 * 1024;
    const buffer = new ArrayBuffer(size);
    const view = new Uint8Array(buffer);

    // 填充随机数据模拟音频
    for (let i = 0; i < size; i++) {
        view[i] = Math.floor(Math.random() * 256);
    }

    return buffer;
}

/**
 * 测试初始化上传任务
 */
async function testInitUpload() {
    console.log('\n=== 测试1：初始化上传任务 ===');

    try {
        const timestamp = Math.floor(Date.now() / 1000);
        const result = await cosAudioUploadMb.initCosAudioUploadMb({
            teacherId: TEST_CONFIG.teacherId,
            studentId: TEST_CONFIG.studentId,
            timestamp: timestamp,
            region: TEST_CONFIG.region,
            bucket: TEST_CONFIG.bucket
        });

        console.log('✅ 初始化成功');
        console.log('任务ID:', result.taskId);
        console.log('任务名称:', result.taskName);

        return result;
    } catch (error) {
        console.error('❌ 初始化失败:', error);
        throw error;
    }
}

/**
 * 测试上传单个分片
 */
async function testUploadChunk(taskId, taskName, chunkNumber, isLastChunk = false) {
    console.log(`\n=== 测试2.${chunkNumber + 1}：上传分片 ${chunkNumber} ===`);

    try {
        // 生成1MB测试数据
        const audioData = generateTestAudioData(1);

        // 构造分片数据
        const chunkPayload = {
            chunk: {
                frameBuffer: [audioData], // 包装成数组
                pcmParams: {
                    sampleRate: 16000,
                    channels: 1,
                    bitsPerSample: 16
                }
            },
            taskId: taskId,
            taskName: taskName,
            chunkNumber: chunkNumber,
            isLastChunk: isLastChunk
        };

        console.log(`📤 上传分片 ${chunkNumber}...`);
        console.log(`   大小: ${audioData.byteLength} bytes (${(audioData.byteLength / 1024 / 1024).toFixed(2)} MB)`);
        console.log(`   最后分片: ${isLastChunk}`);

        const startTime = Date.now();
        const result = await cosAudioUploadMb.uploadCosAudioChunk(chunkPayload);
        const duration = Date.now() - startTime;

        console.log(`✅ 分片 ${chunkNumber} 上传成功`);
        console.log(`   耗时: ${(duration / 1000).toFixed(2)} 秒`);
        console.log(`   速度: ${((audioData.byteLength / 1024) / (duration / 1000)).toFixed(2)} KB/s`);

        return result;
    } catch (error) {
        console.error(`❌ 分片 ${chunkNumber} 上传失败:`, error);
        throw error;
    }
}

/**
 * 测试完整的上传流程
 */
async function testCompleteUpload() {
    console.log('\n╔════════════════════════════════════════╗');
    console.log('║   音频上传功能测试（1MB分片）         ║');
    console.log('╚════════════════════════════════════════╝');

    try {
        // 步骤1：初始化上传任务
        const initResult = await testInitUpload();

        // 步骤2：上传3个分片（模拟3MB的音频）
        const totalChunks = 3;
        for (let i = 0; i < totalChunks; i++) {
            const isLastChunk = (i === totalChunks - 1);
            await testUploadChunk(
                initResult.taskId,
                initResult.taskName,
                i,
                isLastChunk
            );

            // 分片之间稍微延迟，避免过快
            if (!isLastChunk) {
                await new Promise(resolve => setTimeout(resolve, 500));
            }
        }

        console.log('\n╔════════════════════════════════════════╗');
        console.log('║   ✅ 所有测试通过！                    ║');
        console.log('╚════════════════════════════════════════╝');
        console.log('\n测试总结:');
        console.log(`  - 分片大小: 1MB`);
        console.log(`  - 上传分片数: ${totalChunks}`);
        console.log(`  - 总数据量: ${totalChunks}MB`);
        console.log(`  - 超时设置: 300秒 (5分钟)`);

    } catch (error) {
        console.log('\n╔════════════════════════════════════════╗');
        console.log('║   ❌ 测试失败                          ║');
        console.log('╚════════════════════════════════════════╝');
        console.error('\n错误详情:', error);

        // 输出调试信息
        console.log('\n调试信息:');
        console.log('  - 请检查网络连接');
        console.log('  - 请确认服务器地址正确');
        console.log('  - 请确认认证token有效');
        console.log('  - 请查看服务器日志');
    }
}

// 运行测试
testCompleteUpload();
