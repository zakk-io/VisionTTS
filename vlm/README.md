# Vision Language Model (VLM) API Wrapper

A lightweight FastAPI-based web service that provides a unified interface for interacting with Vision Language Models (VLMs) via [Ollama](https://ollama.com/). It supports both standard JSON responses and real-time Server-Sent Events (SSE) streaming.

## 🚀 Features

- **FastAPI Framework**: High-performance, easy-to-use API.
- **Ollama Integration**: Seamless connection to local Ollama instances.
- **Dual Inference Modes**:
  - **Standard**: Get the full response in a single JSON object.
  - **Streaming**: Real-time token generation via SSE.
- **CORS Enabled**: Ready for cross-origin web applications.
- **Flexible Options**: Override model parameters like `temperature` and `num_predict` per request.

## 🛠️ Requirements

- Python 3.10+
- [Ollama](https://ollama.com/) installed and running.
- Vision models pulled in Ollama (e.g., `ollama pull qwen2.5vl:3b`).

## 📦 Installation

1. **Create and activate a virtual environment:**
   ```bash
   python -m venv venv
   source venv/bin/activate  # On Windows: venv\Scripts\activate
   ```

2. **Install dependencies:**
   ```bash
   pip install -r requirement.txt
   ```

## 🚦 Usage

### Running the Server

Start the FastAPI server using Uvicorn:

```bash
uvicorn app:app --host 0.0.0.0 --port 5000 --workers 1
```

The API will be available at `http://localhost:5000`.

### API Endpoints

#### 1. Scan (Non-Streaming)
Returns the complete model response.

- **URL**: `/api/scan`
- **Method**: `POST`
- **Payload**:
  ```json
  {
    "model": "qwen2.5vl:3b",
    "prompt": "Describe this image in detail.",
    "images": ["/path/to/image.jpg"],
    "options": {
      "temperature": 0.2
    }
  }
  ```
- **Example Example (curl)**:
  ```bash
  curl -X POST http://127.0.0.1:5000/api/scan \
  -H "Content-Type: application/json" \
  -d '{
    "model":"qwen2.5vl:3b",
    "prompt":"What is in this picture?",
    "images":["/home/user/test.jpeg"]
  }'
  ```



## ⚙️ Configuration

Default generation options are set to:
- `num_predict`: 80 (Max: 300)
- `temperature`: 0.1
- `num_thread`: 0 (Auto)

These can be overridden in the `options` field of your request.

