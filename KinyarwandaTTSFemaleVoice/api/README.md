# Kinyarwanda TTS Female Voice API

This project is a self-hosted Flask-based API for Kinyarwanda Text-to-Speech (TTS) using the **KinyarwandaTTS_female_voice** model from [Digital Umuganda](https://huggingface.co/DigitalUmuganda).

The API provides a simple endpoint to convert Kinyarwanda text into high-quality WAV audio.

## 🚀 Getting Started

### 1. Prerequisites
- Python 3.9 or higher
- `pip` (Python package installer)
- `ffmpeg` installed on your system (required by the TTS library)

### 2. Installation
Create a virtual environment and install the required dependencies:

```bash
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
pip install Flask TTS
```

### 3. Downloading the Model
The model files are hosted on Hugging Face. You'll need to download them and place them in the `model/` directory.

**Hugging Face Repo:** [DigitalUmuganda/KinyarwandaTTS_female_voice](https://huggingface.co/DigitalUmuganda/KinyarwandaTTS_female_voice)

#### Option A: Using `git lfs` (Recommended)
If you have `git-lfs` installed, you can clone the model repository directly into the `model/` folder:

```bash
git clone https://huggingface.co/DigitalUmuganda/KinyarwandaTTS_female_voice model
```

#### Option B: Manual Download
Download the following files from the Hugging Face "Files and versions" tab and place them in the `model/` directory:

- `model.pth` (The main TTS model)
- `config.json` (TTS configuration)
- `speakers.pth` (Speaker definitions)
- `SE_checkpoint.pth.tar` (Speaker Encoder checkpoint)
- `config_se.json` (Speaker Encoder configuration)
- `conditioning_audio.wav` (Reference audio for voice synthesis)

The directory structure should look like this:
```
/api
├── app.py
└── model/
    ├── model.pth
    ├── config.json
    ├── speakers.pth
    ├── SE_checkpoint.pth.tar
    ├── config_se.json
    └── conditioning_audio.wav
```

### 4. Running the API
Start the Flask server:

```bash
python app.py
```

The server will start at `http://localhost:5050`.

## 🛠️ API Usage

### 🎤 Synthesis (`POST /tts`)
Convert text to speech.

- **URL:** `/tts`
- **Method:** `POST`
- **Body:** `{ "text": "Your Kinyarwanda text here" }`

**Example using `curl`:**
```bash
curl -X POST http://localhost:5050/tts \
  -H "Content-Type: application/json" \
  -d '{"text": "UMWANA W’INZOZI. Ndi umwana muto, mfite inzozi nziza."}' \
  --output speech.wav
```

### 🏥 Health Check (`GET /health`)
Check if the service is running and the model is loaded.

- **URL:** `/health`
- **Method:** `GET`

## ⚙️ Configuration
You can modify settings in `app.py`:
- `USE_CUDA = True`: Set to `True` if you have a compatible NVIDIA GPU and want faster synthesis.
- `PORT = 5050`: Change the server port if needed.

## 📜 Credits
- **Model by:** [Digital Umuganda](https://digitalumuganda.com)
- **Built with:** [Coqui TTS](https://github.com/coqui-ai/TTS) and [Flask](https://flask.palletsprojects.com/)
