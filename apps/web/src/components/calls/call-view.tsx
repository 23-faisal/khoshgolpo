"use client";

import type { CallSessionDTO } from "@khoshgolpo/shared";
import {
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  PhoneOff,
  UserMinus,
  Video,
  VideoOff,
} from "lucide-react";
import { Room, RoomEvent, Track, type Participant } from "livekit-client";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { UserAvatar } from "@/components/chat/user-avatar";
import { CallChatPanel } from "@/components/calls/call-chat-panel";
import { ChatApiError } from "@/lib/chat/api";
import { getChatSocket } from "@/lib/chat/socket";
import { fetchCallToken } from "@/lib/calls/api";
import { cn } from "@/lib/utils";

type MediaTrack = Track;
type ConnectionStatus = "connecting" | "connected" | "error";

interface ParticipantView {
  identity: string;
  name: string;
  isLocal: boolean;
  video?: MediaTrack;
  audio?: MediaTrack;
  screen?: MediaTrack;
  cameraOn: boolean;
  screenOn: boolean;
  speaking: boolean;
}

function snapshot(room: Room): ParticipantView[] {
  const all: Participant[] = [room.localParticipant, ...room.remoteParticipants.values()];

  return all.map((participant) => {
    const camera = participant.getTrackPublication(Track.Source.Camera);
    const microphone = participant.getTrackPublication(Track.Source.Microphone);
    const screen = participant.getTrackPublication(Track.Source.ScreenShare);

    return {
      identity: participant.identity,
      name: participant.name || participant.identity,
      isLocal: participant === room.localParticipant,
      video: camera?.track,
      audio: microphone?.track,
      screen: screen?.track,
      cameraOn: Boolean(camera?.track && !camera.isMuted),
      screenOn: Boolean(screen?.track && !screen.isMuted),
      speaking: participant.isSpeaking,
    };
  });
}

type CallErrorKey =
  "notConfigured" | "notAllowed" | "callEnded" | "deviceError" | "rateLimited" | "connectionFailed";

function errorKey(code: string): CallErrorKey {
  if (code === "LIVEKIT_NOT_CONFIGURED" || code === "NOT_CONFIGURED") return "notConfigured";
  if (code === "FORBIDDEN") return "notAllowed";
  if (code === "CALL_ENDED") return "callEnded";
  if (code === "DEVICE") return "deviceError";
  if (code === "RATE_LIMITED") return "rateLimited";
  return "connectionFailed";
}

