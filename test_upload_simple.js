#!/usr/bin/env node

/**
 * 简单的HTTP测试脚本
 * 测试音频分片上传接口是否正常工作
 */

const https = require('https');
const http = require('http');

// 配置
const CONFIG = {
    baseURL: 'https://jcososnvyogo.sealosbja.site',
    teacherId: 'test_teacher_001',
    studentId: 'test_student_001',
    region: 'eu-frankfurt'
};

/**
 * 发送HTTP请求
 */
function request(options, data = null) {
    return new Promise((resolve, reject) => {
        const protocol = options.protocol === 'https:' ? https : http;

        const req = protocol.request(options, (res) => {
            let body = '';

            res.on('data', (chunk) => {
                body += chunk;
            });

            res.on('end', () => {
                try {
                    const result = {
                        statusCode: res.statusCode,
                        headers: res.headers,
                        body: body,
                        data: null
                    };

                    // 尝试解析JSON
                    try {
                        result.data = JSON.parse(body);
                    } catch (e) {
                        result.data = body;
                    }

                    resolve(result);
                } catch (error) {
                    reject(error);
                }
            });
        });

        req.on('error', (error) => {
            reject(error);
        });

        if (data) {
            req.write(data);
        }

        req.end();
    });
}

/**
 * 测试初始化接口
 */
async function testInit() {
    console.log('\n=== 测试1：初始化上传任务 ===');

    const url = new URL(`${CONFIG.baseURL}/api/cos-audio-upload-mb/init`);

    const payload = JSON.stringify({
        teacherId: CONFIG.teacherId,
        studentId: CONFIG.studentId,
        timestamp: Math.floor(Date.now() / 1000),
        region: CONFIG.region
    });

    const options = {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: url.pathname,
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(payload)
        }
    };

    console.log('📤 发送请求:', options.method, url.href);

    try {
        const response = await request(options, payload);

        console.log('📥 响应状态:', response.statusCode);
        console.log('📥 响应数据:', JSON.stringify(response.data, null, 2));

        if (response.statusCode === 200 && response.data) {
            console.log('✅ 初始化成功');
            return response.data;
        } else {
            console.log('❌ 初始化失败');
            return null;
        }
    } catch (error) {
        console.error('❌ 请求失败:', error.message);
        return null;
    }
}

/**
 * 生成测试音频数据
 */
function generateTestData(sizeInKB = 200) {
    const size = sizeInKB * 1024;
    const buffer = Buffer.alloc(size);

    // 填充随机数据
    for (let i = 0; i < size; i++) {
        buffer[i] = Math.floor(Math.random() * 256);
    }

    return buffer;
}

/**
 * 测试分片上传（JSON方式）
 */
async function testChunkUploadJSON(taskId, taskName, chunkNumber, isLastChunk = false) {
    console.log(`\n=== 测试2.${chunkNumber + 1}：上传分片 ${chunkNumber} (JSON方式, 200KB) ===`);

    const url = new URL(`${CONFIG.baseURL}/api/cos-audio-upload-mb/chunk`);
    url.searchParams.append('taskId', taskId);
    url.searchParams.append('taskName', taskName);
    url.searchParams.append('isLastChunk', isLastChunk.toString());

    // 生成200KB测试数据
    const audioData = generateTestData(200); // 200KB
    const base64Data = audioData.toString('base64');

    const payload = JSON.stringify({
        chunkNumber: chunkNumber,
        chunk: base64Data,
        sampleRate: 16000,
        channels: 1,
        bitsPerSample: 16
    });

    const options = {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: url.pathname + url.search,
        method: 'PUT',
        headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(payload)
        },
        timeout: 300000 // 5分钟超时
    };

    console.log('📤 发送请求:', options.method, url.href);
    console.log('📦 数据大小:', (audioData.length / 1024).toFixed(2), 'KB');
    console.log('📦 Base64大小:', (Buffer.byteLength(payload) / 1024).toFixed(2), 'KB');

    const startTime = Date.now();

    try {
        const response = await request(options, payload);
        const duration = Date.now() - startTime;

        console.log('📥 响应状态:', response.statusCode);
        console.log('📥 响应数据:', JSON.stringify(response.data, null, 2));
        console.log('⏱️  耗时:', (duration / 1000).toFixed(2), '秒');
        console.log('🚀 速度:', ((audioData.length / 1024) / (duration / 1000)).toFixed(2), 'KB/s');

        if (response.statusCode === 200) {
            console.log('✅ 分片上传成功');
            return true;
        } else {
            console.log('❌ 分片上传失败');
            return false;
        }
    } catch (error) {
        console.error('❌ 请求失败:', error.message);
        return false;
    }
}

/**
 * 运行完整测试
 */
async function runTests() {
    console.log('\n╔════════════════════════════════════════╗');
    console.log('║   音频上传功能测试（200KB分片）       ║');
    console.log('╚════════════════════════════════════════╝');
    console.log('\n配置信息:');
    console.log('  服务器:', CONFIG.baseURL);
    console.log('  教师ID:', CONFIG.teacherId);
    console.log('  学生ID:', CONFIG.studentId);
    console.log('  区域:', CONFIG.region);

    try {
        // 步骤1：初始化
        const initResult = await testInit();

        if (!initResult || !initResult.taskId) {
            console.log('\n❌ 初始化失败，无法继续测试');
            return;
        }

        // 步骤2：上传5个分片（每个200KB，总共1MB）
        const totalChunks = 5;
        let successCount = 0;

        for (let i = 0; i < totalChunks; i++) {
            const isLastChunk = (i === totalChunks - 1);
            const success = await testChunkUploadJSON(
                initResult.taskId,
                initResult.taskName,
                i,
                isLastChunk
            );

            if (success) {
                successCount++;
            }

            // 分片之间延迟
            if (!isLastChunk) {
                await new Promise(resolve => setTimeout(resolve, 1000));
            }
        }

        console.log('\n╔════════════════════════════════════════╗');
        if (successCount === totalChunks) {
            console.log('║   ✅ 所有测试通过！                    ║');
        } else {
            console.log('║   ⚠️  部分测试失败                     ║');
        }
        console.log('╚════════════════════════════════════════╝');
        console.log('\n测试总结:');
        console.log(`  - 分片大小: 200KB`);
        console.log(`  - 成功上传: ${successCount}/${totalChunks}`);
        console.log(`  - 总数据量: ${totalChunks * 200}KB (${(totalChunks * 200 / 1024).toFixed(2)}MB)`);
        console.log(`  - 超时设置: 300秒 (5分钟)`);

    } catch (error) {
        console.log('\n╔════════════════════════════════════════╗');
        console.log('║   ❌ 测试失败                          ║');
        console.log('╚════════════════════════════════════════╝');
        console.error('\n错误详情:', error);
    }
}

// 运行测试
runTests().catch(console.error);
