# Quantized NLLB Fine-tuned Education En-Kin (8-bit)

This project provides a high-performance translation API and standalone script for translating text from **English to Kinyarwanda**. It utilizes a fine-tuned **NLLB-200 1.3B** model, quantized to **8-bit (int8)** using [CTranslate2](https://opennmt.net/CTranslate2/) for efficient CPU and GPU inference.

The model was specifically fine-tuned on Education, Tourism, and General datasets to provide high-quality translations for these domains.

## 🚀 Features
- **Fast Inference**: Quantized to 8-bit for significant speedups on CPUs.
- **Flask API**: Easy-to-use REST API for integration.
- **Configurable Beam Size**: Balance between speed (`beam_size=1`) and quality (`beam_size=4`).
- **Production Ready**: Configured for deployment with Gunicorn.

---

## 🛠️ Installation



### 1. Set Up Virtual Environment
```bash
python3 -m venv venv
source venv/bin/activate
```

### 1. Install Dependencies
```bash
pip install -r requirements.txt
```

### 3. Download Model Files
```

---

## 📦 How to Self-Host the Model

The model is hosted on Hugging Face. Follow these steps to set it up locally:

### 1. Download Model Files
Visit the Hugging Face repository: [mbazaNLP/Quantized_Nllb_Finetuned_Edu_En_Kin_8bit](https://huggingface.co/mbazaNLP/Quantized_Nllb_Finetuned_Edu_En_Kin_8bit)

You need to download the following files and place them in the `model/` directory of this project:
- `model.bin` (The quantized weights)
- `config.json` (Model configuration)
- `shared_vocabulary.json` (Vocabulary file)
- `flores200_sacrebleu_tokenizer_spm.model` (SentencePiece tokenizer)

### 2. Directory Structure
Ensure your `model/` directory looks like this:
```text
model/
├── config.json
├── flores200_sacrebleu_tokenizer_spm.model
├── model.bin
└── shared_vocabulary.json
```

---

## 🖥️ Usage

### 1. Running the API (Development)
```bash
python api/app.py
```
The server will start at `http://localhost:5000`.

### 2. Running the API (Production)
Use Gunicorn for better performance and stability:
```bash
gunicorn api.app:app -w 1 --threads 2 --bind 0.0.0.0:6500
```

### 3. Standalone Script
You can test the model directly without the API:
```bash
python model/main.py
```

---

## 📡 API Documentation

### **Translate Text**
- **Endpoint**: `/api/translate`
- **Method**: `POST`
- **Content-Type**: `application/json`

#### **Request Body**
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `text` | string | **Required** | The English text to translate. |
| `beam_size` | integer | `1` | Range 1-4. `1` is fastest, `4` is highest quality. |

#### **Example Request**
```bash
curl -X POST http://localhost:6500/api/translate \
     -H "Content-Type: application/json" \
     -d '{"text": "Education is the key to success.", "beam_size": 1}'
```

#### **Example Response**
```json
{
  "translation": "Uburezi ni urufunguzo rw'uburyo.",
  "response_time_seconds": 0.1245
}
```

---

## 📊 Model Information
- **Base Model**: Facebook NLLB-200 1.3B
- **Quantization**: int8 (via CTranslate2)
- **Source Language**: `eng_Latn`
- **Target Language**: `kin_Latn`
- **Dataset Focus**: Education, Tourism, General.

---

## 📄 License
Please refer to the original [Hugging Face repository](https://huggingface.co/mbazaNLP/Quantized_Nllb_Finetuned_Edu_En_Kin_8bit) for license information regarding the model weights.
