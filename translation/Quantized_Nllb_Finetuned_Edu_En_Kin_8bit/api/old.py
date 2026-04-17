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
CORS(app)  # <-- enable CORS for all routes

# -------------------------------
# Translation function
# -------------------------------
def translate(text):
    """Translate English text to Kinyarwanda."""
    source = [SRC_LANG] + sp.encode(text, out_type=str) + ["</s>"]
    result = translator.translate_batch(
        [source],
        target_prefix=[[TGT_LANG]],
        beam_size=4,
    )

    output_tokens = result[0].hypotheses[0]
    if output_tokens[0] == TGT_LANG:
        output_tokens = output_tokens[1:]

    return sp.decode(output_tokens)

# -------------------------------
# Flask endpoint
# -------------------------------
@app.route("/api/translate", methods=["POST"])
def translate_endpoint():
    data = request.get_json()
    if not data or "text" not in data:
        return jsonify({"error": "Missing 'text' in request"}), 400

    text = data["text"]

    # Measure translation time
    start_time = time.time()
    translation = translate(text)
    end_time = time.time()
    response_time = round(end_time - start_time, 4)  # in seconds
    print("response_time: ", response_time)
    print("translation: ", translation)

    return jsonify({
        "translation": translation,
        "response_time_seconds": response_time
    })

# -------------------------------
# Run the Flask app
# -------------------------------
if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)
