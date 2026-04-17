#!/usr/bin/env python3
"""
Kinyarwanda TTS Flask Server
Usage: python app.py
"""

import io
import logging
from pathlib import Path
from flask import Flask, request, jsonify, send_file

# ── Config ────────────────────────────────────────────────────────────────────
BASE_DIR = Path(__file__).parent.resolve()

MODEL_PATH     = str(BASE_DIR / "model/model.pth")
CONFIG_PATH    = str(BASE_DIR / "model/config.json")
SPEAKERS_PATH  = str(BASE_DIR / "model/speakers.pth")
ENCODER_MODEL  = str(BASE_DIR / "model/SE_checkpoint.pth.tar")
ENCODER_CONFIG = str(BASE_DIR / "model/config_se.json")
SPEAKER_WAV    = str(BASE_DIR / "model/conditioning_audio.wav")

HOST     = "0.0.0.0"
PORT     = 5050
USE_CUDA = False  # set True if you have a GPU

# ── Logging ───────────────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)
log = logging.getLogger(__name__)

# ── Load model once at startup ────────────────────────────────────────────────
log.info("Loading TTS model — this may take a moment…")
from TTS.utils.synthesizer import Synthesizer
synthesizer = Synthesizer(
    tts_checkpoint=MODEL_PATH,
    tts_config_path=CONFIG_PATH,
    tts_speakers_file=SPEAKERS_PATH,
    encoder_checkpoint=ENCODER_MODEL,
    encoder_config=ENCODER_CONFIG,
    use_cuda=USE_CUDA,
)
log.info("Model loaded successfully.")

# ── Flask app ─────────────────────────────────────────────────────────────────
app = Flask(__name__)


# ── CORS: stamp headers on every response (including errors & preflight) ──────
@app.after_request
def add_cors_headers(response):
    response.headers["Access-Control-Allow-Origin"]  = "*"
    response.headers["Access-Control-Allow-Methods"] = "POST, OPTIONS"
    response.headers["Access-Control-Allow-Headers"] = (
        "Content-Type, Authorization, bypass-tunnel-reminder"
    )
    return response


# ── Routes ────────────────────────────────────────────────────────────────────
@app.route("/tts", methods=["POST", "OPTIONS"])
def tts():
    """
    POST /tts
    Body:    { "text": "Muraho" }
    Returns: audio/wav binary blob
    """
    # Respond immediately to browser CORS preflight
    if request.method == "OPTIONS":
        return ("", 204)

    data = request.get_json(silent=True)
    if not data or not data.get("text", "").strip():
        return jsonify({"error": "Missing or empty 'text' field"}), 400

    text = data["text"].strip()
    log.info(f"Synthesizing: {text[:80]}{'…' if len(text) > 80 else ''}")

    try:
        wav = synthesizer.tts(
            text=text,
            speaker_wav=SPEAKER_WAV,
        )

        buf = io.BytesIO()
        synthesizer.save_wav(wav, buf)
        buf.seek(0)

        return send_file(
            buf,
            mimetype="audio/wav",
            as_attachment=False,
            download_name="speech.wav",
        )

    except Exception as e:
        log.exception("TTS synthesis failed")
        return jsonify({"error": str(e)}), 500


@app.route("/health", methods=["GET"])
def health():
    """GET /health → { "status": "ok" }"""
    return jsonify({"status": "ok", "model": "KinyarwandaTTS_female_voice"})


# ── Entry point ───────────────────────────────────────────────────────────────
if __name__ == "__main__":
    log.info(f"Starting TTS server on http://{HOST}:{PORT}")
    app.run(host=HOST, port=PORT, debug=False, threaded=False)
