// Chunk Upload Manager Module for Nebula
// Handles chunked upload of audio data during recording

import PresignedUrlUploader from './presignedUrlUploader';

class ChunkUploadManager {
    constructor(studentId, teacherId, options = {}) {
        this.studentId = studentId;
        this.teacherId = teacherId;
        this.uploadQueue = [];
        this.isUploading = false;
        this.chunkCount = 0;
        this.uploadedChunks = new Set();
        this.failedChunks = [];
        this.isRecordingComplete = false;
        this.uploadResults = [];
        
        // Options
        this.options = {
            maxRetries: options.maxRetries || 3,
            retryDelay: options.retryDelay || 2000, // 2 seconds
            onProgress: options.onProgress || (() => {}),
            onChunkUploaded: options.onChunkUploaded || (() => {}),
            onAllChunksUploaded: options.onAllChunksUploaded || (() => {}),
            onError: options.onError || (() => {})
        };
        
        console.log('ChunkUploadManager initialized with studentId:', studentId, 'teacherId:', teacherId);
    }
    
    /**
     * Add a chunk to the upload queue
     * @param {Blob} chunk - The audio chunk to upload
     * @param {boolean} isFinalChunk - Whether this is the final chunk
     */
    addChunk(chunk, isFinalChunk = false) {
        const chunkId = this.chunkCount++;
        const chunkInfo = {
            id: chunkId,
            blob: chunk,
            size: chunk.size,
            isFinalChunk: isFinalChunk,
            retries: 0,
            uploaded: false
        };
        
        this.uploadQueue.push(chunkInfo);
        console.log(`Added chunk ${chunkId} to queue (size: ${chunk.size} bytes, final: ${isFinalChunk})`);
        
        // Start upload queue processing if not already running
        this.processQueue();
        
        return chunkId;
    }
    
    /**
     * Process the upload queue
     */
    async processQueue() {
        if (this.isUploading || this.uploadQueue.length === 0) {
            return;
        }
        
        this.isUploading = true;
        
        while (this.uploadQueue.length > 0) {
            const chunkInfo = this.uploadQueue.shift();
            
            try {
                console.log(`Uploading chunk ${chunkInfo.id}...`);
                
                // Create a PresignedUrlUploader for this chunk
                const uploader = new PresignedUrlUploader(
                    this.studentId,
                    this.teacherId,
                    chunkInfo.blob,
                    {
                        fileType: 'audio/webm',
                        onProgress: (progress) => {
                            this.options.onProgress({
                                chunkId: chunkInfo.id,
                                progress: progress.progress,
                                uploaded: progress.loaded,
                                total: progress.total
                            });
                        }
                    }
                );
                
                // Start upload
                const result = await uploader.startUpload();
                
                // Mark as uploaded
                chunkInfo.uploaded = true;
                this.uploadedChunks.add(chunkInfo.id);
                this.uploadResults.push({
                    chunkId: chunkInfo.id,
                    result: result,
                    isFinal: chunkInfo.isFinalChunk
                });
                
                console.log(`Chunk ${chunkInfo.id} uploaded successfully`);
                
                // Trigger chunk uploaded callback
                this.options.onChunkUploaded({
                    chunkId: chunkInfo.id,
                    result: result,
                    isFinal: chunkInfo.isFinalChunk
                });
                
            } catch (error) {
                console.error(`Failed to upload chunk ${chunkInfo.id}:`, error);
                
                // Handle retry logic
                if (chunkInfo.retries < this.options.maxRetries) {
                    chunkInfo.retries++;
                    this.uploadQueue.unshift(chunkInfo); // Add back to front for retry
                    
                    console.log(`Retrying chunk ${chunkInfo.id} in ${this.options.retryDelay}ms... (Attempt ${chunkInfo.retries}/${this.options.maxRetries})`);
                    
                    // Wait before retrying
                    await this.delay(this.options.retryDelay);
                    
                } else {
                    // Max retries reached
                    chunkInfo.failed = true;
                    this.failedChunks.push(chunkInfo);
                    
                    console.error(`Chunk ${chunkInfo.id} failed after ${this.options.maxRetries} attempts`);
                    this.options.onError(error, chunkInfo.id);
                }
            }
        }
        
        this.isUploading = false;
        
        // Check if all chunks are uploaded and recording is complete
        if (this.isRecordingComplete && this.uploadedChunks.size === this.chunkCount && this.failedChunks.length === 0) {
            console.log('All chunks uploaded successfully');
            this.options.onAllChunksUploaded(this.uploadResults);
        }
    }
    
    /**
     * Mark recording as complete
     */
    markRecordingComplete() {
        this.isRecordingComplete = true;
        console.log('Recording marked as complete');
        
        // Check if all chunks are uploaded
        if (this.uploadedChunks.size === this.chunkCount && this.failedChunks.length === 0) {
            console.log('All chunks already uploaded, triggering completion callback');
            this.options.onAllChunksUploaded(this.uploadResults);
        }
    }
    
    /**
     * Get upload status
     */
    getStatus() {
        return {
            totalChunks: this.chunkCount,
            uploadedChunks: this.uploadedChunks.size,
            failedChunks: this.failedChunks.length,
            pendingChunks: this.uploadQueue.length,
            isUploading: this.isUploading,
            isRecordingComplete: this.isRecordingComplete
        };
    }
    
    /**
     * Helper method to delay execution
     * @param {number} ms - Delay in milliseconds
     */
    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
    
    /**
     * Retry failed chunks
     */
    retryFailedChunks() {
        if (this.failedChunks.length === 0) {
            console.log('No failed chunks to retry');
            return;
        }
        
        console.log(`Retrying ${this.failedChunks.length} failed chunks...`);
        
        // Add failed chunks back to queue with reset retry count
        this.failedChunks.forEach(chunkInfo => {
            chunkInfo.retries = 0;
            chunkInfo.failed = false;
            this.uploadQueue.unshift(chunkInfo);
        });
        
        this.failedChunks = [];
        
        // Start processing
        this.processQueue();
    }
    
    /**
     * Cleanup resources
     */
    cleanup() {
        this.uploadQueue = [];
        this.uploadedChunks.clear();
        this.failedChunks = [];
        this.uploadResults = [];
        this.isUploading = false;
        this.isRecordingComplete = false;
        console.log('ChunkUploadManager resources cleaned up');
    }
}

export default ChunkUploadManager;