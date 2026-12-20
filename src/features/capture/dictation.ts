/**
 * Speaking into the note box. Words appear while the person talks, and a take has no
 * length limit: where the browser can listen live it streams the words, and elsewhere
 * the recording is written down piece by piece while it continues.
 */

export type DictationHandlers = {
  /** Words still being heard; replaces the previous unfinished words. */
  onInterim: (text: string) => void;
  /** Words that are settled and belong in the note. */
  onFinal: (text: string) => void;
  /** True when words stream in live, false when they arrive piece by piece. */
  onMode: (live: boolean) => void;
  /** How many recorded pieces are still being written down. */
  onPending: (count: number) => void;
  /** Listening ended on its own, with a message when something went wrong. */
  onEnd: (message?: string) => void;
};

export type Dictation = {
  /** Finish listening and keep everything heard so far. */
  stop: () => void;
  /** Stop at once and drop anything not yet in the note. */
  cancel: () => void;
  /** Forget the unfinished words, after the person edited the text by hand. */
  reset: () => void;
};

export type Transcribe = (audio: Blob, mimeType: string) => Promise<string>;

/** Each piece stays far below what one transcription request accepts. */
export const SEGMENT_MS = 15_000;

const MIC_BLOCKED = "Microphone access was blocked. You can still paste notes or a transcript.";
const NOT_AVAILABLE =
  "Voice recording isn't available in this browser. You can paste a transcript instead.";

/** Adds spoken words to what is already in the box. */
export function joinSpoken(base: string, spoken: string): string {
  const words = spoken.trim();
  if (!words) return base;
  if (!base) return words;
  return /\s$/.test(base) ? base + words : `${base} ${words}`;
}

type SpeechAlternative = { transcript: string };
type SpeechResult = { isFinal: boolean; 0?: SpeechAlternative };
type SpeechEvent = { resultIndex: number; results: ArrayLike<SpeechResult> };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type RecognitionConstructor = new () => Recognition;

/** Splits what the browser heard since `resultIndex` into settled and unfinished words. */
export function readSpeech(event: SpeechEvent): { final: string; interim: string } {
  let final = "";
  let interim = "";
  for (let index = event.resultIndex; index < event.results.length; index += 1) {
    const result = event.results[index];
    const words = result?.[0]?.transcript ?? "";
    if (result?.isFinal) final = joinSpoken(final, words);
    else interim = joinSpoken(interim, words);
  }
  return { final, interim };
}

function recognitionConstructor(): RecognitionConstructor | null {
  const scope = window as unknown as Record<string, RecognitionConstructor | undefined>;
  return scope["SpeechRecognition"] ?? scope["webkitSpeechRecognition"] ?? null;
}

function listenLive(
  Constructor: RecognitionConstructor,
  handlers: DictationHandlers,
  fallBack: () => void,
): Dictation {
  let wanted = true;
  let dropped = false;
  let quickEnds = 0;
  let current: Recognition | null = null;
  // Android repeats earlier words in one long session, so it listens phrase by phrase.
  const continuous = !/Android/i.test(navigator.userAgent);

  function session() {
    const recognition = new Constructor();
    let stale = false;
    let unfinished = "";
    let problem: "blocked" | "unavailable" | null = null;
    const startedAt = Date.now();
    recognition.lang = navigator.language || "en-US";
    recognition.continuous = continuous;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      if (dropped || stale) return;
      quickEnds = 0;
      const { final, interim } = readSpeech(event);
      if (final) handlers.onFinal(final);
      unfinished = interim;
      handlers.onInterim(interim);
    };
    recognition.onerror = (event) => {
      if (event.error === "not-allowed") problem = "blocked";
      else if (
        ["service-not-allowed", "network", "language-not-supported", "audio-capture"].includes(
          event.error,
        )
      )
        problem = "unavailable";
    };
    recognition.onend = () => {
      if (!dropped && !stale && unfinished) {
        handlers.onFinal(unfinished);
        handlers.onInterim("");
      }
      if (current === recognition) current = null;
      if (!wanted) return;
      if (problem === "blocked") {
        wanted = false;
        handlers.onEnd(MIC_BLOCKED);
        return;
      }
      quickEnds = Date.now() - startedAt < 700 ? quickEnds + 1 : 0;
      if (problem === "unavailable" || quickEnds >= 3) {
        wanted = false;
        fallBack();
        return;
      }
      session();
    };
    current = recognition;
    Object.assign(recognition, { markStale: () => (stale = true) });
    try {
      recognition.start();
    } catch {
      wanted = false;
      fallBack();
    }
  }

  session();
  return {
    stop() {
      wanted = false;
      current?.stop();
    },
    cancel() {
      wanted = false;
      dropped = true;
      current?.abort();
    },
    reset() {
      const recognition = current as (Recognition & { markStale?: () => void }) | null;
      recognition?.markStale?.();
      recognition?.abort();
    },
  };
}