function formatDuration(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function CallView({
  call,
  title,
  currentUser,
  canModerate,
  onRemoveParticipant,
  onEnded,
}: {
  call: CallSessionDTO;
  title: string;
  currentUser: { id: string; displayName: string };
  canModerate: boolean;
  onRemoveParticipant: (userId: string) => void;
  onEnded: () => void;
}) {
  const t = useTranslations("calls");
  const roomRef = useRef<Room | null>(null);
  const onEndedRef = useRef(onEnded);
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [deviceNotice, setDeviceNotice] = useState(false);
  const [participants, setParticipants] = useState<ParticipantView[]>([]);
  const [micEnabled, setMicEnabled] = useState(true);
  const [cameraEnabled, setCameraEnabled] = useState(call.mode === "video");
  const [screenEnabled, setScreenEnabled] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    onEndedRef.current = onEnded;
  }, [onEnded]);

  const callId = call.id;
  const mode = call.mode;

  useEffect(() => {
    let cancelled = false;
    let room: Room | null = null;

    async function connect() {
      const credentials = await fetchCallToken(callId);
      if (cancelled) return;

      room = new Room({ adaptiveStream: true, dynacast: true });
      roomRef.current = room;

      const refresh = () => {
        if (!cancelled && room) setParticipants(snapshot(room));
      };

      const events = [
        RoomEvent.ParticipantConnected,
        RoomEvent.ParticipantDisconnected,
        RoomEvent.TrackSubscribed,
        RoomEvent.TrackUnsubscribed,
        RoomEvent.LocalTrackPublished,
        RoomEvent.LocalTrackUnpublished,
        RoomEvent.TrackMuted,
        RoomEvent.TrackUnmuted,
        RoomEvent.ActiveSpeakersChanged,
        RoomEvent.ConnectionQualityChanged,
      ] as const;

      for (const event of events) room.on(event, refresh);

      room.on(RoomEvent.Disconnected, () => {
        if (!cancelled) onEndedRef.current();
      });

      await room.connect(credentials.url, credentials.token, { autoSubscribe: true });
      if (cancelled) {
        await room.disconnect();
        return;
      }

      getChatSocket().emit("call:join", { callId });

      try {
        await room.localParticipant.setMicrophoneEnabled(true);
      } catch {
        if (!cancelled) setDeviceNotice(true);
      }

      if (mode === "video") {
        try {
          await room.localParticipant.setCameraEnabled(true);
        } catch {
          if (!cancelled) {
            setCameraEnabled(false);
            setDeviceNotice(true);
          }
        }
      }

      if (!cancelled) {
        setMicEnabled(room.localParticipant.isMicrophoneEnabled);
        setCameraEnabled(room.localParticipant.isCameraEnabled);
        setScreenEnabled(room.localParticipant.isScreenShareEnabled);
        refresh();
        setStatus("connected");
      }
    }

    connect().catch((error: unknown) => {
      if (cancelled) return;
      setStatus("error");
      setErrorCode(error instanceof ChatApiError ? error.code : "CONNECTION");
    });

    return () => {
      cancelled = true;
      const current = roomRef.current;
      roomRef.current = null;
      if (current) {
        current.removeAllListeners();
        void current.disconnect();
      }
    };
  }, [callId, mode]);

  useEffect(() => {
    if (status !== "connected") return;
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1_000);
    return () => window.clearInterval(timer);
  }, [status]);

  async function toggleMicrophone() {
    const room = roomRef.current;
    if (!room) return;
    try {
      await room.localParticipant.setMicrophoneEnabled(!micEnabled);
      setMicEnabled(room.localParticipant.isMicrophoneEnabled);
      setDeviceNotice(false);
    } catch {
      setDeviceNotice(true);
    }
  }

  async function toggleCamera() {
    const room = roomRef.current;
    if (!room) return;
    try {
      await room.localParticipant.setCameraEnabled(!cameraEnabled);
      setCameraEnabled(room.localParticipant.isCameraEnabled);
      setDeviceNotice(false);
    } catch {
      setDeviceNotice(true);
    }
  }

  async function toggleScreenShare() {
    const room = roomRef.current;
    if (!room) return;
    try {
      await room.localParticipant.setScreenShareEnabled(!screenEnabled);
      setScreenEnabled(room.localParticipant.isScreenShareEnabled);
      setDeviceNotice(false);
    } catch {
      setDeviceNotice(true);
    }
  }

  const screenView = participants.find((participant) => participant.screenOn && participant.screen);
  const remoteAudio = participants.filter(
    (participant) => !participant.isLocal && participant.audio,
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("call")}
      className="fixed inset-0 z-[70] flex flex-col bg-neutral-950 text-white"
    >
      <header className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{title || t("call")}</p>
          <p className="text-xs text-white/60">
            {status === "connecting"
              ? t("connecting")
              : `${t(call.mode === "video" ? "videoCall" : "audioCall")} · ${formatDuration(seconds)}`}
          </p>
        </div>
        <span className="rounded-full bg-white/10 px-2 py-1 text-xs text-white/70">
          {t("participants", { count: participants.length || 1 })}
        </span>
      </header>

      {deviceNotice ? (
        <p className="bg-amber-500/20 px-4 py-2 text-center text-xs text-amber-100">
          {t("deviceError")}
        </p>
      ) : null}

      <div className="relative min-h-0 flex-1">
        {status === "connecting" ? (
          <div className="absolute inset-0 grid place-items-center">
            <div className="flex flex-col items-center gap-3 text-sm text-white/70">
              <Loader2 className="size-7 animate-spin" />
              {t("connecting")}
            </div>
          </div>
        ) : status === "error" ? (
          <div className="absolute inset-0 grid place-items-center px-6 text-center">
            <div className="space-y-4">
              <p className="text-lg font-semibold">{t(errorKey(errorCode ?? "CONNECTION"))}</p>
              <button
                type="button"
                onClick={onEnded}
                className="rounded-md bg-white px-4 py-2 text-sm font-medium text-neutral-950"
              >
                {t("close")}
              </button>
            </div>
          </div>
        ) : screenView ? (
          <div className="flex h-full flex-col gap-2 p-2 sm:p-3">
            <ScreenTile view={screenView} label={t("screenShare")} />
            <div className="grid shrink-0 grid-cols-3 gap-2 sm:grid-cols-5">
              {participants.map((participant) => (
                <VideoTile
                  key={participant.identity}
                  view={participant}
                  you={t("you")}
                  onRemove={
                    canModerate && !participant.isLocal
                      ? () => onRemoveParticipant(participant.identity)
                      : undefined
                  }
                  removeLabel={t("removeParticipant", { name: participant.name })}
                />
              ))}
            </div>
          </div>
        ) : (
          <div className="grid h-full auto-rows-fr grid-cols-2 gap-2 p-2 md:grid-cols-3 md:p-3">
            {participants.map((participant) => (
              <VideoTile
                key={participant.identity}
                view={participant}
                you={t("you")}
                onRemove={
                  canModerate && !participant.isLocal
                    ? () => onRemoveParticipant(participant.identity)
                    : undefined
                }
                removeLabel={t("removeParticipant", { name: participant.name })}
              />
            ))}
          </div>
        )}

        {remoteAudio.map((participant) => (
          <AudioTrack key={participant.identity} track={participant.audio as MediaTrack} />
        ))}
      </div>

      <footer className="flex items-center justify-center gap-2 border-t border-white/10 px-3 py-3 sm:gap-3">
        <ControlButton
          label={micEnabled ? t("mute") : t("unmute")}
          active={!micEnabled}
          onClick={() => void toggleMicrophone()}
        >
          {micEnabled ? <Mic /> : <MicOff />}
        </ControlButton>

        {call.mode === "video" ? (
          <ControlButton
            label={cameraEnabled ? t("cameraOff") : t("cameraOn")}
            active={!cameraEnabled}
            onClick={() => void toggleCamera()}
          >
            {cameraEnabled ? <Video /> : <VideoOff />}
          </ControlButton>
        ) : null}

        <ControlButton
          label={screenEnabled ? t("stopSharing") : t("shareScreen")}
          active={screenEnabled}
          onClick={() => void toggleScreenShare()}
        >
          {screenEnabled ? <MonitorOff /> : <Monitor />}
        </ControlButton>

        <ControlButton
          label={chatOpen ? t("closeChat") : t("inCallChat")}
          active={chatOpen}
          onClick={() => setChatOpen((value) => !value)}
        >
          <MessageSquare />
        </ControlButton>

        <button
          type="button"
          onClick={onEnded}
          aria-label={t(call.conversationType === "group" ? "leaveCall" : "endCall")}
          title={t(call.conversationType === "group" ? "leaveCall" : "endCall")}
          className="grid size-12 place-items-center rounded-full bg-red-600 text-white transition hover:bg-red-500"
        >
          <PhoneOff />
        </button>
      </footer>

      {chatOpen ? (
        <div className="absolute inset-y-0 end-0 w-full max-w-sm shadow-2xl">
          <CallChatPanel
            conversationId={call.conversationId}
            currentUserId={currentUser.id}
            onClose={() => setChatOpen(false)}
          />
        </div>
      ) : null}
    </div>
  );
}

