import asyncio
import hmac
import os
import sys
import uuid
from typing import Optional
from urllib.parse import urlparse

from dotenv import load_dotenv
from fastapi import FastAPI, Header, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware

# Add backend directory to sys.path
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from models import (
    AnalysisResponse,
    CallRequest,
    ReportScamRequest,
    SMSRequest,
    WhatsAppRequest,
)
from services.gemini_service import analyze_with_gemini

load_dotenv()


def parse_allowed_origins() -> list[str]:
    raw = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000")
    origins = [origin.strip() for origin in raw.split(",") if origin.strip()]
    # Never allow wildcard '*' when allow_credentials=True
    safe_origins = [origin for origin in origins if origin != "*"]
    return safe_origins or ["http://localhost:3000"]


def persist_scam_report_to_mysql(payload: ReportScamRequest, report_id: str) -> bool:
    """Persist validated scam report into safebank_db.scam_blacklist via SSL MySQL if configured."""
    db_url = os.getenv("DATABASE_URL", "").strip()
    mysql_host = os.getenv("MYSQL_HOST", "").strip()
    if (not db_url or "placeholder" in db_url) and not mysql_host:
        return False

    try:
        import mysql.connector  # type: ignore
    except ImportError:
        return False

    try:
        if db_url:
            parsed = urlparse(db_url)
            conn_kwargs = {
                "host": parsed.hostname or "127.0.0.1",
                "port": parsed.port or 3306,
                "user": parsed.username or "root",
                "password": parsed.password or "",
                "database": (parsed.path or "/safebank_db").lstrip("/") or "safebank_db",
            }
        else:
            conn_kwargs = {
                "host": mysql_host,
                "port": int(os.getenv("MYSQL_PORT", "3306")),
                "user": os.getenv("MYSQL_USER", "root"),
                "password": os.getenv("MYSQL_PASSWORD", ""),
                "database": os.getenv("MYSQL_DATABASE", "safebank_db"),
            }

        ssl_mode = os.getenv("MYSQL_SSL_MODE", "REQUIRED").upper()
        if ssl_mode != "DISABLED":
            conn_kwargs["ssl_disabled"] = False
            ca_path = os.getenv("MYSQL_SSL_CA_PATH", "").strip()
            if ca_path:
                conn_kwargs["ssl_ca"] = ca_path

        conn = mysql.connector.connect(**conn_kwargs)
        try:
            cursor = conn.cursor()
            cursor.execute(
                """
                INSERT INTO scam_blacklist (id, target_type, target, risk_score, status, added_by, notes)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                ON DUPLICATE KEY UPDATE
                  target_type = VALUES(target_type),
                  notes = VALUES(notes),
                  updated_at = CURRENT_TIMESTAMP(3)
                """,
                (
                    report_id,
                    payload.scam_type[:64],
                    payload.scammer_contact[:255],
                    95,
                    "Investigating",
                    "fastapi-service",
                    payload.description[:1000],
                ),
            )
            conn.commit()
            cursor.close()
            return True
        finally:
            conn.close()
    except Exception:
        return False


def verify_internal_service_token(provided_token: Optional[str]) -> None:
    expected = os.getenv("INTERNAL_SERVICE_TOKEN", "").strip()
    env_mode = os.getenv("APP_ENV", os.getenv("NODE_ENV", "development")).lower()

    if not expected:
        if env_mode == "production":
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Internal service token is not configured.",
            )
        return

    if not provided_token or not hmac.compare_digest(provided_token.strip(), expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing internal service token.",
        )


app = FastAPI(
    title="SafeBank AI Backend",
    description="AI Financial Safety Assistant API powered by FastAPI and Google Gemini API",
    version="1.2.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=parse_allowed_origins(),
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-Internal-Service-Token"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/", tags=["Health Check"])
async def root():
    return {
        "status": "online",
        "service": "SafeBank AI Financial Safety Backend",
        "version": "1.2.0",
        "gemini_api_configured": bool(os.getenv("GEMINI_API_KEY")),
    }


@app.post("/analyze/sms", response_model=AnalysisResponse, tags=["Scam Analyzer"])
async def analyze_sms(payload: SMSRequest):
    if not payload.message.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="SMS message content cannot be empty.",
        )
    return await analyze_with_gemini(payload.message, "SMS Message")


@app.post("/analyze/whatsapp", response_model=AnalysisResponse, tags=["Scam Analyzer"])
async def analyze_whatsapp(payload: WhatsAppRequest):
    if not payload.message.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="WhatsApp message content cannot be empty.",
        )
    return await analyze_with_gemini(payload.message, "WhatsApp Message")


@app.post("/analyze/call", response_model=AnalysisResponse, tags=["Scam Analyzer"])
async def analyze_call(payload: CallRequest):
    if not payload.transcript.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Call transcript cannot be empty.",
        )
    return await analyze_with_gemini(payload.transcript, "Call Audio Transcript")


@app.post("/report-scam", tags=["Scam Reporting"])
async def report_scam(
    payload: ReportScamRequest,
    x_internal_service_token: Optional[str] = Header(default=None),
):
    verify_internal_service_token(x_internal_service_token)
    report_id = str(uuid.uuid4())
    persisted = await asyncio.to_thread(persist_scam_report_to_mysql, payload, report_id)
    return {
        "status": "success",
        "message": "Scam report logged into SafeBank AI Threat Intelligence Database.",
        "report_id": report_id,
        "persisted_to_mysql": persisted,
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=int(os.getenv("PORT", "8000")), reload=False)
