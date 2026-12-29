// JPEG frames -> H.264 mp4 (plays everywhere, including iPhone Safari)
// clang -fobjc-arc -framework Foundation -framework AVFoundation -framework CoreMedia -framework CoreVideo -framework ImageIO -framework CoreGraphics encode.m -o encode
#import <AVFoundation/AVFoundation.h>
#import <ImageIO/ImageIO.h>
int main(int c, char **a) { @autoreleasepool {
  NSString *dir = @(a[1]); int n = atoi(a[2]), fps = atoi(a[3]), rate = c > 5 ? atoi(a[5]) : 620000; NSURL *out = [NSURL fileURLWithPath:@(a[4])];
  CGImageRef (^img)(int) = ^(int i) { NSURL *u = [NSURL fileURLWithPath:[dir stringByAppendingFormat:@"/%05d.jpg", i]];
    CGImageSourceRef s = CGImageSourceCreateWithURL((__bridge CFURLRef)u, NULL); CGImageRef r = CGImageSourceCreateImageAtIndex(s, 0, NULL); CFRelease(s); return r; };
  CGImageRef f = img(0); size_t w = CGImageGetWidth(f) & ~1, h = CGImageGetHeight(f) & ~1; CGImageRelease(f);
  [NSFileManager.defaultManager removeItemAtURL:out error:nil];
  AVAssetWriter *wr = [AVAssetWriter assetWriterWithURL:out fileType:AVFileTypeMPEG4 error:nil]; wr.shouldOptimizeForNetworkUse = YES;
  AVAssetWriterInput *in = [AVAssetWriterInput assetWriterInputWithMediaType:AVMediaTypeVideo outputSettings:@{AVVideoCodecKey: AVVideoCodecTypeH264, AVVideoWidthKey: @(w), AVVideoHeightKey: @(h),
    AVVideoCompressionPropertiesKey: @{AVVideoAverageBitRateKey: @(rate), AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel, AVVideoMaxKeyFrameIntervalKey: @150}}];
  AVAssetWriterInputPixelBufferAdaptor *ad = [AVAssetWriterInputPixelBufferAdaptor assetWriterInputPixelBufferAdaptorWithAssetWriterInput:in sourcePixelBufferAttributes:@{(id)kCVPixelBufferPixelFormatTypeKey: @(kCVPixelFormatType_32BGRA), (id)kCVPixelBufferWidthKey: @(w), (id)kCVPixelBufferHeightKey: @(h)}];
  [wr addInput:in]; [wr startWriting]; [wr startSessionAtSourceTime:kCMTimeZero]; CGColorSpaceRef cs = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
  for (int i = 0; i < n; i++) @autoreleasepool {
    while (!in.isReadyForMoreMediaData) usleep(2000);
    CVPixelBufferRef pb; CVPixelBufferPoolCreatePixelBuffer(NULL, ad.pixelBufferPool, &pb); CVPixelBufferLockBaseAddress(pb, 0);
    CGContextRef g = CGBitmapContextCreate(CVPixelBufferGetBaseAddress(pb), w, h, 8, CVPixelBufferGetBytesPerRow(pb), cs, kCGImageAlphaPremultipliedFirst | kCGBitmapByteOrder32Little);
    CGImageRef m = img(i); CGContextDrawImage(g, CGRectMake(0, 0, w, h), m); CGImageRelease(m); CGContextRelease(g); CVPixelBufferUnlockBaseAddress(pb, 0);
    [ad appendPixelBuffer:pb withPresentationTime:CMTimeMake(i, fps)]; CVPixelBufferRelease(pb); }
  [in markAsFinished]; dispatch_semaphore_t s = dispatch_semaphore_create(0); [wr finishWritingWithCompletionHandler:^{ dispatch_semaphore_signal(s); }]; dispatch_semaphore_wait(s, DISPATCH_TIME_FOREVER);
  if (wr.status != AVAssetWriterStatusCompleted) { NSLog(@"%@", wr.error); return 1; }
  printf("video %zux%zu %.1fs %lld KB\n", w, h, (double)n / fps, [[NSFileManager.defaultManager attributesOfItemAtPath:out.path error:nil] fileSize] / 1000);
} return 0; }
