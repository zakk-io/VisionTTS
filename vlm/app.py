from fastapi import FastAPI, HTTPException
import json
from fastapi.responses import StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional, Dict, Any
import ollama

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class GenerateRequest(BaseModel):
    prompt: str
    model: str
    images: Optional[List[str]] = []
    options: Optional[Dict[str, Any]] = {}


ALLOWED_MODELS = {
    "qwen3-vl:2b-instruct-q4_K_M",
    "qwen2.5vl:3b",
    "moondream:v2",
}

# uvicorn app:app --host 0.0.0.0 --port 5000 --workers 1

# ─────────────────────────────────────────────────────────────
# NON-STREAMING ENDPOINT
# ─────────────────────────────────────────────────────────────
@app.post("/api/scan")
async def scan(request: GenerateRequest):
    if not request.prompt:
        raise HTTPException(status_code=400, detail="Prompt cannot be empty")

    if not request.model:
        raise HTTPException(status_code=400, detail="Model cannot be empty")

    if request.model not in ALLOWED_MODELS:
        raise HTTPException(
            status_code=400,
            detail=f"Model '{request.model}' is not allowed. Allowed: {ALLOWED_MODELS}"
        )

    options = {
        "num_predict": 80,
        "temperature": 0.1,
        "num_thread": 0,
        **(request.options or {}),
    }
    options["num_predict"] = min(options["num_predict"], 300)

    try:
        if "qwen" in request.model:
            response = ollama.chat(
                model=request.model,
                messages=[{
                    "role": "user",
                    "content": request.prompt,
                    "images": request.images,
                }],
                keep_alive=-1,
                options=options,
            )
            text = response.get("message", {}).get("content", "")
        else:
            response = ollama.generate(
                model=request.model,
                prompt=request.prompt,
                images=request.images,
                options=options,
                keep_alive=-1
            )
            text = response.get("response", "")

        return {"model": request.model, "response": text.strip()}

    except Exception as e:
        print("SCAN ERROR:", str(e))
        raise HTTPException(status_code=500, detail=str(e))


# ─────────────────────────────────────────────────────────────
# STREAMING ENDPOINT (FIXED)
# ─────────────────────────────────────────────────────────────
@app.post("/api/scan/stream")
async def scan_stream(request: GenerateRequest):
    if not request.prompt:
        raise HTTPException(status_code=400, detail="Prompt cannot be empty")

    if not request.model:
        raise HTTPException(status_code=400, detail="Model cannot be empty")

    if request.model not in ALLOWED_MODELS:
        raise HTTPException(
            status_code=400,
            detail=f"Model '{request.model}' is not allowed."
        )

    options = {
        "num_predict": 80,
        "temperature": 0.1,
        "num_thread": 0,
        **(request.options or {}),
    }
    options["num_predict"] = min(options["num_predict"], 300)

    async def generate():
        try:
            # ── QWEN MODELS ─────────────────────────────────────
            if "qwen" in request.model:
                response = ollama.chat(
                    model=request.model,
                    messages=[{
                        "role": "user",
                        "content": request.prompt,
                        "images": request.images,
                    }],
                    options=options,
                    keep_alive=-1,
                    stream=True,
                )

                # ⚠️ Handle non-streaming fallback
                if isinstance(response, dict):
                    raise Exception("Ollama streaming not supported in this version")

                for chunk in response:
                    if not isinstance(chunk, dict):
                        continue

                    token = chunk.get("message", {}).get("content", "")
                    if token:
                        yield f"data: {json.dumps({'token': token})}\n\n"

            # ── NON-QWEN MODELS ────────────────────────────────
            else:
                response = ollama.generate(
                    model=request.model,
                    prompt=request.prompt,
                    images=request.images,
                    options=options,
                    keep_alive=-1,
                    stream=True,
                )

                if isinstance(response, dict):
                    raise Exception("Ollama streaming not supported in this version")

                for chunk in response:
                    if not isinstance(chunk, dict):
                        continue

                    token = chunk.get("response", "")
                    if token:
                        yield f"data: {json.dumps({'token': token})}\n\n"

        except Exception as e:
            print("STREAM ERROR:", str(e))
            yield f"data: {json.dumps({'error': str(e)})}\n\n"

        finally:
            yield "data: [DONE]\n\n"

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",  # 🔥 critical for ngrok / proxies
        },
    )
