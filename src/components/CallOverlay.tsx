import { useEffect, useRef, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  orderBy,
} from 'firebase/firestore';
import {
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  Phone,
  PhoneOff,
  ShieldCheck,
  Video,
  VideoOff,
} from 'lucide-react';
import type { CallSession, CallType, IceCandidateDoc } from '../types/messenger';
import {
  answerCallSession,
  createCallSession,
  pushIceCandidate,
  RTC_CONFIG,
  updateCallStatus,
} from '../lib/callService';
import { computeSdpCallSafetyEmojis } from '../lib/crypto';
import { db } from '../lib/firebase';
import { Avatar } from './Avatar';

export interface ActiveCallIntent {
  mode: 'outgoing' | 'incoming';
  callType: CallType;
  chatId: string;
  peerUid: string;
  peerName: string;
  peerAvatarColor?: string;
  peerPhotoURL?: string;
  incomingCallDoc?: CallSession;
}

interface CallOverlayProps {
  intent: ActiveCallIntent;
  myUid: string;
  myName: string;
  onCallFinished: (summaryText: string, chatId: string) => void;
}

function formatCallDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function CallOverlay({
  intent,
  myUid,
  myName,
  onCallFinished,
}: CallOverlayProps) {
  const [callId, setCallId] = useState<string | null>(
    intent.incomingCallDoc?.id ?? null,
  );
  const [status, setStatus] = useState<'connecting' | 'ringing' | 'active' | 'ended'>(
    intent.mode === 'incoming' ? 'ringing' : 'connecting',
  );
  const [callType, setCallType] = useState<CallType>(intent.callType);
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(intent.callType === 'audio');
  const [screenSharing, setScreenSharing] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [safetyEmojis, setSafetyEmojis] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const addedCandidateIdsRef = useRef<Set<string>>(new Set());
  const localIceQueueRef = useRef<RTCIceCandidate[]>([]);
  const activeCallIdRef = useRef<string | null>(intent.incomingCallDoc?.id ?? null);
  const finishedRef = useRef(false);
  const remoteDescSetRef = useRef(false);
  const camOffRef = useRef(intent.callType === 'audio');
  const startTimeRef = useRef<number | null>(null);
  const ringtoneTimerRef = useRef<number | null>(null);

  useEffect(() => {
    camOffRef.current = camOff;
  }, [camOff]);

  const stopAllMedia = () => {
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    screenStreamRef.current = null;
    if (pcRef.current) {
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    if (ringtoneTimerRef.current) {
      window.clearInterval(ringtoneTimerRef.current);
      ringtoneTimerRef.current = null;
    }
  };

  const finishWithSummary = (summary: string) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    stopAllMedia();
    setStatus('ended');
    onCallFinished(summary, intent.chatId);
  };

  // Gentle synthesized Web Audio ringtone while ringing
  useEffect(() => {
    if (status !== 'ringing') {
      if (ringtoneTimerRef.current) {
        window.clearInterval(ringtoneTimerRef.current);
        ringtoneTimerRef.current = null;
      }
      return;
    }

    const playTone = () => {
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(intent.mode === 'incoming' ? 523.25 : 440, ctx.currentTime);
        gain.gain.setValueAtTime(0.05, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.55);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.6);
        setTimeout(() => void ctx.close(), 700);
      } catch {
        // Autoplay may be blocked before user gesture
      }
    };

    playTone();
    ringtoneTimerRef.current = window.setInterval(playTone, 2400);
    return () => {
      if (ringtoneTimerRef.current) {
        window.clearInterval(ringtoneTimerRef.current);
        ringtoneTimerRef.current = null;
      }
    };
  }, [status, intent.mode]);

  // Call timer
  useEffect(() => {
    if (status !== 'active') return;
    if (!startTimeRef.current) startTimeRef.current = Date.now();
    const id = window.setInterval(() => {
      if (startTimeRef.current) {
        setElapsedSec(Math.floor((Date.now() - startTimeRef.current) / 1000));
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [status]);

  // Attach media streams to video/audio elements whenever refs or mode update
  useEffect(() => {
    if (localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
    }
    if (remoteVideoRef.current && remoteStreamRef.current) {
      remoteVideoRef.current.srcObject = remoteStreamRef.current;
    }
    if (remoteAudioRef.current && remoteStreamRef.current) {
      remoteAudioRef.current.srcObject = remoteStreamRef.current;
    }
  }, [status, minimized, camOff, callType]);

  const getVideoSender = (pc: RTCPeerConnection): RTCRtpSender | undefined => {
    const transceiver = pc
      .getTransceivers()
      .find((t) => t.receiver.track?.kind === 'video' || t.sender.track?.kind === 'video');
    return transceiver?.sender ?? pc.getSenders().find((s) => s.track?.kind === 'video');
  };

  const setupPeerConnection = async (wantVideo: boolean, isCaller: boolean) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Устройство не поддерживает звонки');
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: wantVideo,
    });
    localStreamRef.current = stream;
    if (localVideoRef.current) localVideoRef.current.srcObject = stream;

    const pc = new RTCPeerConnection(RTC_CONFIG);
    pcRef.current = pc;

    const remoteStream = new MediaStream();
    remoteStreamRef.current = remoteStream;

    stream.getTracks().forEach((track) => {
      pc.addTrack(track, stream);
    });

    if (!wantVideo && isCaller) {
      try {
        pc.addTransceiver('video', { direction: 'sendrecv' });
      } catch {
        // Ignore if browser rejects inactive transceiver
      }
    }

    pc.ontrack = (event) => {
      const addRemoteTrack = (track: MediaStreamTrack) => {
        if (!remoteStream.getTracks().some((t) => t.id === track.id)) {
          remoteStream.addTrack(track);
        }
        if (track.kind === 'video') {
          track.onunmute = () => {
            setCallType('video');
          };
        }
      };

      addRemoteTrack(event.track);
      event.streams[0]?.getTracks().forEach(addRemoteTrack);

      if (remoteVideoRef.current) remoteVideoRef.current.srcObject = remoteStream;
      if (remoteAudioRef.current) remoteAudioRef.current.srcObject = remoteStream;
    };

    pc.onicecandidate = (event) => {
      if (!event.candidate) return;
      const targetCallId = activeCallIdRef.current;
      const bucket = isCaller ? 'offerCandidates' : 'answerCandidates';
      if (targetCallId) {
        void pushIceCandidate(targetCallId, bucket, myUid, event.candidate);
      } else {
        localIceQueueRef.current.push(event.candidate);
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        setStatus('active');
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        if (!finishedRef.current) {
          finishWithSummary('Звонок завершён');
        }
      }
    };

    return pc;
  };

  // Start outgoing call automatically on mount
  useEffect(() => {
    if (intent.mode !== 'outgoing') return;
    let cancelled = false;

    const startOutgoing = async () => {
      try {
        const pc = await setupPeerConnection(intent.callType === 'video', true);
        if (cancelled) return;

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        const createdId = await createCallSession({
          chatId: intent.chatId,
          callerUid: myUid,
          callerName: myName,
          calleeUid: intent.peerUid,
          calleeName: intent.peerName,
          callType: intent.callType,
          offer: { type: 'offer', sdp: offer.sdp ?? '' },
        });
        if (cancelled) return;

        activeCallIdRef.current = createdId;
        setCallId(createdId);
        setStatus('ringing');

        for (const cand of localIceQueueRef.current) {
          void pushIceCandidate(createdId, 'offerCandidates', myUid, cand);
        }
        localIceQueueRef.current = [];
      } catch (err) {
        setErrorMsg(
          err instanceof Error && err.message.includes('Permission')
            ? 'Нет доступа к микрофону или камере'
            : 'Не удалось начать звонок',
        );
      }
    };

    void startOutgoing();
    return () => {
      cancelled = true;
    };
  }, []);

  // Cleanup on unmount & beforeunload call status update
  useEffect(() => {
    const handleBeforeUnload = () => {
      const id = activeCallIdRef.current;
      if (id && !finishedRef.current) {
        const terminalStatus =
          intent.mode === 'outgoing' && !startTimeRef.current ? 'missed' : 'ended';
        void updateCallStatus(id, terminalStatus);
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      stopAllMedia();
    };
  }, [intent.mode]);

  // Auto-timeout unanswered outgoing ringing calls after 45 seconds
  useEffect(() => {
    if (intent.mode !== 'outgoing' || status !== 'ringing') return;
    const timer = window.setTimeout(() => {
      if (finishedRef.current) return;
      const id = activeCallIdRef.current;
      if (id) {
        void updateCallStatus(id, 'missed');
      }
      finishWithSummary('Нет ответа');
    }, 45_000);
    return () => window.clearTimeout(timer);
  }, [intent.mode, status]);

  // Subscribe to call session document and remote ICE candidates
  useEffect(() => {
    if (!callId) return;

    const unsubCall = onSnapshot(doc(db, 'calls', callId), (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as CallSession;

      if (data.status === 'declined') {
        finishWithSummary('Звонок отклонён');
        return;
      }
      if (data.status === 'missed') {
        finishWithSummary('Пропущенный звонок');
        return;
      }
      if (data.status === 'ended') {
        const dur = startTimeRef.current
          ? formatCallDuration(Math.floor((Date.now() - startTimeRef.current) / 1000))
          : '';
        finishWithSummary(dur ? `Звонок завершён · ${dur}` : 'Звонок завершён');
        return;
      }

      if (intent.mode === 'outgoing' && data.answer && pcRef.current) {
        const pc = pcRef.current;
        if (!remoteDescSetRef.current && !pc.currentRemoteDescription) {
          remoteDescSetRef.current = true;
          void pc
            .setRemoteDescription(new RTCSessionDescription(data.answer))
            .then(async () => {
              for (const c of pendingCandidatesRef.current) {
                try {
                  await pc.addIceCandidate(new RTCIceCandidate(c));
                } catch {
                  // Ignore stale ICE candidate
                }
              }
              pendingCandidatesRef.current = [];
              setStatus('active');
              const emojis = await computeSdpCallSafetyEmojis(data.offer.sdp, data.answer!.sdp);
              setSafetyEmojis(emojis);
            })
            .catch(() => {
              remoteDescSetRef.current = false;
            });
        }
      }
    });

    const remoteBucket = intent.mode === 'outgoing' ? 'answerCandidates' : 'offerCandidates';
    const unsubCandidates = onSnapshot(
      query(collection(db, 'calls', callId, remoteBucket), orderBy('createdAt', 'asc')),
      (snap) => {
        snap.docChanges().forEach((change) => {
          if (change.type !== 'added') return;
          if (addedCandidateIdsRef.current.has(change.doc.id)) return;
          addedCandidateIdsRef.current.add(change.doc.id);

          const c = change.doc.data() as IceCandidateDoc;
          const init: RTCIceCandidateInit = {
            candidate: c.candidate,
            sdpMid: c.sdpMid,
            sdpMLineIndex: c.sdpMLineIndex,
          };

          const pc = pcRef.current;
          if (pc && pc.remoteDescription) {
            void pc.addIceCandidate(new RTCIceCandidate(init)).catch(() => {
              // Ignore malformed/stale remote ICE candidate
            });
          } else {
            pendingCandidatesRef.current.push(init);
          }
        });
      },
    );

    return () => {
      unsubCall();
      unsubCandidates();
    };
  }, [callId, intent.mode]);

  const handleAcceptIncoming = async () => {
    const incoming = intent.incomingCallDoc;
    if (!incoming) return;
    setErrorMsg(null);

    try {
      const wantVideo = incoming.callType === 'video';
      const pc = await setupPeerConnection(wantVideo, false);

      remoteDescSetRef.current = true;
      await pc.setRemoteDescription(new RTCSessionDescription(incoming.offer));
      for (const c of pendingCandidatesRef.current) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(c));
        } catch {
          // Ignore stale ICE candidate
        }
      }
      pendingCandidatesRef.current = [];

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      await answerCallSession(incoming.id, { type: 'answer', sdp: answer.sdp ?? '' });
      setStatus('active');

      const emojis = await computeSdpCallSafetyEmojis(incoming.offer.sdp, answer.sdp ?? '');
      setSafetyEmojis(emojis);
    } catch {
      remoteDescSetRef.current = false;
      setErrorMsg('Не удалось получить доступ к микрофону/камере для ответа');
    }
  };

  const handleDeclineOrHangup = async () => {
    const id = activeCallIdRef.current;
    if (id) {
      if (intent.mode === 'incoming' && status === 'ringing') {
        await updateCallStatus(id, 'declined');
        finishWithSummary('Звонок отклонён');
        return;
      }
      await updateCallStatus(id, 'ended');
    }
    const dur = startTimeRef.current
      ? formatCallDuration(Math.floor((Date.now() - startTimeRef.current) / 1000))
      : '';
    finishWithSummary(dur ? `Звонок завершён · ${dur}` : 'Звонок отменён');
  };

  const toggleMic = () => {
    const tracks = localStreamRef.current?.getAudioTracks() ?? [];
    tracks.forEach((t) => {
      t.enabled = micMuted;
    });
    setMicMuted((m) => !m);
  };

  const toggleCam = async () => {
    const stream = localStreamRef.current;
    const pc = pcRef.current;
    if (!stream) return;
    const videoTracks = stream.getVideoTracks();
    if (videoTracks.length > 0) {
      const nextOff = !camOff;
      videoTracks.forEach((t) => {
        t.enabled = !nextOff;
      });
      setCamOff(nextOff);
    } else if (camOff) {
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({ video: true });
        const newTrack = camStream.getVideoTracks()[0];
        if (newTrack && pc) {
          stream.addTrack(newTrack);
          const videoSender = getVideoSender(pc);
          if (videoSender) {
            await videoSender.replaceTrack(newTrack);
          } else {
            pc.addTrack(newTrack, stream);
          }
          if (localVideoRef.current) {
            localVideoRef.current.srcObject = stream;
          }
          setCallType('video');
          setCamOff(false);
        }
      } catch {
        setErrorMsg('Камера недоступна');
      }
    }
  };

  const toggleScreenShare = async () => {
    const pc = pcRef.current;
    if (!pc) return;
    if (screenSharing) {
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      const camTrack = localStreamRef.current?.getVideoTracks()[0];
      const sender = getVideoSender(pc);
      if (sender) {
        await sender.replaceTrack(camTrack && !camOffRef.current ? camTrack : null);
      }
      setScreenSharing(false);
    } else {
      try {
        const scrStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        const scrTrack = scrStream.getVideoTracks()[0];
        screenStreamRef.current = scrStream;
        const sender = getVideoSender(pc);
        if (sender && scrTrack) {
          await sender.replaceTrack(scrTrack);
        } else if (scrTrack) {
          pc.addTrack(scrTrack, scrStream);
        }
        setCallType('video');
        setScreenSharing(true);
        scrTrack.onended = () => {
          screenStreamRef.current = null;
          setScreenSharing(false);
          const camTrack = localStreamRef.current?.getVideoTracks()[0];
          const activePc = pcRef.current;
          const activeSender = activePc ? getVideoSender(activePc) : undefined;
          if (activeSender) {
            void activeSender.replaceTrack(camTrack && !camOffRef.current ? camTrack : null);
          }
        };
      } catch {
        // User cancelled screen picker
      }
    }
  };

  // Minimized floating PiP bar
  if (minimized) {
    return (
      <div className="fixed bottom-4 right-4 z-50 bg-[#0A0A0A] text-white border border-zinc-800 rounded-2xl px-4 py-3 shadow-2xl flex items-center gap-4">
        <audio ref={remoteAudioRef} autoPlay playsInline />
        <Avatar
          name={intent.peerName}
          color={intent.peerAvatarColor}
          photoURL={intent.peerPhotoURL}
          size="sm"
        />
        <div className="min-w-0">
          <div className="text-xs font-semibold truncate max-w-[140px]">{intent.peerName}</div>
          <div className="text-[11px] font-mono tabular-nums text-emerald-400">
            {status === 'active' ? formatCallDuration(elapsedSec) : 'Соединение...'}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleMic}
            aria-label={micMuted ? 'Включить микрофон' : 'Выключить микрофон'}
            className={`p-2 rounded-xl cursor-pointer ${
              micMuted ? 'bg-rose-500/20 text-rose-400' : 'bg-white/10 hover:bg-white/20'
            }`}
          >
            {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMinimized(false)}
            aria-label="Развернуть звонок"
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => void handleDeclineOrHangup()}
            aria-label="Завершить звонок"
            className="p-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
          >
            <PhoneOff className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col items-center justify-between p-6 text-white">
      <audio ref={remoteAudioRef} autoPlay playsInline />

      {/* Top Bar */}
      <div className="w-full max-w-4xl flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>DTLS-SRTP шифрование</span>
          {safetyEmojis.length > 0 && (
            <span className="ml-2 px-2 py-0.5 rounded-lg bg-white/10 text-sm tracking-widest">
              {safetyEmojis.join(' ')}
            </span>
          )}
        </div>

        {status === 'active' && (
          <button
            type="button"
            onClick={() => setMinimized(true)}
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            Свернуть в чат
          </button>
        )}
      </div>

      {/* Center Stage */}
      <div className="flex-1 w-full max-w-4xl flex flex-col items-center justify-center relative my-4">
        {callType === 'video' && status === 'active' ? (
          <div className="relative w-full h-full max-h-[68vh] rounded-2xl overflow-hidden bg-[#0A0A0A] border border-zinc-800 flex items-center justify-center">
            <video
              ref={remoteVideoRef}
              autoPlay
              muted
              playsInline
              className="w-full h-full object-cover"
            />
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="w-32 sm:w-44 aspect-video rounded-xl object-cover border border-white/20 shadow-xl absolute bottom-4 right-4 bg-black"
            />
          </div>
        ) : (
          <div className="flex flex-col items-center text-center space-y-4">
            <div className="p-2 rounded-full ring-4 ring-[#7C3AED]/30">
              <Avatar
                name={intent.peerName}
                color={intent.peerAvatarColor}
                photoURL={intent.peerPhotoURL}
                size="xl"
              />
            </div>
            <div>
              <h2 className="text-2xl font-bold">{intent.peerName}</h2>
              <p className="text-sm text-slate-300 mt-1 tabular-nums">
                {status === 'connecting' && 'Подготовка защищённого канала...'}
                {status === 'ringing' &&
                  (intent.mode === 'incoming'
                    ? intent.callType === 'video'
                      ? 'Входящий видеозвонок...'
                      : 'Входящий аудиозвонок...'
                    : 'Вызов...')}
                {status === 'active' && formatCallDuration(elapsedSec)}
              </p>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="mt-4 px-4 py-2 rounded-xl bg-rose-500/20 border border-rose-400/30 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="flex items-center gap-4">
        {intent.mode === 'incoming' && status === 'ringing' ? (
          <>
            <button
              type="button"
              onClick={() => void handleDeclineOrHangup()}
              className="h-14 px-6 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold flex items-center gap-2 cursor-pointer transition-colors"
            >
              <PhoneOff className="w-5 h-5" />
              Отклонить
            </button>
            <button
              type="button"
              onClick={() => void handleAcceptIncoming()}
              className="h-14 px-6 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-semibold flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Phone className="w-5 h-5" />
              Принять
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={toggleMic}
              aria-label={micMuted ? 'Включить микрофон' : 'Выключить микрофон'}
              className={`w-13 h-13 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                micMuted ? 'bg-rose-500/25 text-rose-300' : 'bg-white/15 hover:bg-white/25'
              }`}
            >
              {micMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={() => void toggleCam()}
              aria-label={camOff ? 'Включить камеру' : 'Выключить камеру'}
              className={`w-13 h-13 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                camOff ? 'bg-white/10 text-slate-400' : 'bg-white/20 text-white'
              }`}
            >
              {camOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={() => void toggleScreenShare()}
              title="Поделиться экраном"
              aria-label="Демонстрация экрана"
              className={`w-13 h-13 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                screenSharing ? 'bg-[#7C3AED] text-white' : 'bg-white/15 hover:bg-white/25'
              }`}
            >
              <MonitorUp className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => void handleDeclineOrHangup()}
              aria-label="Завершить звонок"
              className="w-14 h-14 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <PhoneOff className="w-6 h-6" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
