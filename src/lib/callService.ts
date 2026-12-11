import {
  addDoc,
  collection,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { generateRandomId } from './messengerService';
import type { CallStatus, CallType, SdpPayload } from '../types/messenger';

export const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
  iceCandidatePoolSize: 8,
};

export async function createCallSession(params: {
  chatId: string;
  callerUid: string;
  callerName: string;
  calleeUid: string;
  calleeName: string;
  callType: CallType;
  offer: SdpPayload;
}): Promise<string> {
  const callId = generateRandomId('call');
  try {
    await setDoc(doc(db, 'calls', callId), {
      id: callId,
      chatId: params.chatId,
      callerUid: params.callerUid,
      callerName: params.callerName.trim().slice(0, 80) || 'Пользователь',
      calleeUid: params.calleeUid,
      calleeName: params.calleeName.trim().slice(0, 80) || 'Пользователь',
      participantIds: [params.callerUid, params.calleeUid],
      callType: params.callType,
      status: 'ringing',
      offer: {
        type: 'offer',
        sdp: params.offer.sdp.slice(0, 16000),
      },
      answer: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return callId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `calls/${callId}`);
  }
}

export async function answerCallSession(callId: string, answer: SdpPayload): Promise<void> {
  try {
    await updateDoc(doc(db, 'calls', callId), {
      answer: {
        type: 'answer',
        sdp: answer.sdp.slice(0, 16000),
      },
      status: 'active',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `calls/${callId}`);
  }
}

export async function updateCallStatus(
  callId: string,
  status: Extract<CallStatus, 'ended' | 'declined' | 'missed'>,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'calls', callId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore if call already reached terminal status concurrently
  }
}

export async function pushIceCandidate(
  callId: string,
  bucket: 'offerCandidates' | 'answerCandidates',
  uid: string,
  candidate: RTCIceCandidate,
): Promise<void> {
  try {
    await addDoc(collection(db, 'calls', callId, bucket), {
      uid,
      candidate: candidate.candidate.slice(0, 2048),
      sdpMid: (candidate.sdpMid ?? '0').slice(0, 64),
      sdpMLineIndex: typeof candidate.sdpMLineIndex === 'number' ? candidate.sdpMLineIndex : 0,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal ICE trickle error if call just closed
  }
}
