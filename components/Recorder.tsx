import React, { useState, useRef, useEffect } from 'react';
import { Mic, Square, Loader2, Upload, Camera, Image as ImageIcon, X, FileText, ScanLine } from 'lucide-react';

interface RecorderProps {
  onRecordingComplete: (audioBlob: Blob | null, imageBlob: Blob | null) => void;
  isProcessing: boolean;
}

const Recorder: React.FC<RecorderProps> = ({ onRecordingComplete, isProcessing }) => {
  const [isRecording, setIsRecording] = useState(false);
  const [duration, setDuration] = useState(0);
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      
      // Setup Visualizer
      const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      const analyser = audioContext.createAnalyser();
      const source = audioContext.createMediaStreamSource(stream);
      source.connect(analyser);
      analyser.fftSize = 256;
      audioContextRef.current = audioContext;
      analyserRef.current = analyser;
      drawVisualizer();

      const mediaRecorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(chunksRef.current, { type: 'audio/webm' });
        // Clean up visualizer
        stopVisualizer();
        stream.getTracks().forEach(track => track.stop());
        
        // Complete the process with both audio and optional image
        onRecordingComplete(audioBlob, selectedImage);
      };

      mediaRecorder.start();
      setIsRecording(true);
      setDuration(0);
      
      timerRef.current = window.setInterval(() => {
        setDuration(prev => prev + 1);
      }, 1000);

    } catch (err) {
      console.error("Error accessing microphone:", err);
      alert("Microphone access is required to record the visit.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    }
  };

  // Handle uploading existing audio file
  const handleAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.type.indexOf('audio') === -1 && file.type.indexOf('video') === -1) {
        alert('Please upload an audio file.');
        return;
      }
      onRecordingComplete(file, selectedImage);
    }
  };

  // Handle attaching an image
  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
          if (!file.type.startsWith('image/')) {
              alert('Please select an image file');
              return;
          }
          setSelectedImage(file);
          const url = URL.createObjectURL(file);
          setPreviewUrl(url);
      }
  };

  const removeImage = () => {
      setSelectedImage(null);
      if (previewUrl) {
          URL.revokeObjectURL(previewUrl);
          setPreviewUrl(null);
      }
      if (imageInputRef.current) {
          imageInputRef.current.value = '';
      }
  };

  const drawVisualizer = () => {
    if (!analyserRef.current || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const canvasCtx = canvas.getContext('2d');
    const bufferLength = analyserRef.current.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    if (!canvasCtx) return;

    const draw = () => {
      if (!analyserRef.current) return;
      animationFrameRef.current = requestAnimationFrame(draw);
      analyserRef.current.getByteFrequencyData(dataArray);

      canvasCtx.fillStyle = '#f0f9ff';
      canvasCtx.fillRect(0, 0, canvas.width, canvas.height);

      const barWidth = (canvas.width / bufferLength) * 2.5;
      let barHeight;
      let x = 0;

      for (let i = 0; i < bufferLength; i++) {
        barHeight = dataArray[i] / 2;
        canvasCtx.fillStyle = `rgb(${50 + barHeight}, 150, 230)`;
        canvasCtx.fillRect(x, canvas.height - barHeight, barWidth, barHeight);
        x += barWidth + 1;
      }
    };
    draw();
  };

  const stopVisualizer = () => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (audioContextRef.current) {
      if (audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch(() => {});
      }
      audioContextRef.current = null;
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      stopVisualizer();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, []);

  return (
    <div className="flex flex-col items-center justify-center space-y-6 p-8 bg-white rounded-3xl shadow-xl w-full max-w-md mx-auto border border-blue-100">
      
      {/* Title */}
      <div className="text-center space-y-2">
        <h2 className="text-2xl font-bold text-slate-800">
          {isRecording ? 'Listening...' : 'Ready to Record'}
        </h2>
        <p className="text-slate-500 text-sm">
          {isRecording 
            ? 'Place phone near the doctor' 
            : 'Tap button to record, or scan a prescription'}
        </p>
      </div>

      {/* Main Recording Interface */}
      <div className="relative flex items-center justify-center py-4">
        {/* Visualizer Canvas */}
        <canvas 
          ref={canvasRef} 
          width={300} 
          height={100} 
          className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-full h-full opacity-50 pointer-events-none"
        />

        {/* Record Button */}
        <button
          onClick={isRecording ? stopRecording : startRecording}
          disabled={isProcessing}
          className={`
            relative z-10 flex items-center justify-center w-24 h-24 rounded-full transition-all duration-300 shadow-lg
            ${isRecording 
              ? 'bg-red-500 hover:bg-red-600 scale-110 ring-4 ring-red-200' 
              : 'bg-blue-600 hover:bg-blue-700 hover:scale-105 ring-4 ring-blue-100'}
            ${isProcessing ? 'opacity-50 cursor-not-allowed' : ''}
          `}
        >
          {isProcessing ? (
            <Loader2 className="w-10 h-10 text-white animate-spin" />
          ) : isRecording ? (
            <Square className="w-8 h-8 text-white fill-current" />
          ) : (
            <Mic className="w-10 h-10 text-white" />
          )}
        </button>
      </div>

      {/* Timer */}
      <div className="text-3xl font-mono font-medium text-slate-700 tabular-nums">
        {formatTime(duration)}
      </div>

      {isRecording && (
        <div className="flex items-center space-x-2 text-sm text-red-500 animate-pulse font-medium">
          <div className="w-2 h-2 bg-red-500 rounded-full" />
          <span>Recording in progress</span>
        </div>
      )}

      <div className="w-full border-t border-slate-100 my-4"></div>

      {/* Attach Image Section */}
      <div className="w-full">
          {!selectedImage ? (
              <button 
                onClick={() => imageInputRef.current?.click()}
                disabled={isRecording}
                className="flex items-center justify-center space-x-2 w-full py-2.5 rounded-xl border border-dashed border-slate-300 hover:bg-slate-50 hover:border-blue-300 text-slate-500 transition-colors disabled:opacity-50"
              >
                 <Camera className="w-5 h-5" />
                 <span className="text-sm font-medium">Attach Prescription/Report</span>
              </button>
          ) : (
              <div className="space-y-3">
                  <div className="relative w-full p-2 bg-slate-50 rounded-xl border border-slate-200 flex items-center space-x-3">
                      <div className="w-12 h-12 rounded-lg bg-slate-200 overflow-hidden flex-shrink-0">
                          {previewUrl && <img src={previewUrl} alt="Preview" className="w-full h-full object-cover" />}
                      </div>
                      <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-slate-700 truncate">{selectedImage.name}</p>
                          <p className="text-xs text-slate-500">Image attached</p>
                      </div>
                      <button 
                        onClick={removeImage} 
                        disabled={isRecording || isProcessing}
                        className="p-1 text-slate-400 hover:text-red-500"
                      >
                          <X className="w-5 h-5" />
                      </button>
                  </div>
                  
                  {/* Analyze Prescription Button */}
                  {!isRecording && !isProcessing && (
                      <button 
                        onClick={() => onRecordingComplete(null, selectedImage)}
                        className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-xl shadow-md flex items-center justify-center space-x-2 transition-colors animate-fade-in"
                      >
                         <ScanLine className="w-5 h-5" />
                         <span>Analyze Prescription Only</span>
                      </button>
                  )}
              </div>
          )}
          <input 
            type="file" 
            ref={imageInputRef} 
            accept="image/*" 
            className="hidden" 
            onChange={handleImageSelect} 
          />
      </div>

      {/* Audio Upload Option (Only if no image selected to prevent clutter, or always?) -> Always is fine but minor UI tweak */}
      {!isRecording && !isProcessing && !selectedImage && (
        <div className="w-full">
          <input 
            type="file" 
            accept="audio/*,video/*" 
            className="hidden" 
            ref={fileInputRef}
            onChange={handleAudioUpload}
          />
          <button 
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center justify-center w-full space-x-2 py-3 bg-slate-50 hover:bg-slate-100 rounded-xl text-slate-600 font-medium transition-colors mt-2"
          >
            <Upload className="w-5 h-5" />
            <span>Upload Existing Audio</span>
          </button>
        </div>
      )}
    </div>
  );
};

export default Recorder;