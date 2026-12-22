"""Adapter for short recordings; use the reviewed upstream pipeline without modifying its checkout."""
import math
import sys

MIN_AUDIO_SECONDS = 0.10  # Guard against fragments too brief for a reliable spoken word.
MODEL_WINDOW_SECONDS = 3.0

def clip_words(words, start, end):
    """Retain recognised words whose timings overlap actual audio, never silence padding."""
    result=[]
    for word in words:
        try:
            a,b=float(word["start"]),float(word["end"])
            if not math.isfinite(a) or not math.isfinite(b):
                continue
            a,b=max(start,a),min(end,b)
            if b>a and word["w"].strip():
                result.append({**word,"start":a,"end":b})
        except (KeyError, ValueError, TypeError):
            continue
    return result

def install_short_clip_support(transcribe, sravaani, np):
    sample_rate=transcribe.SR
    original_decode=transcribe.decode
    original_words=sravaani.SraVaaniTamil.words

    def decode(path):
        try:
            audio=original_decode(path)
        except Exception as exc:
            raise RuntimeError("Could not read an audio track from the video. Check that it has audio and plays normally.") from exc
        duration=len(audio)/sample_rate
        if duration<MIN_AUDIO_SECONDS:
            raise ValueError(f"Only {duration:.3f} seconds of audio were decoded. A 0.02-second fragment is too short for reliable speech recognition. Upload the full clip or a longer speech segment.")
        print(f"Decoded audio duration: {duration:.3f} seconds",flush=True)
        return audio

    def words(self, audio, offset=0.0, depth=0):
        duration=len(audio)/sample_rate
        if duration<=0:
            return []
        if duration>=MODEL_WINDOW_SECONDS:
            return original_words(self,audio,offset,depth)
        # Pad only the input to the model, leaving original audio and pause analysis untouched.
        padded=np.pad(audio,(0,max(0,round(MODEL_WINDOW_SECONDS*sample_rate)-len(audio))),mode="constant")
        # Disable the upstream split retry for the padded window, avoiding recursive re-padding.
        recognised=original_words(self,padded,offset,depth=2)
        return clip_words(recognised,offset,offset+duration)

    transcribe.decode=decode
    sravaani.SraVaaniTamil.words=words

def main():
    import numpy as np
    from pipeline import sravaani, transcribe
    sravaani.MODEL_ID=sys.argv[1]
    install_short_clip_support(transcribe,sravaani,np)
    transcribe.main(sys.argv[2:])

if __name__=="__main__":
    main()
