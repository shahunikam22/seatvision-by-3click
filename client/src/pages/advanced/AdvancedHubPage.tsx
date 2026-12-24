import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiClientError, apiRequest } from "../../api/client";
import { getSocket } from "../../api/socket";
import { AppShell } from "../../components/layout/AppShell";
import { useAuth } from "../../context/AuthContext";

type AdvTab = "assistant" | "voice" | "room" | "sound" | "comfort" | "exits" | "ar" | "vr";

export function AdvancedHubPage({ initialTab = "assistant" }: { initialTab?: AdvTab }) {
  const { showId, bookingCode } = useParams();
  const { user } = useAuth();
  const [tab, setTab] = useState<AdvTab>(initialTab);

  // AI Assistant
  const [chatInput, setChatInput] = useState("");
  const [chatLog, setChatLog] = useState<Array<{ role: "user" | "bot"; text: string }>>([
    { role: "bot", text: "Hi! I'm the SeatVision by 3click assistant. Ask about movies, wheelchair seats, refunds, or group split pay." },
  ]);

  // Voice Booking (EN / HI / MR)
  const [voiceLang, setVoiceLang] = useState<"en" | "hi" | "mr">("en");
  const [transcript, setTranscript] = useState("");
  const [voiceReply, setVoiceReply] = useState<string | null>(null);
  const [listening, setListening] = useState(false);

  // Friends' Live Booking Room
  const [roomCode, setRoomCode] = useState("RM-DEMO");
  const [roomChat, setRoomChat] = useState("");
  const [roomFeed, setRoomFeed] = useState<Array<{ name: string; text: string }>>([]);

  // Comfort Profile with explicit consent
  const [consent, setConsent] = useState(false);
  const [prefZone, setPrefZone] = useState<"FRONT" | "CENTER" | "BACK">("CENTER");
  const [prefAisle, setPrefAisle] = useState(false);
  const [prefAda, setPrefAda] = useState(false);
  const [prefLowClimb, setPrefLowClimb] = useState(false);
  const [comfortMsg, setComfortMsg] = useState<string | null>(null);

  // Emergency exits & AR marker
  const [exitInfo, setExitInfo] = useState<{ theatreName?: string; exits: Array<{ id: string; label: string }>; safetyNotes: string[] } | null>(null);
  const [arInfo, setArInfo] = useState<{ guidance?: string; seats?: Array<{ seat_code: string; row_label: string; seat_number: number }> } | null>(null);

  // Sound preview (Web Audio spatial panning)
  const [soundPan, setSoundPan] = useState(0);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (tab === "exits" && showId) {
      apiRequest<{ theatreName: string; exits: Array<{ id: string; label: string }>; safetyNotes: string[] }>(`/advanced/shows/${showId}/exits`)
        .then(setExitInfo)
        .catch(() => setExitInfo(null));
    }
    if (tab === "ar" && bookingCode) {
      apiRequest<{ guidance: string; seats: Array<{ seat_code: string; row_label: string; seat_number: number }> }>(`/advanced/ar-marker/${bookingCode}`)
        .then(setArInfo)
        .catch(() => setArInfo(null));
    }
  }, [tab, showId, bookingCode]);

  useEffect(() => {
    if (tab !== "room") return;
    const socket = getSocket();
    const onMsg = (m: { name: string; text: string }) => setRoomFeed((prev) => [...prev.slice(-19), m]);
    const onNotice = (n: { text: string }) => setRoomFeed((prev) => [...prev.slice(-19), { name: "Room", text: n.text }]);
    socket.on("room:message", onMsg);
    socket.on("room:notice", onNotice);
    return () => {
      socket.off("room:message", onMsg);
      socket.off("room:notice", onNotice);
    };
  }, [tab]);

  async function sendChat() {
    if (!chatInput.trim()) return;
    const text = chatInput.trim();
    setChatLog((prev) => [...prev, { role: "user", text }]);
    setChatInput("");
    try {
      const res = await apiRequest<{ reply: string }>("/advanced/assistant/chat", {
        method: "POST",
        body: JSON.stringify({ message: text }),
      });
      setChatLog((prev) => [...prev, { role: "bot", text: res.reply }]);
    } catch {
      setChatLog((prev) => [...prev, { role: "bot", text: "Unable to reach assistant API right now." }]);
    }
  }

  async function parseVoice(text: string) {
    try {
      const res = await apiRequest<{ reply: string }>("/advanced/voice/parse", {
        method: "POST",
        body: JSON.stringify({ transcript: text, lang: voiceLang }),
      });
      setVoiceReply(res.reply);
    } catch {
      setVoiceReply("Could not parse voice command.");
    }
  }

  function startSpeechCapture() {
    const win = window as unknown as {
      SpeechRecognition?: new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; start: () => void };
      webkitSpeechRecognition?: new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; start: () => void };
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) {
      setVoiceReply("Browser Speech Recognition unavailable — type a command below to test EN/HI/MR parsing.");
      return;
    }
    const r = new Rec();
    r.lang = voiceLang === "hi" ? "hi-IN" : voiceLang === "mr" ? "mr-IN" : "en-IN";
    setListening(true);
    r.onresult = (ev) => {
      const t = ev.results[0]?.[0]?.transcript ?? "";
      setTranscript(t);
      void parseVoice(t);
    };
    r.onend = () => setListening(false);
    r.start();
  }

  function playSpatialSoundPreview() {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const panner = ctx.createStereoPanner();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(220, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.35);
    panner.pan.value = soundPan;
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    osc.connect(gain).connect(panner).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.65);
  }

  async function saveComfortProfile() {
    setComfortMsg(null);
    try {
      const res = await apiRequest<{ message: string }>("/advanced/comfort-profile", {
        method: "PUT",
        body: JSON.stringify({
          consentGiven: consent,
          preferredZone: prefZone,
          preferAisle: prefAisle,
          preferWheelchair: prefAda,
          preferLowClimb: prefLowClimb,
          preferredLanguage: voiceLang,
        }),
      });
      setComfortMsg(res.message);
    } catch (err: unknown) {
      setComfortMsg(err instanceof ApiClientError ? err.message : "Sign in to save comfort preferences.");
    }
  }

  return (
    <AppShell>
      <span className="sv-badge sv-badge-accent">SeatVision by 3click · Advanced Suite</span>
      <h1 style={{ marginTop: "0.45rem" }}>Smart &amp; Immersive Experience Lab</h1>

      <div className="sv-tab-row" role="tablist">
        {(
          [
            ["assistant", "AI Assistant"],
            ["voice", "Voice (EN/HI/MR)"],
            ["room", "Friends' Live Room"],
            ["sound", "Sound Preview"],
            ["comfort", "Comfort Profile"],
            ["exits", "Emergency Exits"],
            ["ar", "AR Seat Finder"],
            ["vr", "VR Walkthrough"],
          ] as Array<[AdvTab, string]>
        ).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={`sv-tab${tab === k ? " active" : ""}`} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </div>

      {tab === "assistant" && (
        <div className="sv-card" style={{ marginTop: "1.25rem", maxWidth: "700px" }}>
          <h2>AI Booking Assistant</h2>
          <div style={{ display: "grid", gap: "0.55rem", margin: "1rem 0", maxHeight: "260px", overflowY: "auto" }}>
            {chatLog.map((m, i) => (
              <div key={i} className="sv-subcard" style={{ borderColor: m.role === "user" ? "var(--sv-accent)" : undefined }}>
                <strong style={{ fontSize: "0.78rem", color: "var(--sv-text-faint)" }}>
                  {m.role === "user" ? "You" : "SeatVision AI"}
                </strong>
                <div>{m.text}</div>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <input className="sv-input" placeholder="e.g. Find 2 center wheelchair seats in Pune" value={chatInput} onChange={(e) => setChatInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void sendChat()} />
            <button type="button" className="sv-btn sv-btn-primary" onClick={() => void sendChat()}>Send</button>
          </div>
        </div>
      )}

      {tab === "voice" && (
        <div className="sv-card" style={{ marginTop: "1.25rem", maxWidth: "660px" }}>
          <h2>Voice Booking (English · Hindi · Marathi)</h2>
          <div style={{ display: "flex", gap: "0.5rem", margin: "0.8rem 0" }}>
            {(["en", "hi", "mr"] as const).map((l) => (
              <button key={l} type="button" className={`sv-tab${voiceLang === l ? " active" : ""}`} onClick={() => setVoiceLang(l)}>
                {l === "en" ? "English" : l === "hi" ? "हिंदी (Hindi)" : "मराठी (Marathi)"}
              </button>
            ))}
          </div>
          <button type="button" className="sv-btn sv-btn-primary" onClick={startSpeechCapture}>
            {listening ? "Listening..." : "Start Microphone"}
          </button>
          <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.9rem" }}>
            <input className="sv-input" placeholder="Or type: पुणे मध्ये दोन मधल्या सीट्स" value={transcript} onChange={(e) => setTranscript(e.target.value)} />
            <button type="button" className="sv-btn sv-btn-ghost" onClick={() => void parseVoice(transcript)}>Parse</button>
          </div>
          {voiceReply && <div className="sv-alert sv-alert-success" style={{ marginTop: "0.9rem" }}>{voiceReply}</div>}
        </div>
      )}

      {tab === "room" && (
        <div className="sv-card" style={{ marginTop: "1.25rem", maxWidth: "680px" }}>
          <h2>Friends&apos; Live Booking Room</h2>
          <div style={{ display: "flex", gap: "0.5rem", margin: "0.8rem 0" }}>
            <input className="sv-input" value={roomCode} onChange={(e) => setRoomCode(e.target.value.toUpperCase())} placeholder="Room code" />
            <button
              type="button"
              className="sv-btn sv-btn-primary"
              onClick={() => getSocket().emit("room:join", { roomCode, name: user?.fullName ?? "Guest" })}
            >
              Join Room
            </button>
          </div>
          <div style={{ display: "grid", gap: "0.4rem", minHeight: "110px", marginBottom: "0.75rem" }}>
            {roomFeed.map((m, i) => (
              <div key={i} className="sv-subcard"><strong>{m.name}:</strong> {m.text}</div>
            ))}
          </div>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <input className="sv-input" placeholder="Chat with friends..." value={roomChat} onChange={(e) => setRoomChat(e.target.value)} />
            <button
              type="button"
              className="sv-btn sv-btn-ghost"
              onClick={() => {
                getSocket().emit("room:chat", { roomCode, name: user?.fullName ?? "Guest", text: roomChat });
                setRoomChat("");
              }}
            >
              Send
            </button>
          </div>
        </div>
      )}

      {tab === "sound" && (
        <div className="sv-card" style={{ marginTop: "1.25rem", maxWidth: "620px" }}>
          <h2>Spatial Sound Preview (Original Web Audio Synth)</h2>
          <p style={{ color: "var(--sv-text-muted)", fontSize: "0.9rem" }}>
            Uses an original synthesized acoustic sweep (no copyrighted music) panned left-to-right to simulate seating position relative to the screen.
          </p>
          <div className="sv-field" style={{ margin: "1rem 0" }}>
            <label htmlFor="sv-pan">Seat Position: {soundPan === 0 ? "Center Sweet Spot" : soundPan < 0 ? "Left Side" : "Right Side"} ({soundPan.toFixed(1)})</label>
            <input id="sv-pan" type="range" min={-1} max={1} step={0.1} value={soundPan} onChange={(e) => setSoundPan(Number(e.target.value))} />
          </div>
          <button type="button" className="sv-btn sv-btn-primary" onClick={playSpatialSoundPreview}>
            Play Spatial Audio Cue
          </button>
        </div>
      )}

      {tab === "comfort" && (
        <div className="sv-card" style={{ marginTop: "1.25rem", maxWidth: "620px" }}>
          <h2>Saved Comfort Profile (Explicit Consent Required)</h2>
          <div className="sv-form">
            <label style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              I consent to SeatVision by 3click storing my accessibility &amp; comfort preferences (can withdraw anytime).
            </label>
            <div className="sv-field">
              <label htmlFor="cp-z">Preferred Zone</label>
              <select id="cp-z" className="sv-input" value={prefZone} onChange={(e) => setPrefZone(e.target.value as "FRONT" | "CENTER" | "BACK")}>
                <option value="CENTER">Center</option>
                <option value="BACK">Back</option>
                <option value="FRONT">Front</option>
              </select>
            </div>
            <div className="sv-check-grid">
              <label><input type="checkbox" checked={prefAisle} onChange={(e) => setPrefAisle(e.target.checked)} /> Prefer aisle</label>
              <label><input type="checkbox" checked={prefAda} onChange={(e) => setPrefAda(e.target.checked)} /> Wheelchair bay</label>
              <label><input type="checkbox" checked={prefLowClimb} onChange={(e) => setPrefLowClimb(e.target.checked)} /> Low-climb row</label>
            </div>
            <button type="button" className="sv-btn sv-btn-primary" onClick={() => void saveComfortProfile()}>
              {consent ? "Save With Consent" : "Delete Saved Profile"}
            </button>
            {comfortMsg && <div className="sv-alert sv-alert-success">{comfortMsg}</div>}
          </div>
        </div>
      )}

      {tab === "exits" && (
        <div className="sv-card" style={{ marginTop: "1.25rem", maxWidth: "680px" }}>
          <h2>Emergency Exit Guide {exitInfo?.theatreName ? `— ${exitInfo.theatreName}` : ""}</h2>
          <ul style={{ color: "var(--sv-text-muted)", lineHeight: 1.7 }}>
            {(exitInfo?.safetyNotes ?? [
              "Follow illuminated vermilion floor strips toward the nearest green EXIT beacon.",
              "Front-level exits offer step-free wheelchair egress.",
              "Avoid elevators during an evacuation alert.",
            ]).map((n) => <li key={n}>{n}</li>)}
          </ul>
          <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
            {(exitInfo?.exits ?? [{ id: "EX-FL", label: "Front Left Exit" }, { id: "EX-FR", label: "Front Right Exit" }]).map((ex) => (
              <span key={ex.id} className="sv-badge sv-badge-accent">{ex.id}: {ex.label}</span>
            ))}
          </div>
        </div>
      )}

      {tab === "ar" && (
        <div className="sv-card" style={{ marginTop: "1.25rem", maxWidth: "660px" }}>
          <h2>AR Seat Finder (QR Marker Anchor)</h2>
          <p style={{ color: "var(--sv-text-muted)" }}>
            {arInfo?.guidance ?? "Open this tab from a confirmed QR e-ticket to load your exact row/seat coordinates for marker-based AR guidance."}
          </p>
          {arInfo?.seats && (
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              {arInfo.seats.map((s) => (
                <span key={s.seat_code} className="sv-badge sv-badge-accent">
                  Row {s.row_label} · Seat {s.seat_code}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "vr" && (
        <div className="sv-card" style={{ marginTop: "1.25rem", maxWidth: "680px" }}>
          <h2>VR Walkthrough Mode (WebXR-Ready)</h2>
          <p style={{ color: "var(--sv-text-muted)" }}>
            Step into our procedural Three.js auditorium using Seat POV mode. On WebXR-capable headsets, enable immersive mode directly from any showtime&apos;s 3D Seat View.
          </p>
          <Link to="/movies" className="sv-btn sv-btn-primary">Choose a Show for 3D / VR Walkthrough</Link>
        </div>
      )}
    </AppShell>
  );
}
