import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { appApi } from "@/features/app/api";
import { joinSpoken, startDictation, type Dictation } from "./dictation";

/** Writes down one piece of a recording. */
async function transcribePiece(audio: Blob, rawMimeType: string): Promise<string> {
  const mimeType = ["audio/webm", "audio/mp4", "audio/ogg"].includes(rawMimeType)
    ? rawMimeType
    : "audio/webm";
  const bytes = new Uint8Array(await audio.arrayBuffer());
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const result = await appApi<{ text: string }>("/api/public/transcribe", "POST", {
    audioBase64: btoa(binary),
    mimeType,
  });
  return result.text;
}

/** The text of a note box, typed or spoken: words appear in it while the person talks. */
export function useDictation() {
  const [typed, setText] = useState("");
  // Words being heard right now, shown in the box before they settle.
  const [interim, setInterim] = useState("");
  const [pendingPieces, setPendingPieces] = useState(0);
  const [recording, setRecording] = useState(false);
  // True while words stream into the box as they are spoken.
  const [live, setLive] = useState(false);
  const dictationRef = useRef<Dictation | null>(null);
  const text = joinSpoken(typed, interim);

  function end(how: "stop" | "cancel") {
    dictationRef.current?.[how]();
    dictationRef.current = null;
    setRecording(false);
    setInterim("");
  }
  // Leaving the screen switches the microphone off.
  useEffect(() => () => dictationRef.current?.cancel(), []);

  async function toggle() {
    if (recording) {
      end("stop");
      return;
    }
    try {
      setLive(false);
      const dictation = await startDictation(
        {
          onInterim: setInterim,
          onFinal: (words) => setText((current) => joinSpoken(current, words)),
          onMode: setLive,
          onPending: setPendingPieces,
          onEnd: (message) => {
            dictationRef.current = null;
            setRecording(false);
            setInterim("");
            if (message) toast.error(message);
          },
        },
        transcribePiece,
      );
      dictationRef.current = dictation;
      setRecording(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't start listening.");
    }
  }

  return {
    text,
    setText,
    /** The person typed in the box. Typing over words still being heard keeps the typed version. */
    type(value: string) {
      setText(value);
      if (interim) {
        setInterim("");
        dictationRef.current?.reset();
      }
    },
    recording,
    live,
    transcribing: pendingPieces > 0,
    toggle,
    /** Sending ends the listening; what was heard so far goes with it. */
    settle() {
      if (!recording) return;
      setText(text);
      end("cancel");
    },
    cancel: () => end("cancel"),
  };
}
