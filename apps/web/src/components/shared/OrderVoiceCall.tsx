import React, { useEffect, useRef, useState } from 'react';
import { Phone, PhoneOff, Mic, MicOff, Volume2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';

interface OrderVoiceCallProps {
  orderId: string;
  orderStatus: string;
  role: 'customer' | 'restaurant';
  peerLabel: string;
}

const CLOSED_ORDER_STATUSES = [
  'delivered',
  'completed',
  'rejected',
  'cancelled',
];

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

type CallState = 'idle' | 'calling' | 'incoming' | 'connected';

export function OrderVoiceCall({
  orderId,
  orderStatus,
  role,
  peerLabel,
}: OrderVoiceCallProps) {
  const isOrderActive = !CLOSED_ORDER_STATUSES.includes(
    (orderStatus || '').toLowerCase().trim()
  );

  const [callState, setCallState] = useState<CallState>('idle');
  const [channelReady, setChannelReady] = useState(false);
  const [muted, setMuted] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const localOfferRef = useRef<RTCSessionDescriptionInit | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const pendingOfferRef = useRef<RTCSessionDescriptionInit | null>(null);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const callStateRef = useRef<CallState>('idle');

  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);

  const sendSignal = async (payload: Record<string, unknown>) => {
    if (!channelRef.current) return;
    await channelRef.current.send({
      type: 'broadcast',
      event: 'signal',
      payload: { ...payload, from: role },
    });
  };

  const cleanupMedia = () => {
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    localOfferRef.current = null;
    pendingOfferRef.current = null;
    pendingCandidatesRef.current = [];
    setMuted(false);
    setSeconds(0);
  };

  // Auto-terminate call immediately when order finishes
  useEffect(() => {
    if (!isOrderActive && callState !== 'idle') {
      sendSignal({ kind: 'hangup' });
      cleanupMedia();
      setCallState('idle');
    }
  }, [isOrderActive, callState]);

  // Connected call duration timer
  useEffect(() => {
    if (callState !== 'connected') return;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [callState]);

  // Re-broadcast offer every 2.5s while ringing so receiver never misses a packet
  useEffect(() => {
    if (callState !== 'calling' || !localOfferRef.current) return;
    const interval = setInterval(() => {
      if (localOfferRef.current) {
        sendSignal({ kind: 'offer', sdp: localOfferRef.current });
      }
    }, 2500);
    return () => clearInterval(interval);
  }, [callState]);

  // Subscribe to Supabase Realtime signaling channel
  useEffect(() => {
    if (!orderId || !isOrderActive) return;

    setChannelReady(false);
    const channel = supabase.channel(`order-voice:${orderId}`, {
      config: { broadcast: { self: false, ack: true } },
    });

    channel
      .on('broadcast', { event: 'signal' }, async ({ payload }) => {
        if (!payload || payload.from === role) return;

        if (payload.kind === 'offer') {
          if (callStateRef.current === 'connected') return;
          pendingOfferRef.current = payload.sdp;
          setErrorMsg(null);
          if (callStateRef.current !== 'incoming') {
            setCallState('incoming');
          }
        } else if (payload.kind === 'answer' && pcRef.current) {
          if (pcRef.current.signalingState !== 'have-local-offer') return;
          await pcRef.current.setRemoteDescription(
            new RTCSessionDescription(payload.sdp)
          );
          for (const c of pendingCandidatesRef.current) {
            await pcRef.current.addIceCandidate(new RTCIceCandidate(c));
          }
          pendingCandidatesRef.current = [];
          setCallState('connected');
        } else if (payload.kind === 'ice' && payload.candidate) {
          if (pcRef.current && pcRef.current.remoteDescription) {
            await pcRef.current.addIceCandidate(
              new RTCIceCandidate(payload.candidate)
            );
          } else {
            pendingCandidatesRef.current.push(payload.candidate);
          }
        } else if (payload.kind === 'hangup' || payload.kind === 'reject') {
          cleanupMedia();
          setCallState('idle');
        }
      })
      .subscribe((status) => {
        setChannelReady(status === 'SUBSCRIBED');
      });

    channelRef.current = channel;

    return () => {
      cleanupMedia();
      setChannelReady(false);
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [orderId, isOrderActive, role]);

  const createPeerConnection = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('HTTPS_REQUIRED');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: false,
    });
    localStreamRef.current = stream;

    const pc = new RTCPeerConnection(ICE_SERVERS);
    pcRef.current = pc;

    stream.getTracks().forEach((track) => pc.addTrack(track, stream));

    pc.ontrack = (event) => {
      if (remoteAudioRef.current && event.streams[0]) {
        remoteAudioRef.current.srcObject = event.streams[0];
        remoteAudioRef.current.play().catch(() => {});
      }
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        sendSignal({
          kind: 'ice',
          candidate: event.candidate.toJSON(),
        });
      }
    };

    pc.onconnectionstatechange = () => {
      if (['failed', 'closed'].includes(pc.connectionState)) {
        cleanupMedia();
        setCallState('idle');
      }
    };

    return pc;
  };

  const startCall = async () => {
    setErrorMsg(null);

    if (!isOrderActive) {
      setErrorMsg('Order is already completed. In-app calling is closed.');
      return;
    }

    if (!channelReady) {
      setErrorMsg('Connecting call line... please tap again in 1 second.');
      return;
    }

    try {
      const pc = await createPeerConnection();
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      localOfferRef.current = offer;
      setCallState('calling');
      await sendSignal({ kind: 'offer', sdp: offer });
    } catch (err: any) {
      cleanupMedia();
      setCallState('idle');
      if (err?.message === 'HTTPS_REQUIRED') {
        setErrorMsg('In-app calling requires a secure HTTPS link.');
      } else if (
        err?.name === 'NotAllowedError' ||
        err?.name === 'PermissionDeniedError'
      ) {
        setErrorMsg('Please allow microphone access in your browser to call.');
      } else if (err?.name === 'NotFoundError') {
        setErrorMsg('No microphone detected on this device.');
      } else {
        setErrorMsg(`Call failed: ${err?.message || 'Check microphone settings.'}`);
      }
    }
  };

  const acceptCall = async () => {
    if (!pendingOfferRef.current) return;
    setErrorMsg(null);
    try {
      const pc = await createPeerConnection();
      await pc.setRemoteDescription(
        new RTCSessionDescription(pendingOfferRef.current)
      );

      for (const c of pendingCandidatesRef.current) {
        await pc.addIceCandidate(new RTCIceCandidate(c));
      }
      pendingCandidatesRef.current = [];

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      await sendSignal({ kind: 'answer', sdp: answer });
      setCallState('connected');
    } catch (err: any) {
      cleanupMedia();
      setCallState('idle');
      setErrorMsg(
        err?.name === 'NotAllowedError'
          ? 'Please allow microphone access to answer the call.'
          : 'Could not connect audio. Check your microphone.'
      );
    }
  };

  const endOrRejectCall = async () => {
    await sendSignal({ kind: callState === 'incoming' ? 'reject' : 'hangup' });
    cleanupMedia();
    setCallState('idle');
  };

  const toggleMute = () => {
    if (!localStreamRef.current) return;
    localStreamRef.current.getAudioTracks().forEach((track) => {
      track.enabled = muted;
    });
    setMuted(!muted);
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  if (!isOrderActive) {
    return (
      <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-400 text-xs font-semibold">
        <PhoneOff className="h-3.5 w-3.5" /> In-App Call Closed (Order Completed)
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {callState === 'idle' && (
        <button
          type="button"
          onClick={startCall}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors"
        >
          <Phone className="h-3.5 w-3.5" />
          In-App Call {peerLabel}
        </button>
      )}

      {callState === 'calling' && (
        <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-900 text-white">
          <div className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-ping" />
            <div>
              <p className="text-xs font-extrabold">Calling {peerLabel}...</p>
              <p className="text-[11px] text-slate-400">
                Private in-app audio · No number shared
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={endOrRejectCall}
            className="p-2.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white"
            title="Cancel Call"
          >
            <PhoneOff className="h-4 w-4" />
          </button>
        </div>
      )}

      {callState === 'incoming' && (
        <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-emerald-950 text-white border border-emerald-500/40">
          <div className="flex items-center gap-2.5">
            <Volume2 className="h-5 w-5 text-emerald-400 animate-bounce" />
            <div>
              <p className="text-xs font-extrabold">Incoming In-App Call</p>
              <p className="text-[11px] text-emerald-200">{peerLabel}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={endOrRejectCall}
              className="p-2.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white"
              title="Decline"
            >
              <PhoneOff className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={acceptCall}
              className="p-2.5 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white animate-pulse"
              title="Answer"
            >
              <Phone className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {callState === 'connected' && (
        <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-900 text-white">
          <div className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
            <div>
              <p className="text-xs font-extrabold">{peerLabel}</p>
              <p className="text-[11px] font-mono text-emerald-400">
                Connected · {formatTimer(seconds)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleMute}
              className={`p-2.5 rounded-full ${
                muted
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800 text-white hover:bg-slate-700'
              }`}
              title={muted ? 'Unmute' : 'Mute'}
            >
              {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={endOrRejectCall}
              className="p-2.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white"
              title="End Call"
            >
              <PhoneOff className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <p className="text-[11px] font-semibold text-rose-600">{errorMsg}</p>
      )}
    </div>
  );
}