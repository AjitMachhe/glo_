import React, { useEffect, useRef, useState } from 'react';
import { Phone, PhoneOff, Mic, MicOff, Volume2, X } from 'lucide-react';
import { CallParticipantRole, isOrderCallAllowed } from '@menuorbit/shared';
import { supabase } from '../../lib/supabase';

interface InAppOrderCallModalProps {
  orderId: string;
  orderNumber: string;
  orderStatus: string;
  myRole: CallParticipantRole;
  targetRole: CallParticipantRole;
  targetName: string;
  onClose: () => void;
}

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export function InAppOrderCallModal({
  orderId,
  orderNumber,
  orderStatus,
  myRole,
  targetRole,
  targetName,
  onClose,
}: InAppOrderCallModalProps) {
  const [callState, setCallState] = useState<'calling' | 'ringing' | 'connected' | 'ended'>('calling');
  const [muted, setMuted] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const callLogIdRef = useRef<string | null>(null);

  // Immediately terminate if order is finished/cancelled
  useEffect(() => {
    if (!isOrderCallAllowed(orderStatus)) {
      cleanupCall('ended');
      onClose();
    }
  }, [orderStatus]);

  // Call duration timer
  useEffect(() => {
    if (callState !== 'connected') return;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [callState]);

  const cleanupCall = async (finalStatus: 'ended' | 'missed' = 'ended') => {
    try {
      channelRef.current?.send({
        type: 'broadcast',
        event: 'signal',
        payload: { from: myRole, to: targetRole, kind: 'hangup' },
      });
    } catch {}

    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    pcRef.current?.close();
    if (channelRef.current) {
      supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }

    if (callLogIdRef.current) {
      await supabase
        .from('order_call_logs')
        .update({ status: finalStatus, ended_at: new Date().toISOString() })
        .eq('id', callLogIdRef.current);
      callLogIdRef.current = null;
    }
  };

  useEffect(() => {
    let mounted = true;

    async function startVoiceSession() {
      if (!isOrderCallAllowed(orderStatus)) {
        onClose();
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        if (!mounted) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;

        const pc = new RTCPeerConnection(ICE_SERVERS);
        pcRef.current = pc;

        stream.getTracks().forEach((track) => pc.addTrack(track, stream));

        pc.ontrack = (event) => {
          if (remoteAudioRef.current && event.streams[0]) {
            remoteAudioRef.current.srcObject = event.streams[0];
          }
        };

        const channel = supabase.channel(`order-call:${orderId}`);
        channelRef.current = channel;

        pc.onicecandidate = (event) => {
          if (event.candidate) {
            channel.send({
              type: 'broadcast',
              event: 'signal',
              payload: {
                from: myRole,
                to: targetRole,
                kind: 'ice',
                candidate: event.candidate,
              },
            });
          }
        };

        channel
          .on('broadcast', { event: 'signal' }, async ({ payload }) => {
            if (payload.to !== myRole || payload.from !== targetRole) return;

            if (payload.kind === 'offer') {
              setCallState('ringing');
              await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              channel.send({
                type: 'broadcast',
                event: 'signal',
                payload: { from: myRole, to: targetRole, kind: 'answer', sdp: answer },
              });
              setCallState('connected');
            } else if (payload.kind === 'answer') {
              await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
              setCallState('connected');
              if (callLogIdRef.current) {
                await supabase
                  .from('order_call_logs')
                  .update({ status: 'connected' })
                  .eq('id', callLogIdRef.current);
              }
            } else if (payload.kind === 'ice' && payload.candidate) {
              try {
                await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
              } catch {}
            } else if (payload.kind === 'hangup') {
              setCallState('ended');
              await cleanupCall('ended');
              onClose();
            }
          })
          .subscribe(async (status) => {
            if (status === 'SUBSCRIBED') {
              const { data: logRow } = await supabase
                .from('order_call_logs')
                .insert({
                  order_id: orderId,
                  caller_role: myRole,
                  callee_role: targetRole,
                  status: 'initiated',
                })
                .select('id')
                .single();
              if (logRow) callLogIdRef.current = logRow.id;

              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);
              channel.send({
                type: 'broadcast',
                event: 'signal',
                payload: { from: myRole, to: targetRole, kind: 'offer', sdp: offer },
              });
            }
          });
      } catch (err: any) {
        setErrorMsg(err?.message || 'Microphone permission is required for in-app calls.');
      }
    }

    startVoiceSession();

    return () => {
      mounted = false;
      cleanupCall('ended');
    };
  }, [orderId, myRole, targetRole]);

  const toggleMute = () => {
    const track = localStreamRef.current?.getAudioTracks()[0];
    if (track) {
      track.enabled = !track.enabled;
      setMuted(!track.enabled);
    }
  };

  const handleHangup = async () => {
    await cleanupCall(callState === 'connected' ? 'ended' : 'missed');
    onClose();
  };

  const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl border border-slate-200 text-center space-y-5 relative">
        <button
          onClick={handleHangup}
          className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 rounded-full"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mx-auto h-16 w-16 rounded-full bg-orange-100 text-orange-600 flex items-center justify-center animate-pulse">
          <Phone className="h-7 w-7" />
        </div>

        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-orange-600">
            In-App Order Call · #{orderNumber}
          </p>
          <h3 className="text-lg font-extrabold text-slate-900 mt-1">{targetName}</h3>
          <p className="text-xs text-slate-500 mt-1">
            {errorMsg
              ? errorMsg
              : callState === 'connected'
              ? `Connected · ${mins}:${secs}`
              : 'Connecting secure voice line...'}
          </p>
        </div>

        <audio ref={remoteAudioRef} autoPlay playsInline />

        <div className="flex items-center justify-center gap-4 pt-2">
          <button
            type="button"
            onClick={toggleMute}
            className={`h-12 w-12 rounded-full flex items-center justify-center border transition-colors ${
              muted
                ? 'bg-amber-100 border-amber-300 text-amber-800'
                : 'bg-slate-100 border-slate-200 text-slate-700'
            }`}
            title={muted ? 'Unmute' : 'Mute'}
          >
            {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={handleHangup}
            className="h-14 w-14 rounded-full bg-rose-600 text-white flex items-center justify-center hover:bg-rose-700 shadow-lg"
            title="End Call"
          >
            <PhoneOff className="h-6 w-6" />
          </button>

          <div className="h-12 w-12 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
            <Volume2 className="h-5 w-5" />
          </div>
        </div>

        <p className="text-[11px] text-slate-400">
          Private order call — automatically disabled once order is completed.
        </p>
      </div>
    </div>
  );
}