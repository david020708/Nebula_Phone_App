import login from './login';
import audioUpload from './audio-upload';
import transcribeAnalyze from './transcribe-analyze';
// 不再使用cos-presigned-url接口
// import cosPresignedUrl from './cos-presigned-url';
import generatePresignedUrl from './generate-presigned-url';
import chunkUpload from './chunk-upload';
import audioPart from './audio-part';
import stsCredentials from './sts-credentials';
import cosAudioUploadMb from './cosAudioUploadMb';

export default {
	login,
	audioUpload,
	transcribeAnalyze,
	// cosPresignedUrl,
	generatePresignedUrl,
	chunkUpload,
	audioPart,
	stsCredentials,
	cosAudioUploadMb
};


