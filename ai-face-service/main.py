import base64
import io
import json
import os
import numpy as np
from PIL import Image, ImageOps
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

app = FastAPI(title="HostelCare Biometric Face AI")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DB_FILE = "face_templates.json"


class FaceCaptureRequest(BaseModel):
    imageBase64: str


class FaceEnrollRequest(BaseModel):
    personId: str
    personName: str
    imageBase64: str


def load_templates():
    if not os.path.exists(DB_FILE):
        return {}
    try:
        with open(DB_FILE, "r") as f:
            return json.load(f)
    except Exception:
        return {}


def save_templates(data):
    with open(DB_FILE, "w") as f:
        json.dump(data, f)


def extract_face_vector(image_base64: str):
    try:
        if "," in image_base64:
            image_base64 = image_base64.split(",")[1]
        img_bytes = base64.b64decode(image_base64)
        img = Image.open(io.BytesIO(img_bytes)).convert("L")
        w, h = img.size
        crop_box = (int(w * 0.2), int(h * 0.15), int(w * 0.8), int(h * 0.85))
        img = img.crop(crop_box)
        img = ImageOps.equalize(img)
        img = img.resize((64, 64))
        vec = np.asarray(img, dtype=np.float32).flatten()
        vec = vec - np.mean(vec)
        norm = np.linalg.norm(vec)
        if norm == 0:
            raise ValueError("Blank camera frame")
        return vec / norm
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid camera frame: {str(e)}")


@app.get("/health")
def health():
    return {"status": "UP", "service": "Python Face AI", "port": 5000}


@app.post("/api/face/capture-check")
def capture_check(req: FaceCaptureRequest):
    vec = extract_face_vector(req.imageBase64)
    if np.std(vec) < 0.003:
        raise HTTPException(status_code=400, detail="Camera image too dark or covered")
    return {"valid": True, "message": "Face captured clearly"}


@app.post("/api/face/enroll")
def enroll_face(req: FaceEnrollRequest):
    vec = extract_face_vector(req.imageBase64)
    templates = load_templates()

    for pid, record in templates.items():
        if str(pid) == str(req.personId):
            continue
        saved_vec = np.array(record["vector"], dtype=np.float32)
        similarity = float(np.dot(vec, saved_vec)) * 100
        if similarity >= 82.0:
            raise HTTPException(
                status_code=409,
                detail=f"Duplicate face! Already registered as {record['personName']} (ID: {record['personId']})"
            )

    templates[str(req.personId)] = {
        "personId": str(req.personId),
        "personName": req.personName,
        "vector": vec.tolist()
    }
    save_templates(templates)
    return {"enrolled": True, "personId": req.personId, "personName": req.personName}


@app.post("/api/face/verify")
def verify_face(req: FaceCaptureRequest):
    templates = load_templates()
    if not templates:
        raise HTTPException(status_code=404, detail="No registered faces found. Register student first!")

    live_vec = extract_face_vector(req.imageBase64)
    best_match = None
    best_score = -1.0

    for pid, record in templates.items():
        saved_vec = np.array(record["vector"], dtype=np.float32)
        similarity = float(np.dot(live_vec, saved_vec))
        if similarity > best_score:
            best_score = similarity
            best_match = record

    confidence = round(max(0.0, best_score) * 100, 2)
    if best_match is None or confidence < 50.0:
        raise HTTPException(status_code=401, detail=f"Face not matched (Score: {confidence}%). Look straight at camera.")

    return {
        "matched": True,
        "personId": best_match["personId"],
        "personName": best_match["personName"],
        "confidence": confidence
    }


@app.delete("/api/face/{person_id}")
def delete_face(person_id: str):
    templates = load_templates()
    target = str(person_id)

    if target in templates:
        del templates[target]

    # Student ID (ಸಂಖ್ಯೆ ಮಾತ್ರ ಇದ್ದರೆ) ಡಿಲೀಟ್ ಆದಾಗ ಮುಂದಿನ ID ಗಳನ್ನು 1 ಕಡಿಮೆ ಮಾಡುವುದು (4 -> 3)
    if target.isdigit():
        del_num = int(target)
        new_templates = {}
        for pid, record in sorted(templates.items(), key=lambda x: int(x[0]) if x[0].isdigit() else 999999):
            if pid.isdigit() and int(pid) > del_num:
                new_id = str(int(pid) - 1)
                record["personId"] = new_id
                new_templates[new_id] = record
            else:
                new_templates[pid] = record
        templates = new_templates

    # Employee ID (EMP_3) ಡಿಲೀಟ್ ಆದಾಗ EMP_4 -> EMP_3 ಮಾಡುವುದು
    elif target.startswith("EMP_") and target[4:].isdigit():
        del_num = int(target[4:])
        new_templates = {}
        for pid, record in templates.items():
            if pid.startswith("EMP_") and pid[4:].isdigit() and int(pid[4:]) > del_num:
                new_id = f"EMP_{int(pid[4:]) - 1}"
                record["personId"] = new_id
                new_templates[new_id] = record
            else:
                new_templates[pid] = record
        templates = new_templates

    save_templates(templates)
    return {"deleted": True, "personId": person_id}