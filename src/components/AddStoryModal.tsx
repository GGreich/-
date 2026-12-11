import { useEffect, useRef, useState } from 'react';
import { Camera, Link2, Square, Upload, X, Youtube } from 'lucide-react';
import { blobToDataUrl } from '../lib/crypto';
import { hasForbiddenAdultContent, publishVideoPost } from '../lib/messengerService';
import { extractYouTubeVideoId, getYouTubeEmbedUrl } from '../lib/youtube';
import type { UserPublicProfile } from '../types/messenger';

interface AddStoryModalProps {
  currentUser: UserPublicProfile;
  onClose: () => void;
  onPublished: () => Promise<void>;
}

export function AddStoryModal({ currentUser, onClose, onPublished }: AddStoryModalProps) {
  const [tab, setTab] = useState<'camera' | 'youtube' | 'file'>('camera');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [directUrl, setDirectUrl] = useState('');
  const [videoDataUrl, setVideoDataUrl] = useState('');
  const [fileName, setFileName] = useState('');
  const [adultAttested, setAdultAttested] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Camera state
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const detectedYtId = extractYouTubeVideoId(youtubeUrl);

  const stopCameraRecord = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setRecording(false);
  };

  useEffect(() => {
    if (recording && recordSec >= 10) {
      stopCameraRecord();
    }
  }, [recording, recordSec]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.onstop = () => {
          recorderRef.current?.stream.getTracks().forEach((t) => t.stop());
        };
        recorderRef.current.stop();
      }
    };
  }, []);

  const startCameraRecord = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Камера или запись видео не поддерживается этим браузером');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 480, height: 640, frameRate: 20 },
        audio: true,
      });
      if (previewVideoRef.current) {
        previewVideoRef.current.srcObject = stream;
      }
      const supportedMime = ['video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find((m) =>
        MediaRecorder.isTypeSupported(m),
      );
      const options: MediaRecorderOptions = { videoBitsPerSecond: 320000 };
      if (supportedMime) options.mimeType = supportedMime;
      const recorder = new MediaRecorder(stream, options);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (previewVideoRef.current) previewVideoRef.current.srcObject = null;
        const blobType = recorder.mimeType || supportedMime || 'video/webm';
        const blob = new Blob(chunksRef.current, { type: blobType });
        if (blob.size > 540000) {
          setError('Записанная история превышает 540 КБ. Запишите ролик короче (до 9 сек).');
          return;
        }
        const dataUrl = await blobToDataUrl(blob);
        setVideoDataUrl(dataUrl);
        const ext = blobType.includes('mp4') ? 'mp4' : 'webm';
        setFileName(`story_${Date.now()}.${ext}`);
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecordSec(0);
      setRecording(true);
      timerRef.current = window.setInterval(() => {
        setRecordSec((s) => s + 1);
      }, 1000);
    } catch {
      setError('Нет доступа к камере или микрофону');
    }
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);

    if (hasForbiddenAdultContent(file.name)) {
      setError('Загрузка отклонена политикой 18+ (запрещены порнография и хентай).');
      return;
    }
    if (file.size > 540000) {
      setError('Файл больше 540 КБ. Используйте короткий ролик, камеру или ссылку YouTube.');
      return;
    }
    try {
      const dataUrl = await blobToDataUrl(file);
      setVideoDataUrl(dataUrl);
      setFileName(file.name);
      setDirectUrl('');
    } catch {
      setError('Не удалось прочитать файл');
    }
  };

  const handlePublish = async () => {
    setError(null);

    let sourceType: 'data' | 'url' = 'data';
    let videoUrl = '';

    if (tab === 'youtube') {
      if (!detectedYtId) {
        setError('Вставьте корректную ссылку на видео YouTube или выберите ролик из поиска');
        return;
      }
      sourceType = 'url';
      videoUrl = youtubeUrl.trim();
    } else if (tab === 'file' && directUrl.trim()) {
      sourceType = 'url';
      videoUrl = directUrl.trim();
    } else {
      sourceType = 'data';
      videoUrl = videoDataUrl;
    }

    if (!videoUrl) {
      setError('Запишите историю с камеры, выберите файл или вставьте ссылку на YouTube');
      return;
    }

    setPublishing(true);
    try {
      await publishVideoPost({
        author: currentUser,
        title: title.trim() || (detectedYtId ? 'Видео с YouTube' : 'Новая история'),
        description,
        sourceType,
        videoUrl,
        adultContentAttested: adultAttested,
      });
      await onPublished();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка публикации');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white dark:bg-[#0D0D0D] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <h3 className="text-base font-semibold custom-font-color">Добавить историю / видео</h3>
          <button
            type="button"
            onClick={() => {
              stopCameraRecord();
              onClose();
            }}
            aria-label="Закрыть"
            className="p-1.5 rounded-xl text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto thin-scrollbar">
          {/* Source Tabs */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => setTab('camera')}
              className={`py-2 px-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                tab === 'camera'
                  ? 'bg-white dark:bg-black custom-font-color shadow-xs'
                  : 'text-zinc-500'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              Камера
            </button>
            <button
              type="button"
              onClick={() => setTab('youtube')}
              className={`py-2 px-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                tab === 'youtube'
                  ? 'bg-white dark:bg-black custom-font-color shadow-xs'
                  : 'text-zinc-500'
              }`}
            >
              <Youtube className="w-3.5 h-3.5" />
              YouTube
            </button>
            <button
              type="button"
              onClick={() => setTab('file')}
              className={`py-2 px-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                tab === 'file'
                  ? 'bg-white dark:bg-black custom-font-color shadow-xs'
                  : 'text-zinc-500'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              Файл / URL
            </button>
          </div>

          {/* Camera Story Frame */}
          {tab === 'camera' && (
            <div className="space-y-3">
              <div className="relative mx-auto w-56 aspect-[9/16] rounded-2xl bg-black border border-zinc-800 overflow-hidden flex flex-col items-center justify-center">
                {recording ? (
                  <video
                    ref={previewVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : videoDataUrl ? (
                  <video src={videoDataUrl} controls playsInline className="w-full h-full object-cover" />
                ) : (
                  <div className="text-center px-4 space-y-2 text-zinc-400">
                    <Camera className="w-8 h-8 mx-auto text-[#8B5CF6]" />
                    <p className="text-xs">Запишите вертикальную историю до 10 сек</p>
                  </div>
                )}

                <div className="absolute bottom-3 inset-x-0 flex justify-center">
                  {recording ? (
                    <button
                      type="button"
                      onClick={stopCameraRecord}
                      className="px-4 py-2 rounded-full bg-[#7C3AED] text-white text-xs font-semibold flex items-center gap-1.5 shadow-lg cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      Стоп ({recordSec}с)
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void startCameraRecord()}
                      className="w-12 h-12 rounded-full bg-[#7C3AED] hover:bg-[#6D28D9] text-white ring-4 ring-white/25 flex items-center justify-center shadow-lg cursor-pointer"
                      aria-label="Записать историю"
                    >
                      <Camera className="w-5 h-5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Direct YouTube URL */}
          {tab === 'youtube' && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-zinc-500 mb-1">
                  Вставьте ссылку на видео YouTube
                </label>
                <input
                  type="url"
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=... или https://youtu.be/..."
                  className="w-full h-10 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm custom-font-color focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/50"
                />
              </div>

              {detectedYtId && (
                <div className="aspect-video rounded-xl overflow-hidden bg-black border border-zinc-800">
                  <iframe
                    src={getYouTubeEmbedUrl(detectedYtId, false)}
                    title="YouTube preview"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="w-full h-full border-0"
                  />
                </div>
              )}
            </div>
          )}

          {/* Local File or Direct HTTPS Link */}
          {tab === 'file' && (
            <div className="space-y-3">
              <label className="w-full py-3 px-4 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900 text-xs font-medium flex items-center justify-center gap-2 cursor-pointer">
                <Upload className="w-4 h-4 text-[#7C3AED]" />
                <span>{fileName ? `Файл: ${fileName}` : 'Выбрать видеофайл MP4/WebM (≤540 КБ)'}</span>
                <input
                  type="file"
                  accept="video/mp4,video/webm"
                  onChange={handleFilePick}
                  className="hidden"
                />
              </label>

              <div className="relative">
                <Link2 className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="url"
                  value={directUrl}
                  onChange={(e) => setDirectUrl(e.target.value)}
                  placeholder="Или прямая HTTPS-ссылка (MP4 / WebM / YouTube)"
                  className="w-full h-10 pl-9 pr-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm custom-font-color focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/50"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-zinc-500 mb-1">Заголовок</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={100}
              placeholder="Название истории или видео"
              className="w-full h-10 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm custom-font-color focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/50"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-500 mb-1">Подпись</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={300}
              placeholder="Короткая подпись к истории..."
              className="w-full p-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm custom-font-color resize-none focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/50"
            />
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 cursor-pointer">
            <input
              type="checkbox"
              checked={adultAttested}
              onChange={(e) => setAdultAttested(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[#7C3AED]"
            />
            <span className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
              Подтверждаю, что видео не содержит контента 18+, порнографии и хентая любого вида.
            </span>
          </label>

          {error && (
            <div className="p-3 rounded-xl bg-zinc-900 text-white border border-violet-500/40 text-xs">
              {error}
            </div>
          )}
        </div>

        <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              stopCameraRecord();
              onClose();
            }}
            className="px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-medium cursor-pointer"
          >
            Отмена
          </button>
          <button
            type="button"
            disabled={publishing}
            onClick={() => void handlePublish()}
            className="px-4 py-2 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
          >
            {publishing ? 'Публикация...' : 'Опубликовать'}
          </button>
        </div>
      </div>
    </div>
  );
}
