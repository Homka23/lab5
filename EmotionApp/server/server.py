from fastapi import FastAPI, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
import numpy as np
import librosa
import tensorflow as tf
import tempfile
import time

# =========================
# Параметри MFCC та мітки
# =========================
n_mfcc = 40
max_len = 174
labels = ['neutral', 'happy', 'sad', 'angry', 'surprise']

# =========================
# Завантаження TFLite моделі
# =========================
interpreter = tf.lite.Interpreter(model_path="emotion_cnn_model.tflite")
interpreter.allocate_tensors()
input_details = interpreter.get_input_details()
output_details = interpreter.get_output_details()

# =========================
# Функція для обробки аудіо
# =========================
def extract_mfcc(file_bytes):
    # Зберігаємо тимчасовий файл для стабільної роботи з librosa
    with tempfile.NamedTemporaryFile(delete=True, suffix=".wav") as tmp:
        tmp.write(file_bytes)
        tmp.flush()

        # Читаємо WAV через librosa
        y, sr = librosa.load(tmp.name, sr=22050)

        # Створюємо MFCC
        mfcc = librosa.feature.mfcc(y=y, sr=sr, n_mfcc=n_mfcc)

        # Паддінг або обрізання
        if mfcc.shape[1] < max_len:
            pad_width = max_len - mfcc.shape[1]
            mfcc = np.pad(mfcc, pad_width=((0,0),(0,pad_width)), mode='constant')
        else:
            mfcc = mfcc[:, :max_len]

        # Формат для CNN: (1, n_mfcc, max_len, 1)
        mfcc = mfcc[np.newaxis, ..., np.newaxis].astype(np.float32)
        return mfcc

# =========================
# FastAPI
# =========================
app = FastAPI()

# Дозволяємо запити з мобільного
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# =========================
# Ендпоінт прогнозу
# =========================
@app.post("/predict/")
async def predict(file: UploadFile = File(...)):
    start_time = time.time()
    contents = await file.read()

    # Обробка аудіо та вимірювання часу
    audio_processing_start = time.time()
    mfcc = extract_mfcc(contents)
    audio_processing_time = (time.time() - audio_processing_start) * 1000  # ms

    # Інференс через TFLite
    inference_start = time.time()
    interpreter.set_tensor(input_details[0]['index'], mfcc)
    interpreter.invoke()
    output = interpreter.get_tensor(output_details[0]['index'])
    inference_time = (time.time() - inference_start) * 1000  # ms

    pred_class = int(np.argmax(output))
    confidence = float(np.max(output))

    probabilities = {label: float(output[0][i]) for i, label in enumerate(labels)}
    total_processing_time = (time.time() - start_time) * 1000

    return {
        "emotion": labels[pred_class],
        "confidence": confidence,
        "probabilities": probabilities,
        "processing_time": {
            "audio_processing": round(audio_processing_time, 2),
            "inference": round(inference_time, 2),
            "total": round(total_processing_time, 2)
        },
        "inferenceTime": round(inference_time, 2)
    }

# =========================
# Ендпоінт інформації про модель
# =========================
@app.get("/model-info/")
async def get_model_info():
    return {
        "model_type": "CNN with TFLite",
        "input_shape": input_details[0]['shape'],
        "output_shape": output_details[0]['shape'],
        "labels": labels,
        "audio_parameters": {
            "sample_rate": 22050,
            "n_mfcc": n_mfcc,
            "max_length": max_len
        }
    }
