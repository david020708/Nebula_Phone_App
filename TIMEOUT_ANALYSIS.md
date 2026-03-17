# 音频上传 Timeout 时间分析

## 📊 当前所有 Timeout 设置

### 🎯 主要音频上传接口（cosAudioUploadMb.js）

#### 1. 初始化上传任务
- **文件**: `api/cosAudioUploadMb.js:34`
- **接口**: `POST /api/cos-audio-upload-mb/init`
- **Timeout**: `60000` ms = **60秒 (1分钟)**
- **用途**: 初始化上传任务，获取taskId

#### 2. 上传音频分片 - 方式1 (uni.uploadFile)
- **文件**: `api/cosAudioUploadMb.js:180`
- **接口**: `POST /api/cos-audio-upload-mb/chunk`
- **Timeout**: `120000` ms = **120秒 (2分钟)**
- **Content-Type**: `multipart/form-data`
- **数据大小**: 最大 5MB 每个分片

#### 3. 上传音频分片 - 方式2 (request.put)
- **文件**: `api/cosAudioUploadMb.js:307`
- **接口**: `PUT /api/cos-audio-upload-mb/chunk`
- **Timeout**: `120000` ms = **120秒 (2分钟)**
- **Content-Type**: `application/json`
- **数据大小**: 最大 5MB 每个分片（Base64编码后约6.67MB）

#### 4. 上传音频分片 - 备用方式
- **文件**: `api/cosAudioUploadMb.js:353`
- **接口**: `POST /api/cos-audio-upload-mb/chunk`
- **Timeout**: `120000` ms = **120秒 (2分钟)**
- **Content-Type**: `multipart/form-data`

---

### 🔄 其他音频上传接口

#### 5. 预签名URL上传
- **文件**: `utils/presignedUrlUploader.js:118`
- **接口**: `PUT <presigned-url>`
- **Timeout**: `300000` ms = **300秒 (5分钟)**
- **用途**: 直接上传到COS

#### 6. 直接COS上传
- **文件**: `utils/cosDirectUploader.js:32`
- **Timeout**: `600000` ms = **600秒 (10分钟)**
- **用途**: 直接上传到腾讯云COS

#### 7. 大文件上传器
- **文件**: `utils/largeFileUploader.js:12`
- **Timeout**: `600000` ms = **600秒 (10分钟)**
- **用途**: 处理大文件上传

#### 8. 普通音频上传
- **文件**: `api/audio-upload/index.js:24`
- **接口**: `POST /api/audio-upload`
- **Timeout**: `180000` ms = **180秒 (3分钟)**
- **用途**: 一次性上传整个音频文件

#### 9. 分块上传初始化
- **文件**: `api/chunk-upload/index.js:27`
- **接口**: `PUT /api/upload-chunks`
- **Timeout**: `60000` ms = **60秒 (1分钟)**

#### 10. 分块上传数据
- **文件**: `api/chunk-upload/index.js:62`
- **接口**: `POST /api/upload-chunks`
- **Timeout**: `120000` ms = **120秒 (2分钟)**

#### 11. 音频分段初始化
- **文件**: `api/audio-part.js:27`
- **接口**: `POST /api/audio-part`
- **Timeout**: `60000` ms = **60秒 (1分钟)**

#### 12. 音频分段上传
- **文件**: `api/audio-part.js:63`
- **接口**: `POST /api/audio-part`
- **Timeout**: `120000` ms = **120秒 (2分钟)**

---

### 🔐 其他相关接口

#### 13. 获取STS凭证
- **文件**: `api/sts-credentials.js:59`
- **接口**: `POST /api/get-sts-credentials`
- **Timeout**: `30000` ms = **30秒**

---

## ⚠️ 问题分析

### 当前问题：
你遇到的 `ClientDisconnect` 错误发生在 **音频分片上传** 时。

### 关键数据：
- **分片大小**: 5MB (5 * 1024 * 1024 bytes)
- **当前超时**: 120秒 (2分钟)
- **网络**: 跨国网络（中国 → 海外服务器）

### 计算所需带宽：
要在120秒内上传5MB：
- 最低速度 = 5MB / 120s = 42.67 KB/s = **341 Kbps**

如果是Base64编码（方式2）：
- 实际数据 = 5MB * 1.33 = 6.67MB
- 最低速度 = 6.67MB / 120s = 56.9 KB/s = **455 Kbps**

### 跨国网络问题：
1. **延迟高**: 跨国网络RTT可能 200-500ms
2. **丢包率高**: 可能导致TCP重传
3. **带宽不稳定**: 移动网络波动大
4. **实际速度**: 可能低于理论速度的50%

### 结论：
**120秒的超时时间对于跨国网络上传5MB数据可能不够！**

---

## 🔧 建议的修改

### 方案1：增加超时时间（推荐）

将分片上传的超时时间从 **120秒** 增加到 **300秒 (5分钟)** 或 **600秒 (10分钟)**

#### 修改位置：
1. `api/cosAudioUploadMb.js:180` - 改为 `timeout: 300000` 或 `600000`
2. `api/cosAudioUploadMb.js:307` - 改为 `timeout: 300000` 或 `600000`
3. `api/cosAudioUploadMb.js:353` - 改为 `timeout: 300000` 或 `600000`

### 方案2：减小分片大小

将分片大小从 **5MB** 减小到 **2MB** 或 **3MB**

#### 修改位置：
- `utils/audioRecorder.js:11` - 改为 `this.maxChunkSize = 2 * 1024 * 1024;`

### 方案3：组合方案（最佳）

1. 减小分片大小到 **2MB**
2. 增加超时时间到 **300秒**

这样：
- 2MB / 300s = 6.8 KB/s = **54 Kbps** (非常宽松)
- 即使在很差的网络下也能完成上传

---

## 📝 默认超时时间（request.js）

如果没有指定timeout，默认使用：
- **文件**: `http/request.js:2`
- **默认值**: `60000` ms = **60秒 (1分钟)**

---

## 🎯 推荐配置

### 对于跨国网络：

```javascript
// 初始化（小数据）
timeout: 60000  // 60秒，保持不变

// 分片上传（5MB数据）
timeout: 300000  // 300秒 (5分钟)，从120秒增加

// 或者减小分片 + 适中超时
maxChunkSize: 2 * 1024 * 1024  // 2MB
timeout: 180000  // 180秒 (3分钟)
```
