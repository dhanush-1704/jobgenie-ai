import json
import os
import re
from urllib.parse import urlencode
from urllib.request import Request, urlopen

import ollama

from src.ai.prompts import SYSTEM_PROMPT, build_resume_prompt
from src.core.config import settings


class ResumeParser:
    """Parse resume text with Gemini when configured, otherwise local Ollama."""

    @classmethod
    def parse(cls, resume_text: str) -> dict:
        if settings.GEMINI_API_KEY:
            content = cls._parse_with_gemini(resume_text)
        else:
            content = cls._parse_with_ollama(resume_text)

        content = re.sub(r"^\s*```(?:json)?\s*|\s*```\s*$", "", content, flags=re.IGNORECASE)
        try:
            parsed = json.loads(content)
        except json.JSONDecodeError as exc:
            raise ValueError("The AI provider returned invalid JSON.") from exc

        if not isinstance(parsed, dict):
            raise ValueError("The AI provider returned an unexpected response.")
        return parsed

    @staticmethod
    def _parse_with_gemini(resume_text: str) -> str:
        url = (
            "https://generativelanguage.googleapis.com/v1beta/models/"
            f"{settings.GEMINI_MODEL}:generateContent?"
            + urlencode({"key": settings.GEMINI_API_KEY})
        )
        body = {
            "system_instruction": {"parts": [{"text": SYSTEM_PROMPT}]},
            "contents": [{"role": "user", "parts": [{"text": build_resume_prompt(resume_text)}]}],
            "generationConfig": {"temperature": 0, "responseMimeType": "application/json"},
        }
        request = Request(
            url,
            data=json.dumps(body).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urlopen(request, timeout=45) as response:
            payload = json.loads(response.read().decode("utf-8"))
        try:
            return payload["candidates"][0]["content"]["parts"][0]["text"]
        except (KeyError, IndexError, TypeError) as exc:
            raise ValueError("The Gemini response did not contain parsed resume data.") from exc

    @staticmethod
    def _parse_with_ollama(resume_text: str) -> str:
        host = os.getenv("OLLAMA_HOST")
        client = ollama.Client(host=host) if host else ollama.Client()
        response = client.chat(
            model=settings.OLLAMA_MODEL,
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": build_resume_prompt(resume_text)},
            ],
            options={"temperature": 0},
            format="json",
        )
        return response["message"]["content"]
