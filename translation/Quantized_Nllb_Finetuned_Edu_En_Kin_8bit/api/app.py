# app.py
from flask import Flask, request, jsonify
from flask_cors import CORS  # <-- import CORS
import ctranslate2
import sentencepiece as spm
import time  # to measure translation time

# -------------------------------
# Model paths and languages
# -------------------------------
CT2_MODEL_DIR = "./model"  # folder containing model.bin and config.json
SP_MODEL_PATH = "./model/flores200_sacrebleu_tokenizer_spm.model"

SRC_LANG = "eng_Latn"
TGT_LANG = "kin_Latn"

# -------------------------------
# Load models
# -------------------------------
sp = spm.SentencePieceProcessor()
sp.load(SP_MODEL_PATH)

translator = ctranslate2.Translator(CT2_MODEL_DIR, device="cpu")  # or "cuda"

# -------------------------------
# Initialize Flask app with CORS
# -------------------------------
app = Flask(__name__)


# ── CHANGE #3: Accept beam_size from client ───────────────────────────────────
#
# Replace your existing translate() function with this version.
# beam_size=1 (greedy decoding) is ~4x faster than beam_size=4 for short
# sentences (1-2 sentences, ~20-40 tokens) with negligible quality difference.
# The client already sends { "text": "...", "beam_size": 1 }.

def translate(text, beam_size=1):      # <-- default changed from 4 to 1
    """Translate English text to Kinyarwanda."""
    source = [SRC_LANG] + sp.encode(text, out_type=str) + ["</s>"]
    result = translator.translate_batch(
        [source],
        target_prefix=[[TGT_LANG]],
        beam_size=beam_size,           # <-- was hardcoded 4
    )
    output_tokens = result[0].hypotheses[0]
    if output_tokens[0] == TGT_LANG:
        output_tokens = output_tokens[1:]
    return sp.decode(output_tokens)


# ── CHANGE #3 continued: read beam_size from request body ────────────────────
#
# Replace your existing translate_endpoint() with this version:

@app.route("/api/translate", methods=["POST"])
def translate_endpoint():
    data = request.get_json()
    if not data or "text" not in data:
        return jsonify({"error": "Missing 'text' in request"}), 400

    text      = data["text"]
    beam_size = int(data.get("beam_size", 1))   # <-- read from client, default 1
    beam_size = max(1, min(beam_size, 4))        # clamp to safe range

    start_time  = time.time()
    translation = translate(text, beam_size=beam_size)
    response_time = round(time.time() - start_time, 4)

    return jsonify({
        "translation":          translation,
        "response_time_seconds": response_time,
    })
    




# ── CHANGE #4: Run with gunicorn instead of Flask dev server ──────────────────
#gunicorn api.app:app -w 1 --threads 2 -t 600 --bind 0.0.0.0:6500