function ControlButton({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={active}
      className={cn(
        "grid size-12 place-items-center rounded-full transition",
        active ? "bg-white text-neutral-950" : "bg-white/10 text-white hover:bg-white/20",
      )}
    >
      {children}
    </button>
  );
}

function VideoTile({
  view,
  you,
  onRemove,
  removeLabel,
}: {
  view: ParticipantView;
  you: string;
  onRemove?: () => void;
  removeLabel?: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const element = videoRef.current;
    const track = view.video;
    if (!element || !track || !view.cameraOn) return;

    track.attach(element);
    return () => {
      track.detach(element);
    };
  }, [view.video, view.cameraOn]);

  return (
    <div
      className={cn(
        "relative min-h-32 overflow-hidden rounded-xl bg-neutral-900",
        view.speaking && "ring-2 ring-emerald-400",
      )}
    >
      {view.cameraOn && view.video ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={view.isLocal}
          className={cn("size-full object-cover", view.isLocal && "-scale-x-100")}
        />
      ) : (
        <div className="grid size-full place-items-center">
          <UserAvatar name={view.name} size={64} />
        </div>
      )}

      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label={removeLabel}
          title={removeLabel}
          className="absolute end-2 top-2 grid size-8 place-items-center rounded-full bg-black/60 text-white transition hover:bg-red-600"
        >
          <UserMinus className="size-4" />
        </button>
      ) : null}

      <span className="absolute start-2 bottom-2 max-w-[80%] truncate rounded bg-black/50 px-2 py-0.5 text-xs">
        {view.name}
        {view.isLocal ? ` (${you})` : ""}
      </span>
    </div>
  );
}

function ScreenTile({ view, label }: { view: ParticipantView; label: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const element = videoRef.current;
    const track = view.screen;
    if (!element || !track) return;

    track.attach(element);
    return () => {
      track.detach(element);
    };
  }, [view.screen]);

  return (
    <div className="relative min-h-0 flex-1 overflow-hidden rounded-xl bg-black">
      <video ref={videoRef} autoPlay playsInline className="size-full object-contain" />
      <span className="absolute start-2 top-2 rounded bg-black/60 px-2 py-0.5 text-xs">
        {view.name} · {label}
      </span>
    </div>
  );
}

function AudioTrack({ track }: { track: MediaTrack }) {
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const element = audioRef.current;
    if (!element) return;

    track.attach(element);
    return () => {
      track.detach(element);
    };
  }, [track]);

  return <audio ref={audioRef} autoPlay />;
}
