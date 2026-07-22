import os
import io
import json
from typing import Optional

from PIL import Image
from dotenv import load_dotenv
from fastapi import FastAPI, UploadFile, File, Form, HTTPException

from google import genai
from google.genai import types

# =========================
# Load environment
# =========================
load_dotenv()

api_key = os.getenv("GEMINI_API_KEY")
if not api_key:
    raise RuntimeError("GEMINI_API_KEY not found in .env")

client = genai.Client(api_key=api_key)
app = FastAPI(title="Shallow Fake Detector")


# =========================
# Prompt builders
# =========================
def build_image_prompt(caption: str) -> str:
    return f"""
You are an expert AI fact-checking system specialized in detecting WRONG CONTEXT misinformation.

Caption: '{caption}'

Tasks:
1. Extract visible entities from the image:
   - location clues
   - road signs
   - store names
   - license plates
   - language on signs
   - uniforms
   - weather and season
   - landmarks
   - logos and banners

2. Compare them with the caption claims.

3. Identify temporal, geographical, and entity inconsistencies.

4. Determine whether the image is being used in a misleading context.

Important rules:
- Do NOT guess the current year.
- If evidence is insufficient, return 'Unverified' or 'Insufficient Evidence'.
- Only label as Fake when strong evidence exists.
- Confidence means confidence in your VERDICT, not confidence that the event is true.

Return ONLY a valid JSON object.

Do not use markdown.
Do not wrap the response in ```json.
Do not include any explanation outside the JSON.
"""


def build_text_prompt(caption: str) -> str:
    return f"""
You are an expert AI fact-checking system. Detect WRONG CONTEXT misinformation using Google Search results and your reasoning ability.

Caption: '{caption}'

Tasks:
1. Extract Who / What / Where / When claims.
2. Verify the claims using search results.
3. Check whether the caption is reusing an old or unrelated event.
4. Identify impossible timelines, location mismatches, or misattributed people.
5. Return supporting sources when available.

Important rules:
- Never say 'As of 2024' or assume a year.
- If the claim cannot be verified confidently, return 'Unverified'.
- Only choose Fake when evidence is strong.
- Confidence refers to confidence in the verdict.

Return ONLY a valid JSON object.

Do not use markdown.
Do not wrap the response in ```json.
Do not include any explanation outside the JSON.
"""


# =========================
# Gemini config
# =========================
generation_config = types.GenerateContentConfig(
    tools=[
        types.Tool(
            google_search=types.GoogleSearch()
        )
    ],
    temperature=0.2,
    top_p=0.9
)


# =========================
# API endpoint
# =========================
@app.post("/fact-check")
async def fact_check(
    caption: str = Form(...),
    file: Optional[UploadFile] = File(None)
):
    try:
        image = None

        # ---------- Read image ----------
        if file is not None:
            if not file.content_type.startswith("image/"):
                raise HTTPException(
                    status_code=400,
                    detail="Only image files are accepted"
                )

            contents = await file.read()

            try:
                image = Image.open(io.BytesIO(contents)).convert("RGB")
            except Exception:
                raise HTTPException(
                    status_code=400,
                    detail="Invalid image file"
                )

        # ---------- Generate ----------
        if image is not None:
            response = client.models.generate_content(
                model="gemini-2.5-flash",
                contents=[build_image_prompt(caption), image],
                config=generation_config
            )
        else:
            response = client.models.generate_content(
                model="gemini-2.5-flash",
                contents=[build_text_prompt(caption)],
                config=generation_config
            )

        # ---------- Parse JSON safely ----------
        raw_text = response.text.strip()

        try:
            result = json.loads(raw_text)
        except json.JSONDecodeError:
            raise HTTPException(
                status_code=500,
                detail=f"Model did not return valid JSON: {raw_text}"
            )

        # ---------- Add metadata ----------
        result["input_caption"] = caption
        result["image_provided"] = image is not None
        result["model"] = "gemini-2.5-flash"

        return result

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# =========================
# Health check
# =========================
@app.get("/health")
async def health():
    return {"status": "ok"}


# =========================
# Run locally
# =========================
if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8000,
        reload=True
    )