async function recordInPieces(
  handlers: DictationHandlers,
  transcribe: Transcribe,
): Promise<Dictation> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const preferred = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((type) =>
    MediaRecorder.isTypeSupported(type),
  );
  let wanted = true;
  let dropped = false;
  let pending = 0;
  let warned = false;
  let current: MediaRecorder | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let queue: Promise<void> = Promise.resolve();

  function writeDown(audio: Blob, mimeType: string) {
    pending += 1;
    handlers.onPending(pending);
    queue = queue.then(async () => {
      try {
        const words = dropped ? "" : await transcribe(audio, mimeType);
        if (!dropped && words) handlers.onFinal(words);
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        // A silent stretch is not a failure.
        if (!dropped && !warned && !/no speech/i.test(message)) {
          warned = true;
          handlers.onEnd(message || "Couldn't write down part of that recording.");
          finish();
        }
      } finally {
        pending -= 1;
        handlers.onPending(pending);
      }
    });
  }

  function piece() {
    const recorder = new MediaRecorder(stream, {
      // Speech needs little; a low bitrate keeps every piece small.
      audioBitsPerSecond: 48_000,
      ...(preferred ? { mimeType: preferred } : {}),
    });
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size) chunks.push(event.data);
    };
    recorder.onstop = () => {
      const audio = new Blob(chunks, { type: recorder.mimeType });
      if (!dropped && audio.size >= 1024)
        writeDown(audio, recorder.mimeType.split(";")[0] ?? "audio/webm");
    };
    recorder.start();
    current = recorder;
    timer = setTimeout(() => {
      if (!wanted) return;
      // The next piece starts before this one closes, so no words fall between them.
      piece();
      recorder.stop();
    }, SEGMENT_MS);
  }

  function finish() {
    wanted = false;
    clearTimeout(timer);
    if (current?.state === "recording") current.stop();
    stream.getTracks().forEach((track) => track.stop());
  }

  piece();
  return {
    stop: finish,
    cancel() {
      dropped = true;
      finish();
    },
    reset() {},
  };
}

/** Starts listening. Rejects with a message for the person when the microphone can't be used. */
export async function startDictation(
  handlers: DictationHandlers,
  transcribe: Transcribe,
): Promise<Dictation> {
  const canRecord =
    Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== "undefined";

  async function recorded(): Promise<Dictation> {
    if (!canRecord) throw new Error(NOT_AVAILABLE);
    try {
      const dictation = await recordInPieces(handlers, transcribe);
      handlers.onMode(false);
      return dictation;
    } catch {
      throw new Error(MIC_BLOCKED);
    }
  }

  const Constructor = recognitionConstructor();
  if (!Constructor) return recorded();

  let active: Dictation | null = null;
  let ended = false;
  let dropped = false;
  active = listenLive(Constructor, handlers, () => {
    // Live listening failed in this browser; carry on by recording in pieces.
    active = null;
    handlers.onInterim("");
    if (ended) return;
    recorded().then(
      (dictation) => {
        if (dropped) dictation.cancel();
        else if (ended) dictation.stop();
        else active = dictation;
      },
      (error: unknown) => {
        if (!ended) handlers.onEnd(error instanceof Error ? error.message : NOT_AVAILABLE);
      },
    );
  });
  handlers.onMode(true);
  return {
    stop() {
      ended = true;
      active?.stop();
    },
    cancel() {
      ended = true;
      dropped = true;
      active?.cancel();
    },
    reset() {
      active?.reset();
    },
  };
}
